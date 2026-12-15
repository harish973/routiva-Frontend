import { Injectable, computed, inject, signal } from '@angular/core';
import { validateSchedule } from '../../core/domain/schedule.rules';
import { Habit, HabitDraft } from '../../models/habit/habit.model';
import { LocalDatabaseService } from '../local-storage/local-database.service';
import { SyncRequests, createOutboxEntry } from '../synchronization/outbox';
import { toHabitDto } from '../synchronization/sync-mappers';

export class HabitValidationError extends Error {
  constructor(readonly errors: readonly string[]) {
    super(errors.join(' '));
    this.name = 'HabitValidationError';
  }
}

/**
 * Habits, local-first: every change is written to the device immediately and
 * queued for the server in the same transaction.
 */
@Injectable({ providedIn: 'root' })
export class HabitRepository {
  private readonly db = inject(LocalDatabaseService);
  private readonly syncRequests = inject(SyncRequests);

  private readonly all = signal<readonly Habit[]>([]);
  private readonly loadedSignal = signal(false);

  /** Live habits (not deleted), in the user's order. */
  readonly habits = computed(() =>
    this.all()
      .filter((habit) => habit.deletedAt === undefined)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)),
  );
  readonly activeHabits = computed(() => this.habits().filter((habit) => !habit.archived));
  readonly loaded = this.loadedSignal.asReadonly();

  async load(): Promise<void> {
    this.all.set(await this.db.getAll('habits'));
    this.loadedSignal.set(true);
  }

  reset(): void {
    this.all.set([]);
    this.loadedSignal.set(false);
  }

  find(id: string): Habit | undefined {
    return this.habits().find((habit) => habit.id === id);
  }

  /** Total habits ever created on this account, including archived ones. */
  readonly createdCount = computed(() => this.all().length);

  async create(draft: HabitDraft): Promise<Habit> {
    this.validate(draft);
    const now = new Date().toISOString();
    const habit: Habit = {
      ...normaliseDraft(draft),
      id: crypto.randomUUID(),
      archived: false,
      createdAt: now,
      updatedAt: now,
      version: 0,
      syncState: 'pending',
      sortOrder: this.nextSortOrder(),
    };
    await this.save(habit);
    return habit;
  }

  async update(id: string, draft: HabitDraft): Promise<Habit> {
    this.validate(draft);
    return this.patch(id, normaliseDraft(draft));
  }

  async setArchived(id: string, archived: boolean): Promise<Habit> {
    return this.patch(id, { archived });
  }

  async setReminder(id: string, enabled: boolean, time?: string): Promise<Habit> {
    const existing = this.require(id);
    const schedule = { ...existing.schedule, reminderTime: time ?? existing.schedule.reminderTime };
    if (enabled && schedule.reminderTime === undefined) {
      throw new HabitValidationError(['Choose a reminder time first.']);
    }
    return this.patch(id, { reminderEnabled: enabled, schedule });
  }

  async reorder(orderedIds: readonly string[]): Promise<void> {
    for (const [index, id] of orderedIds.entries()) {
      const habit = this.find(id);
      if (habit !== undefined && habit.sortOrder !== index) {
        await this.patch(id, { sortOrder: index });
      }
    }
  }

  /**
   * Deletes a habit. It is tombstoned locally until the server confirms, so
   * an offline delete is not lost and cannot be resurrected by a later pull.
   */
  async delete(id: string): Promise<void> {
    const existing = this.require(id);
    const now = new Date().toISOString();
    const tombstone: Habit = { ...existing, deletedAt: now, updatedAt: now, syncState: 'pending' };
    await this.db.writeWithOutbox('habits', tombstone, createOutboxEntry('habit', id, 'delete', { id }));
    this.replaceInMemory(tombstone);
    this.syncRequests.request();
  }

  private async patch(id: string, changes: Partial<Habit>): Promise<Habit> {
    const existing = this.require(id);
    const updated: Habit = { ...existing, ...changes, updatedAt: new Date().toISOString(), syncState: 'pending' };
    await this.save(updated);
    return updated;
  }

  private async save(habit: Habit): Promise<void> {
    await this.db.writeWithOutbox('habits', habit, createOutboxEntry('habit', habit.id, 'upsert', toHabitDto(habit)));
    this.replaceInMemory(habit);
    this.syncRequests.request();
  }

  private replaceInMemory(habit: Habit): void {
    this.all.update((habits) => [...habits.filter((item) => item.id !== habit.id), habit]);
  }

  private require(id: string): Habit {
    const habit = this.find(id);
    if (habit === undefined) {
      throw new HabitValidationError(['This habit no longer exists.']);
    }
    return habit;
  }

  private nextSortOrder(): number {
    return this.habits().reduce((max, habit) => Math.max(max, habit.sortOrder + 1), 0);
  }

  private validate(draft: HabitDraft): void {
    const errors = [...validateSchedule(draft.schedule)];
    if (draft.name.trim().length === 0) {
      errors.push('Give the habit a name.');
    }
    if (draft.name.trim().length > 60) {
      errors.push('Habit names can be up to 60 characters.');
    }
    if ((draft.description ?? '').length > 280) {
      errors.push('Descriptions can be up to 280 characters.');
    }
    if (!Number.isFinite(draft.target.quantity) || draft.target.quantity <= 0 || draft.target.quantity > 10_000) {
      errors.push('The daily target must be between 1 and 10,000.');
    }
    if (draft.target.unit.trim().length === 0) {
      errors.push('Give the target a unit, for example “minutes”.');
    }
    if (draft.reminderEnabled && draft.schedule.reminderTime === undefined) {
      errors.push('Choose a reminder time or turn the reminder off.');
    }
    if (errors.length > 0) {
      throw new HabitValidationError(errors);
    }
  }
}

function normaliseDraft(draft: HabitDraft): HabitDraft {
  const description = draft.description?.trim();
  return {
    ...draft,
    name: draft.name.trim(),
    description: description ? description : undefined,
    target: { quantity: draft.target.quantity, unit: draft.target.unit.trim() },
  };
}
