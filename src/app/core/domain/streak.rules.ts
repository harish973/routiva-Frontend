import { HabitSchedule } from '../../models/schedule/schedule.model';
import { DateKey, addDays, startOfWeek } from '../utils/date-key';
import { DueContext, completedUnitsOn, dueUnitsOn, isScheduledOn } from './schedule.rules';

export interface StreakResult {
  readonly current: number;
  readonly longest: number;
  readonly unit: 'days' | 'weeks';
}

/** One unbroken run of completed occurrences. */
export interface StreakRun {
  readonly startDate: DateKey;
  /** Each date on which the run grew, in order. */
  readonly occurrenceDates: readonly DateKey[];
}

const MAX_LOOKBACK_DAYS = 3660;

/**
 * Habit streaks.
 *
 * Fixed-day habits count consecutive *scheduled* days that were completed;
 * unscheduled days neither extend nor break the streak. Today not being done
 * yet does not break the streak, because the day is not over.
 *
 * Weekly-count habits count consecutive Monday-based weeks in which the
 * target was met. The current week only counts once its target is met, and
 * does not break the streak while still in progress.
 */
export function calculateHabitStreak(schedule: HabitSchedule, context: DueContext): StreakResult {
  const runs = collectRuns(schedule, context);
  const unit = schedule.frequency.kind === 'weekly' ? 'weeks' : 'days';
  const longest = runs.reduce((max, run) => Math.max(max, run.occurrenceDates.length), 0);
  const last = runs.at(-1);
  const current = last !== undefined && runIsOngoing(schedule, last, context) ? last.occurrenceDates.length : 0;
  return { current, longest, unit };
}

/** All streak runs from the start date to today, oldest first. */
export function collectRuns(schedule: HabitSchedule, context: DueContext): StreakRun[] {
  return schedule.frequency.kind === 'weekly'
    ? collectWeeklyRuns(schedule, context)
    : collectDailyRuns(schedule, context);
}

function collectDailyRuns(schedule: HabitSchedule, context: DueContext): StreakRun[] {
  const runs: StreakRun[] = [];
  let current: DateKey[] = [];
  const end = schedule.endDate !== undefined && schedule.endDate < context.today ? schedule.endDate : context.today;
  const start = clampStart(schedule.startDate, end);

  for (let day = start; day <= end; day = addDays(day, 1)) {
    if (!isScheduledOn(schedule, day)) {
      continue;
    }
    if (context.completedDates.has(day)) {
      current.push(day);
    } else if (day !== context.today) {
      if (current.length > 0) {
        runs.push({ startDate: current[0], occurrenceDates: current });
      }
      current = [];
    }
  }
  if (current.length > 0) {
    runs.push({ startDate: current[0], occurrenceDates: current });
  }
  return runs;
}

function collectWeeklyRuns(schedule: HabitSchedule, context: DueContext): StreakRun[] {
  if (schedule.frequency.kind !== 'weekly') {
    return [];
  }
  const target = schedule.frequency.timesPerWeek;
  const runs: StreakRun[] = [];
  let current: DateKey[] = [];
  const end = schedule.endDate !== undefined && schedule.endDate < context.today ? schedule.endDate : context.today;
  const currentWeek = startOfWeek(context.today);

  for (let week = startOfWeek(clampStart(schedule.startDate, end)); week <= end; week = addDays(week, 7)) {
    let count = 0;
    let metOn: DateKey | null = null;
    for (let offset = 0; offset < 7; offset += 1) {
      const day = addDays(week, offset);
      if (day <= end && context.completedDates.has(day) && isScheduledOn(schedule, day)) {
        count += 1;
        if (count === target) {
          metOn = day;
        }
      }
    }
    if (metOn !== null) {
      current.push(metOn);
    } else if (week !== currentWeek) {
      if (current.length > 0) {
        runs.push({ startDate: current[0], occurrenceDates: current });
      }
      current = [];
    }
  }
  if (current.length > 0) {
    runs.push({ startDate: current[0], occurrenceDates: current });
  }
  return runs;
}

function runIsOngoing(schedule: HabitSchedule, run: StreakRun, context: DueContext): boolean {
  const lastOccurrence = run.occurrenceDates.at(-1);
  if (lastOccurrence === undefined) {
    return false;
  }
  if (schedule.frequency.kind === 'weekly') {
    const lastWeek = startOfWeek(lastOccurrence);
    const thisWeek = startOfWeek(context.today);
    return lastWeek === thisWeek || addDays(lastWeek, 7) === thisWeek;
  }
  // Ongoing if no scheduled day between the last occurrence and today (exclusive) was missed.
  for (let day = addDays(lastOccurrence, 1); day < context.today; day = addDays(day, 1)) {
    if (isScheduledOn(schedule, day) && !context.completedDates.has(day)) {
      return false;
    }
  }
  return true;
}

export interface DayPerformanceSource {
  readonly schedule: HabitSchedule;
  readonly completedDates: ReadonlySet<DateKey>;
}

/**
 * A "perfect day" has at least one due habit and every due habit done.
 * Days with nothing due are skipped: they neither extend nor break the streak.
 */
export function isPerfectDay(habits: readonly DayPerformanceSource[], date: DateKey, today: DateKey): boolean {
  let due = 0;
  let missed = 0;
  for (const habit of habits) {
    const context = { today, completedDates: habit.completedDates };
    const units = dueUnitsOn(habit.schedule, date, context);
    due += units;
    missed += units - completedUnitsOn(habit.schedule, date, context);
  }
  return due > 0 && missed === 0;
}

function hasAnythingDue(habits: readonly DayPerformanceSource[], date: DateKey, today: DateKey): boolean {
  return habits.some((habit) => dueUnitsOn(habit.schedule, date, { today, completedDates: habit.completedDates }) > 0);
}

/** Overall streak of perfect days across all habits. */
export function calculateOverallStreak(habits: readonly DayPerformanceSource[], today: DateKey): StreakResult {
  if (habits.length === 0) {
    return { current: 0, longest: 0, unit: 'days' };
  }
  const earliest = habits.reduce(
    (min, habit) => (habit.schedule.startDate < min ? habit.schedule.startDate : min),
    today,
  );
  let longest = 0;
  let run = 0;
  for (let day = clampStart(earliest, today); day <= today; day = addDays(day, 1)) {
    if (!hasAnythingDue(habits, day, today)) {
      continue;
    }
    if (isPerfectDay(habits, day, today)) {
      run += 1;
      longest = Math.max(longest, run);
    } else if (day !== today) {
      run = 0;
    }
  }
  return { current: run, longest, unit: 'days' };
}

function clampStart(start: DateKey, end: DateKey): DateKey {
  const earliestAllowed = addDays(end, -MAX_LOOKBACK_DAYS);
  return start < earliestAllowed ? earliestAllowed : start;
}
