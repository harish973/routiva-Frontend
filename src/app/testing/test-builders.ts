import { Habit, HabitDraft } from '../models/habit/habit.model';

/** Test-only helpers for building valid domain objects. Not bundled into the app. */
export function habitDraft(overrides: Partial<HabitDraft> = {}): HabitDraft {
  return {
    name: 'Read',
    description: 'Ten pages before bed',
    category: 'learning',
    icon: 'book-outline',
    color: 'emerald',
    schedule: { startDate: '2026-01-01', frequency: { kind: 'daily' } },
    target: { quantity: 1, unit: 'times' },
    reminderEnabled: false,
    ...overrides,
  };
}

export function habit(overrides: Partial<Habit> = {}): Habit {
  return {
    ...habitDraft(),
    id: 'habit-1',
    archived: false,
    createdAt: '2026-01-01T08:00:00.000Z',
    updatedAt: '2026-01-01T08:00:00.000Z',
    version: 1,
    syncState: 'synced',
    sortOrder: 0,
    ...overrides,
  };
}
