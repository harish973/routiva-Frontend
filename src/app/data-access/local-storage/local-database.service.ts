import { Injectable } from '@angular/core';
import { DBSchema, IDBPDatabase, deleteDB, openDB } from 'idb';
import { Completion } from '../../models/completion/completion.model';
import { Habit } from '../../models/habit/habit.model';
import { OutboxEntry, SyncConflict } from '../../models/sync/sync.model';

export interface RoutivaDbSchema extends DBSchema {
  habits: { key: string; value: Habit };
  completions: {
    key: string;
    value: Completion;
    indexes: { 'by-habit': string; 'by-date': string };
  };
  outbox: {
    key: string;
    value: OutboxEntry;
    indexes: { 'by-target': [string, string] };
  };
  conflicts: { key: string; value: SyncConflict };
  /** Small keyed documents: preferences, onboarding, unlocked achievements, sync cursors. */
  kv: { key: string; value: unknown };
}

export type RecordStore = 'habits' | 'completions';
type RecordFor<S extends RecordStore> = RoutivaDbSchema[S]['value'];

const DB_VERSION = 1;

/**
 * The on-device database. Each signed-in user gets a separate IndexedDB
 * database, so one account can never read another account's cached data on a
 * shared device. All persistence goes through this service; UI components
 * never touch IndexedDB directly.
 */
@Injectable({ providedIn: 'root' })
export class LocalDatabaseService {
  private db: IDBPDatabase<RoutivaDbSchema> | null = null;
  private openUserId: string | null = null;

  static databaseName(userId: string): string {
    return `routiva-${userId}`;
  }

  async open(userId: string): Promise<void> {
    if (this.openUserId === userId && this.db !== null) {
      return;
    }
    this.close();
    this.db = await openDB<RoutivaDbSchema>(LocalDatabaseService.databaseName(userId), DB_VERSION, {
      upgrade(database) {
        database.createObjectStore('habits', { keyPath: 'id' });
        const completions = database.createObjectStore('completions', { keyPath: 'id' });
        completions.createIndex('by-habit', 'habitId');
        completions.createIndex('by-date', 'date');
        const outbox = database.createObjectStore('outbox', { keyPath: 'id' });
        outbox.createIndex('by-target', ['entity', 'entityId']);
        database.createObjectStore('conflicts', { keyPath: 'id' });
        database.createObjectStore('kv');
      },
    });
    this.openUserId = userId;
  }

  close(): void {
    this.db?.close();
    this.db = null;
    this.openUserId = null;
  }

  get isOpen(): boolean {
    return this.db !== null;
  }

  /** Permanently removes a user's local data (account deletion or explicit wipe). */
  async destroy(userId: string): Promise<void> {
    if (this.openUserId === userId) {
      this.close();
    }
    await deleteDB(LocalDatabaseService.databaseName(userId));
  }

  async getAll<S extends RecordStore>(store: S): Promise<RecordFor<S>[]> {
    return (await this.database().getAll(store)) as RecordFor<S>[];
  }

  async get<S extends RecordStore>(store: S, id: string): Promise<RecordFor<S> | undefined> {
    return (await this.database().get(store, id)) as RecordFor<S> | undefined;
  }

  async completionsForHabit(habitId: string): Promise<Completion[]> {
    return this.database().getAllFromIndex('completions', 'by-habit', habitId);
  }

  async completionsBetween(from: string, to: string): Promise<Completion[]> {
    return this.database().getAllFromIndex('completions', 'by-date', IDBKeyRange.bound(from, to));
  }

  /**
   * Writes a record and queues its outbox entry in one transaction, so a
   * change is never saved without also being queued for sync (or vice versa).
   * Older queued changes for the same record are replaced: only the latest
   * state needs to reach the server.
   */
  async writeWithOutbox<S extends RecordStore>(store: S, record: RecordFor<S>, entry: OutboxEntry | null): Promise<void> {
    const tx = this.database().transaction([store, 'outbox'], 'readwrite');
    const outbox = tx.objectStore('outbox');
    await tx.objectStore(store).put(record as never);
    if (entry !== null) {
      const superseded = await outbox.index('by-target').getAllKeys([entry.entity, entry.entityId]);
      await Promise.all(superseded.map((key) => outbox.delete(key)));
      await outbox.put(entry);
    }
    await tx.done;
  }

  /** Writes records that came from the server, without queueing anything. */
  async putMany<S extends RecordStore>(store: S, records: readonly RecordFor<S>[]): Promise<void> {
    const tx = this.database().transaction(store, 'readwrite');
    await Promise.all(records.map((record) => tx.store.put(record as never)));
    await tx.done;
  }

  async delete(store: RecordStore, id: string): Promise<void> {
    await this.database().delete(store, id);
  }

  /** Deletes a habit and every completion that belongs to it. */
  async deleteHabitCascade(habitId: string): Promise<void> {
    const tx = this.database().transaction(['habits', 'completions'], 'readwrite');
    const completionKeys = await tx.objectStore('completions').index('by-habit').getAllKeys(habitId);
    await Promise.all(completionKeys.map((key) => tx.objectStore('completions').delete(key)));
    await tx.objectStore('habits').delete(habitId);
    await tx.done;
  }

  async outboxEntries(): Promise<OutboxEntry[]> {
    const entries = await this.database().getAll('outbox');
    return entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /** Queues a change for a non-record entity, replacing older queued changes to the same target. */
  async queue(entry: OutboxEntry): Promise<void> {
    const tx = this.database().transaction('outbox', 'readwrite');
    const superseded = await tx.store.index('by-target').getAllKeys([entry.entity, entry.entityId]);
    await Promise.all(superseded.map((key) => tx.store.delete(key)));
    await tx.store.put(entry);
    await tx.done;
  }

  async putOutbox(entry: OutboxEntry): Promise<void> {
    await this.database().put('outbox', entry);
  }

  async deleteOutbox(id: string): Promise<void> {
    await this.database().delete('outbox', id);
  }

  async pendingOutboxFor(entity: OutboxEntry['entity'], entityId: string): Promise<boolean> {
    return (await this.database().countFromIndex('outbox', 'by-target', [entity, entityId])) > 0;
  }

  async conflicts(): Promise<SyncConflict[]> {
    return this.database().getAll('conflicts');
  }

  async putConflict(conflict: SyncConflict): Promise<void> {
    await this.database().put('conflicts', conflict);
  }

  async deleteConflict(id: string): Promise<void> {
    await this.database().delete('conflicts', id);
  }

  async getValue<T>(key: string): Promise<T | undefined> {
    return (await this.database().get('kv', key)) as T | undefined;
  }

  async setValue<T>(key: string, value: T): Promise<void> {
    await this.database().put('kv', value, key);
  }

  /** Every record for the open user, for the data-export feature. */
  async exportAll(): Promise<Record<string, unknown>> {
    const database = this.database();
    const kvKeys = await database.getAllKeys('kv');
    const kv: Record<string, unknown> = {};
    for (const key of kvKeys) {
      kv[key] = await database.get('kv', key);
    }
    return {
      habits: await database.getAll('habits'),
      completions: await database.getAll('completions'),
      settings: kv,
    };
  }

  private database(): IDBPDatabase<RoutivaDbSchema> {
    if (this.db === null) {
      throw new Error('Local database is not open. Sign in first.');
    }
    return this.db;
  }
}
