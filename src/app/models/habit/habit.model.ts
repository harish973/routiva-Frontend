import { HabitSchedule } from '../schedule/schedule.model';
import { SyncMetadata } from '../sync/sync.model';

export type HabitCategory =
  | 'health'
  | 'fitness'
  | 'mindfulness'
  | 'learning'
  | 'productivity'
  | 'social'
  | 'finance'
  | 'creativity'
  | 'other';

export const HABIT_CATEGORIES: readonly HabitCategory[] = [
  'health',
  'fitness',
  'mindfulness',
  'learning',
  'productivity',
  'social',
  'finance',
  'creativity',
  'other',
];

/** How a habit's daily target is measured. */
export interface HabitTarget {
  /** Amount needed to count the day as done, e.g. 8 (glasses) or 30 (minutes). */
  readonly quantity: number;
  /** Display unit, e.g. "minutes", "glasses", "pages". `times` for simple check-offs. */
  readonly unit: string;
}

export interface Habit extends SyncMetadata {
  readonly name: string;
  readonly description?: string;
  readonly category: HabitCategory;
  /** Ionicons name. */
  readonly icon: string;
  /** Accent colour token key from the design system palette. */
  readonly color: HabitColor;
  readonly schedule: HabitSchedule;
  readonly target: HabitTarget;
  readonly reminderEnabled: boolean;
  readonly archived: boolean;
  readonly createdAt: string;
  /** Display order within the user's list. */
  readonly sortOrder: number;
}

export type HabitColor = 'emerald' | 'teal' | 'sky' | 'violet' | 'rose' | 'amber' | 'lime' | 'slate';

export const HABIT_COLORS: readonly HabitColor[] = [
  'emerald',
  'teal',
  'sky',
  'violet',
  'rose',
  'amber',
  'lime',
  'slate',
];

/** Fields a user can set when creating or editing a habit. */
export type HabitDraft = Pick<
  Habit,
  | 'name'
  | 'description'
  | 'category'
  | 'icon'
  | 'color'
  | 'schedule'
  | 'target'
  | 'reminderEnabled'
>;

export type HabitSortField = 'manual' | 'name' | 'created' | 'streak';

export interface HabitListQuery {
  readonly search: string;
  readonly category: HabitCategory | 'all';
  readonly sort: HabitSortField;
  readonly includeArchived: boolean;
}
