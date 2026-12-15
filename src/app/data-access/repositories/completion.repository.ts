import { Injectable, computed, inject, signal } from '@angular/core';
import { DateKey, todayKey } from '../../core/utils/date-key';
import { Completion, completionId } from '../../models/completion/completion.model';
import { Habit } from '../../models/habit/habit.model';
import { LocalDatabaseService } from '../local-storage/local-database.service';
import { SyncRequests, createOutboxEntry } from '../synchronization/outbox';
import { toCompletionDto } from '../synchronization/sync-mappers';

/**
 * Habit completions, local-first.
 *
 * There is at most one record per habit per day (the id is `habitId:date`),
 * so tapping "complete" twice, or a retried request, can never create a
 * duplicate completion or award XP twice.
 */
@Injectable({ providedIn: 'root' })
export class CompletionRepository {
  private readonly db = inject(LocalDatabaseService);
  private readonly syncRequests = inject(SyncRequests);

  private readonly records = signal<ReadonlyMap<string, Completion>>(new Map());

  /** Live completions grouped by habit, then by date. */
  readonly byHabit = computed(() => {
    const grouped = new Map<string, Map<DateKey, Completion>>();
    for (const completion of this.records().values()) {
      if (completion.deletedAt !== undefined) {
        continue;
      }
      let dates = grouped.get(completion.habitId);
      if (dates === undefined) {
        dates = new Map();
        grouped.set(completion.habitId, dates);
      }
      dates.set(completion.date, completion);
    }
    return grouped;
  });

  /** Dates on which each habit was fully completed. */
  readonly completedDatesByHabit = computed(() => {
    const result = new Map<string, Set<DateKey>>();
    for (const [habitId, dates] of this.byHabit()) {
      result.set(habitId, new Set([...dates.values()].filter((item) => item.completed).map((item) => item.date)));
    }
    return result;
  });

  async load(): Promise<void> {
    const all = await this.db.getAll('completions');
    this.records.set(new Map(all.map((completion) => [completion.id, completion])));
  }

  reset(): void {
    this.records.set(new Map());
  }

  get(habitId: string, date: DateKey): Completion | undefined {
    return this.byHabit().get(habitId)?.get(date);
  }

  completedDates(habitId: string): ReadonlySet<DateKey> {
    return this.completedDatesByHabit().get(habitId) ?? new Set();
  }

  /** Marks the habit fully done for the day (sets progress to the target). */
  complete(habit: Habit, date: DateKey = todayKey()): Promise<Completion | null> {
    return this.setProgress(habit, date, habit.target.quantity);
  }

  /** Adds one unit of progress, for quantity habits such as "8 glasses of water". */
  increment(habit: Habit, date: DateKey = todayKey()): Promise<Completion | null> {
    const current = this.get(habit.id, date)?.quantity ?? 0;
    return this.setProgress(habit, date, Math.min(habit.target.quantity, current + 1));
  }

  /** Records progress for a day. A quantity of zero undoes the day and resolves to null. */
  async setProgress(habit: Habit, date: DateKey, quantity: number): Promise<Completion | null> {
    if (date > todayKey()) {
      throw new Error('You cannot complete a habit for a future day.');
    }
    if (date < habit.schedule.startDate) {
      throw new Error('This day is before the habit started.');
    }
    if (quantity <= 0) {
      await this.undo(habit.id, date);
      return null;
    }

    const id = completionId(habit.id, date);
    const existing = this.records().get(id);
    const now = new Date().toISOString();
    const clamped = Math.min(quantity, habit.target.quantity);
    const completion: Completion = {
      id,
      habitId: habit.id,
      date,
      quantity: clamped,
      completed: clamped >= habit.target.quantity,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      completedAt: existing?.deletedAt === undefined && existing?.completedAt ? existing.completedAt : now,
      updatedAt: now,
      version: existing?.version ?? 0,
      syncState: 'pending',
    };
    await this.db.writeWithOutbox(
      'completions',
      completion,
      createOutboxEntry('completion', id, 'upsert', toCompletionDto(completion)),
    );
    this.replace(completion);
    this.syncRequests.request();
    return completion;
  }

  /** Undoes a day's completion. Kept as a tombstone until the server confirms. */
  async undo(habitId: string, date: DateKey): Promise<void> {
    const id = completionId(habitId, date);
    const existing = this.records().get(id);
    if (existing === undefined || existing.deletedAt !== undefined) {
      return;
    }
    const now = new Date().toISOString();
    const tombstone: Completion = { ...existing, deletedAt: now, updatedAt: now, syncState: 'pending' };
    await this.db.writeWithOutbox(
      'completions',
      tombstone,
      createOutboxEntry('completion', id, 'delete', { habitId, date }),
    );
    this.replace(tombstone);
    this.syncRequests.request();
  }

  /** Drops every completion of a habit from memory after the habit is deleted. */
  forgetHabit(habitId: string): void {
    this.records.update((records) => new Map([...records].filter(([, completion]) => completion.habitId !== habitId)));
  }

  private replace(completion: Completion): void {
    this.records.update((records) => new Map(records).set(completion.id, completion));
  }
}
