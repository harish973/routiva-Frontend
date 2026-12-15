import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { APP_ENVIRONMENT } from '../../core/configuration/app-environment';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { OutboxEntry, SyncConflict, SyncStatus } from '../../models/sync/sync.model';
import { ApiError, CompletionDto, ConflictResponse, HabitDto, PreferencesDto } from '../api/api-contracts';
import { SyncApi } from '../api/sync.api';
import { LocalDatabaseService } from '../local-storage/local-database.service';
import { CompletionRepository } from '../repositories/completion.repository';
import { HabitRepository } from '../repositories/habit.repository';
import { SyncRequests, withFailedAttempt } from './outbox';
import { fromCompletionDto, fromHabitDto } from './sync-mappers';

const PERIODIC_SYNC_MS = 5 * 60_000;
const HABIT_CURSOR = 'sync.cursor.habits';
const COMPLETION_CURSOR = 'sync.cursor.completions';
const LAST_SYNC = 'sync.lastSyncedAt';

/**
 * Pushes queued local changes and pulls server changes.
 * The conflict rules are documented in docs/OFFLINE-SYNC.md.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly environment = inject(APP_ENVIRONMENT);
  private readonly db = inject(LocalDatabaseService);
  private readonly api = inject(SyncApi);
  private readonly connectivity = inject(ConnectivityService);
  private readonly habits = inject(HabitRepository);
  private readonly completions = inject(CompletionRepository);
  private readonly destroyRef = inject(DestroyRef);

  private readonly pending = signal(0);
  private readonly conflictList = signal<readonly SyncConflict[]>([]);
  private readonly running = signal(false);
  private readonly lastError = signal<string | null>(null);
  private readonly lastSyncedAt = signal<string | null>(null);
  private active = false;
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly conflicts = this.conflictList.asReadonly();

  readonly status = computed<SyncStatus>(() => {
    if (this.environment.backendMode === 'development') {
      return { kind: 'local-only' };
    }
    if (!this.connectivity.online()) {
      return { kind: 'offline', pending: this.pending() };
    }
    if (this.running()) {
      return { kind: 'syncing', pending: this.pending() };
    }
    const error = this.lastError();
    if (error !== null) {
      return { kind: 'error', pending: this.pending(), message: error };
    }
    return { kind: 'synced', lastSyncedAt: this.lastSyncedAt() ?? new Date().toISOString() };
  });

  constructor() {
    inject(SyncRequests)
      .requested$.pipe(debounceTime(600), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.syncNow());

    effect(() => {
      if (this.connectivity.online()) {
        void this.syncNow();
      }
    });

    this.destroyRef.onDestroy(() => this.stop());
  }

  /** Call once the local database is open for the signed-in user. */
  async start(): Promise<void> {
    this.active = true;
    this.lastSyncedAt.set((await this.db.getValue<string>(LAST_SYNC)) ?? null);
    await this.refreshCounters();
    this.timer ??= setInterval(() => void this.syncNow(), PERIODIC_SYNC_MS);
    await this.syncNow();
  }

  stop(): void {
    this.active = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.pending.set(0);
    this.conflictList.set([]);
    this.lastError.set(null);
  }

  /** Runs one push-then-pull cycle. Concurrent calls share the same run. */
  syncNow(): Promise<void> {
    if (!this.canSync()) {
      return this.active && this.db.isOpen ? this.refreshCounters() : Promise.resolve();
    }
    this.inFlight ??= this.runCycle().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  /** Resolves a conflict by keeping the server copy (already applied) or re-sending the local one. */
  async resolveConflict(conflictId: string, keep: 'mine' | 'theirs'): Promise<void> {
    const conflict = this.conflictList().find((item) => item.id === conflictId);
    if (conflict === undefined) {
      return;
    }
    if (keep === 'mine' && conflict.entity === 'habit') {
      const server = conflict.serverCopy as HabitDto;
      const local = conflict.localCopy as HabitDto;
      // Re-base the local edit on the server's version so it is accepted.
      const rebased = fromHabitDto({ ...local, version: server.version, updatedAt: new Date().toISOString() });
      await this.db.writeWithOutbox('habits', { ...rebased, syncState: 'pending' }, {
        id: crypto.randomUUID(),
        entity: 'habit',
        entityId: rebased.id,
        operation: 'upsert',
        payload: { ...local, version: server.version },
        createdAt: new Date().toISOString(),
        attempts: 0,
        nextAttemptAt: new Date().toISOString(),
      });
    }
    await this.db.deleteConflict(conflictId);
    await this.habits.load();
    await this.refreshCounters();
    void this.syncNow();
  }

  private canSync(): boolean {
    return (
      this.active &&
      this.db.isOpen &&
      this.environment.backendMode === 'remote' &&
      this.connectivity.online()
    );
  }

  private async runCycle(): Promise<void> {
    this.running.set(true);
    try {
      const pushError = await this.push();
      await this.pull();
      const now = new Date().toISOString();
      await this.db.setValue(LAST_SYNC, now);
      this.lastSyncedAt.set(now);
      this.lastError.set(pushError);
    } catch (error) {
      this.lastError.set(error instanceof ApiError ? error.message : 'Sync failed. Your changes are saved on this device.');
    } finally {
      await this.refreshCounters();
      this.running.set(false);
    }
  }

  /** Sends queued changes. Returns a message if some changes could not be sent. */
  private async push(): Promise<string | null> {
    const now = Date.now();
    const entries = (await this.db.outboxEntries())
      .filter((entry) => Date.parse(entry.nextAttemptAt) <= now)
      .sort((a, b) => pushPriority(a) - pushPriority(b) || a.createdAt.localeCompare(b.createdAt));

    let failure: string | null = null;
    let changed = false;
    for (const entry of entries) {
      try {
        await this.pushEntry(entry);
        await this.db.deleteOutbox(entry.id);
        changed = true;
      } catch (error) {
        const apiError = error instanceof ApiError ? error : new ApiError(0, 'Sync failed.');
        if (apiError.status === 409 && entry.entity === 'habit') {
          await this.recordHabitConflict(entry, apiError);
          await this.db.deleteOutbox(entry.id);
          changed = true;
          continue;
        }
        // Keep the change queued and back off; local data is never discarded.
        await this.db.putOutbox(withFailedAttempt(entry, apiError.message));
        failure = apiError.isRetryable
          ? 'Some changes are waiting to sync.'
          : `A change could not be saved to the server: ${apiError.message}`;
        if (apiError.isNetworkError) {
          break;
        }
      }
    }
    if (changed) {
      await Promise.all([this.habits.load(), this.completions.load()]);
    }
    return failure;
  }

  private async pushEntry(entry: OutboxEntry): Promise<void> {
    switch (`${entry.entity}:${entry.operation}`) {
      case 'habit:upsert': {
        const payload = entry.payload as HabitDto;
        const saved = await this.api.upsertHabit({ ...payload, baseVersion: payload.version }, entry.id);
        await this.acceptServerHabit(payload, saved);
        return;
      }
      case 'habit:delete':
        await this.ignoreNotFound(() => this.api.deleteHabit(entry.entityId, entry.id));
        await this.db.deleteHabitCascade(entry.entityId);
        this.completions.forgetHabit(entry.entityId);
        return;
      case 'completion:upsert': {
        const payload = entry.payload as CompletionDto;
        const saved = await this.api.completeHabit(
          payload.habitId,
          { date: payload.date, quantity: payload.quantity, timeZone: payload.timeZone, completedAt: payload.completedAt },
          entry.id,
        );
        const local = await this.db.get('completions', payload.id);
        if (local !== undefined && local.updatedAt === payload.updatedAt) {
          await this.db.putMany('completions', [fromCompletionDto(saved)]);
        }
        return;
      }
      case 'completion:delete': {
        const { habitId, date } = entry.payload as { habitId: string; date: string };
        await this.ignoreNotFound(() => this.api.undoCompletion(habitId, date, entry.id));
        const local = await this.db.get('completions', entry.entityId);
        if (local?.deletedAt !== undefined) {
          await this.db.delete('completions', entry.entityId);
        }
        return;
      }
      case 'preferences:upsert':
        await this.api.putPreferences(entry.payload as PreferencesDto, entry.id);
        return;
      default:
        throw new ApiError(400, `Unknown change type ${entry.entity}:${entry.operation}.`);
    }
  }

  /** Stores the server's copy unless the user edited the habit again while the request was in flight. */
  private async acceptServerHabit(sent: HabitDto, saved: HabitDto): Promise<void> {
    const local = await this.db.get('habits', sent.id);
    if (local === undefined) {
      return;
    }
    if (local.updatedAt === sent.updatedAt) {
      await this.db.putMany('habits', [fromHabitDto(saved)]);
    } else {
      // A newer local edit is queued; adopt the server version so it is not rejected as stale.
      await this.db.putMany('habits', [{ ...local, version: saved.version }]);
    }
  }

  private async recordHabitConflict(entry: OutboxEntry, error: ApiError): Promise<void> {
    const body = error.body as ConflictResponse<HabitDto> | null;
    if (body?.current === undefined) {
      throw error;
    }
    await this.db.putMany('habits', [fromHabitDto(body.current)]);
    await this.db.putConflict({
      id: crypto.randomUUID(),
      entity: 'habit',
      entityId: entry.entityId,
      localCopy: entry.payload,
      serverCopy: body.current,
      detectedAt: new Date().toISOString(),
    });
  }

  private async pull(): Promise<void> {
    const habitCursor = (await this.db.getValue<string>(HABIT_CURSOR)) ?? null;
    const habitChanges = await this.api.habitChanges(habitCursor);
    for (const dto of habitChanges.items) {
      if (await this.hasLocalChanges('habit', dto.id)) {
        continue;
      }
      if (dto.deletedAt !== undefined) {
        await this.db.deleteHabitCascade(dto.id);
      } else {
        await this.db.putMany('habits', [fromHabitDto(dto)]);
      }
    }
    await this.db.setValue(HABIT_CURSOR, habitChanges.cursor);

    const completionCursor = (await this.db.getValue<string>(COMPLETION_CURSOR)) ?? null;
    const completionChanges = await this.api.completionChanges(completionCursor);
    for (const dto of completionChanges.items) {
      if (await this.hasLocalChanges('completion', dto.id)) {
        continue;
      }
      if (dto.deletedAt !== undefined) {
        await this.db.delete('completions', dto.id);
      } else {
        await this.db.putMany('completions', [fromCompletionDto(dto)]);
      }
    }
    await this.db.setValue(COMPLETION_CURSOR, completionChanges.cursor);

    if (habitChanges.items.length > 0 || completionChanges.items.length > 0) {
      await Promise.all([this.habits.load(), this.completions.load()]);
    }
  }

  /** Local edits that have not reached the server win over pulled server data. */
  private async hasLocalChanges(entity: 'habit' | 'completion', id: string): Promise<boolean> {
    if (await this.db.pendingOutboxFor(entity, id)) {
      return true;
    }
    const local = entity === 'habit' ? await this.db.get('habits', id) : await this.db.get('completions', id);
    return local !== undefined && local.syncState !== 'synced';
  }

  private async ignoreNotFound(request: () => Promise<void>): Promise<void> {
    try {
      await request();
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        throw error;
      }
    }
  }

  private async refreshCounters(): Promise<void> {
    if (!this.db.isOpen) {
      return;
    }
    this.pending.set((await this.db.outboxEntries()).length);
    this.conflictList.set(await this.db.conflicts());
  }
}

/** Habits must exist on the server before their completions; deletes go last. */
function pushPriority(entry: OutboxEntry): number {
  if (entry.entity === 'habit' && entry.operation === 'upsert') {
    return 0;
  }
  if (entry.entity === 'completion') {
    return 1;
  }
  if (entry.entity === 'habit') {
    return 2;
  }
  return 3;
}
