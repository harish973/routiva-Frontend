import { DateKey } from '../../core/utils/date-key';
import { HabitCategory } from '../habit/habit.model';

export interface DaySummary {
  readonly date: DateKey;
  readonly due: number;
  readonly completed: number;
  /** 0–1, or null when nothing was due. */
  readonly rate: number | null;
}

export interface HabitStats {
  readonly habitId: string;
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly totalCompletions: number;
  /** Completed ÷ due over the analysis window, 0–1. */
  readonly consistency: number;
}

export interface CategoryProgress {
  readonly category: HabitCategory;
  readonly due: number;
  readonly completed: number;
  readonly rate: number;
}

export interface InsightsOverview {
  readonly todayRate: number | null;
  readonly weekRate: number | null;
  readonly monthRate: number | null;
  readonly currentStreak: number;
  readonly longestStreak: number;
  readonly trend: readonly DaySummary[];
  readonly categories: readonly CategoryProgress[];
  readonly habits: readonly HabitStats[];
}
