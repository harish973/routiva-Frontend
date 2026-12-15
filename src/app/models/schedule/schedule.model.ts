import { DateKey } from '../../core/utils/date-key';

/** Every day. */
export interface DailyFrequency {
  readonly kind: 'daily';
}

/** Specific days of the week. 0 = Sunday … 6 = Saturday. */
export interface WeekdaysFrequency {
  readonly kind: 'weekdays';
  readonly days: readonly number[];
}

/** A number of completions per Monday-based week, on any days. */
export interface WeeklyFrequency {
  readonly kind: 'weekly';
  readonly timesPerWeek: number;
}

/**
 * Specific days of the month. Days past the end of a short month fall on
 * that month's last day (31 → 30 April, 28/29 February).
 */
export interface MonthlyFrequency {
  readonly kind: 'monthly';
  readonly daysOfMonth: readonly number[];
}

/** Every N days counted from the start date. */
export interface IntervalFrequency {
  readonly kind: 'interval';
  readonly everyNDays: number;
}

export type Frequency =
  | DailyFrequency
  | WeekdaysFrequency
  | WeeklyFrequency
  | MonthlyFrequency
  | IntervalFrequency;

export type FrequencyKind = Frequency['kind'];

export interface HabitSchedule {
  readonly frequency: Frequency;
  readonly startDate: DateKey;
  readonly endDate?: DateKey;
  /** Local reminder time as HH:mm, if the habit has a reminder. */
  readonly reminderTime?: string;
}
