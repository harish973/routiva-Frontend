import { HabitSchedule } from '../../models/schedule/schedule.model';
import {
  DateKey,
  addDays,
  dayOfWeek,
  daysInMonth,
  diffInDays,
  eachDay,
  fromDateKey,
  isDateKey,
  startOfWeek,
} from '../utils/date-key';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Returns human-readable validation errors; an empty array means the schedule is valid. */
export function validateSchedule(schedule: HabitSchedule): string[] {
  const errors: string[] = [];
  const { frequency, startDate, endDate, reminderTime } = schedule;

  if (!isDateKey(startDate)) {
    errors.push('Start date is not a valid date.');
  }
  if (endDate !== undefined) {
    if (!isDateKey(endDate)) {
      errors.push('End date is not a valid date.');
    } else if (isDateKey(startDate) && endDate < startDate) {
      errors.push('End date must be on or after the start date.');
    }
  }
  if (reminderTime !== undefined && !TIME_PATTERN.test(reminderTime)) {
    errors.push('Reminder time must be in HH:mm format.');
  }

  switch (frequency.kind) {
    case 'daily':
      break;
    case 'weekdays':
      if (frequency.days.length === 0) {
        errors.push('Choose at least one day of the week.');
      }
      if (frequency.days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        errors.push('Days of the week must be between Sunday and Saturday.');
      }
      break;
    case 'weekly':
      if (!Number.isInteger(frequency.timesPerWeek) || frequency.timesPerWeek < 1 || frequency.timesPerWeek > 7) {
        errors.push('Times per week must be between 1 and 7.');
      }
      break;
    case 'monthly':
      if (frequency.daysOfMonth.length === 0) {
        errors.push('Choose at least one day of the month.');
      }
      if (frequency.daysOfMonth.some((day) => !Number.isInteger(day) || day < 1 || day > 31)) {
        errors.push('Days of the month must be between 1 and 31.');
      }
      break;
    case 'interval':
      if (!Number.isInteger(frequency.everyNDays) || frequency.everyNDays < 2 || frequency.everyNDays > 365) {
        errors.push('Repeat interval must be between 2 and 365 days.');
      }
      break;
  }

  return errors;
}

export function isWithinSchedule(schedule: HabitSchedule, date: DateKey): boolean {
  if (date < schedule.startDate) {
    return false;
  }
  return schedule.endDate === undefined || date <= schedule.endDate;
}

/**
 * True when the habit has a fixed occurrence on this day.
 * Weekly-count habits have no fixed days, so they are "available" on every day
 * of their range; use {@link dueUnitsOn} for due counts.
 */
export function isScheduledOn(schedule: HabitSchedule, date: DateKey): boolean {
  if (!isWithinSchedule(schedule, date)) {
    return false;
  }
  const { frequency } = schedule;
  switch (frequency.kind) {
    case 'daily':
    case 'weekly':
      return true;
    case 'weekdays':
      return frequency.days.includes(dayOfWeek(date));
    case 'monthly': {
      const parsed = fromDateKey(date);
      const day = parsed.getDate();
      const lastDay = daysInMonth(parsed.getFullYear(), parsed.getMonth());
      return frequency.daysOfMonth.some((target) => Math.min(target, lastDay) === day);
    }
    case 'interval':
      return diffInDays(schedule.startDate, date) % frequency.everyNDays === 0;
  }
}

export interface DueContext {
  readonly today: DateKey;
  /** Days on which the habit was fully completed. */
  readonly completedDates: ReadonlySet<DateKey>;
}

/**
 * How many occurrences of the habit count as "due" on a day, for progress and
 * completion-rate maths.
 *
 * Fixed-day habits: 1 on each scheduled day.
 *
 * Weekly-count habits (N times per week, any days):
 * - each day it was completed counts as one due-and-done occurrence;
 * - today counts as due while the week's target is still unmet;
 * - on the last day of a finished week, any shortfall counts as missed.
 * This means a weekly habit never makes a day look "failed" just because the
 * user chose to do it on another day of the same week.
 */
export function dueUnitsOn(schedule: HabitSchedule, date: DateKey, context: DueContext): number {
  if (date > context.today || !isScheduledOn(schedule, date)) {
    return 0;
  }
  if (schedule.frequency.kind !== 'weekly') {
    return 1;
  }

  const target = schedule.frequency.timesPerWeek;
  const weekStart = startOfWeek(date);
  const weekEnd = addDays(weekStart, 6);
  const completedThisWeek = countCompletedBetween(context.completedDates, weekStart, weekEnd, schedule);
  const completedToday = context.completedDates.has(date);

  let units = completedToday ? 1 : 0;
  if (date === context.today && !completedToday && completedThisWeek < target) {
    units += 1;
  }
  const lastActiveDay = schedule.endDate !== undefined && schedule.endDate < weekEnd ? schedule.endDate : weekEnd;
  if (date === lastActiveDay && date < context.today) {
    units += Math.max(0, target - completedThisWeek);
  }
  return units;
}

export function completedUnitsOn(schedule: HabitSchedule, date: DateKey, context: DueContext): number {
  if (date > context.today || !isScheduledOn(schedule, date)) {
    return 0;
  }
  return context.completedDates.has(date) ? 1 : 0;
}

/** Whether the habit belongs on the "today" list for a given day. */
export function isActionableOn(schedule: HabitSchedule, date: DateKey, context: DueContext): boolean {
  if (!isScheduledOn(schedule, date)) {
    return false;
  }
  if (schedule.frequency.kind !== 'weekly') {
    return true;
  }
  if (context.completedDates.has(date)) {
    return true;
  }
  const weekStart = startOfWeek(date);
  const completed = countCompletedBetween(context.completedDates, weekStart, addDays(weekStart, 6), schedule);
  return completed < schedule.frequency.timesPerWeek;
}

/** Next scheduled day on or after `from`, or null if the schedule ends first. Looks ahead at most a year. */
export function nextScheduledDate(schedule: HabitSchedule, from: DateKey): DateKey | null {
  const start = from < schedule.startDate ? schedule.startDate : from;
  for (let offset = 0; offset <= 366; offset += 1) {
    const candidate = addDays(start, offset);
    if (schedule.endDate !== undefined && candidate > schedule.endDate) {
      return null;
    }
    if (isScheduledOn(schedule, candidate)) {
      return candidate;
    }
  }
  return null;
}

function countCompletedBetween(
  completed: ReadonlySet<DateKey>,
  from: DateKey,
  to: DateKey,
  schedule: HabitSchedule,
): number {
  return eachDay(from, to).filter((day) => completed.has(day) && isWithinSchedule(schedule, day)).length;
}

/** Plain-language description of a schedule, e.g. "Mon, Wed, Fri" or "3× a week". */
export function describeFrequency(schedule: HabitSchedule): string {
  const { frequency } = schedule;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  switch (frequency.kind) {
    case 'daily':
      return 'Every day';
    case 'weekdays': {
      const sorted = [...frequency.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (sorted.length === 7) {
        return 'Every day';
      }
      if (sorted.length === 5 && sorted.every((day) => day >= 1 && day <= 5)) {
        return 'Weekdays';
      }
      if (sorted.length === 2 && sorted.includes(0) && sorted.includes(6)) {
        return 'Weekends';
      }
      return sorted.map((day) => dayNames[day]).join(', ');
    }
    case 'weekly':
      return `${frequency.timesPerWeek}× a week`;
    case 'monthly': {
      const days = [...frequency.daysOfMonth].sort((a, b) => a - b).map(ordinal);
      return `Monthly on the ${days.join(', ')}`;
    }
    case 'interval':
      return `Every ${frequency.everyNDays} days`;
  }
}

function ordinal(value: number): string {
  const remainder100 = value % 100;
  if (remainder100 >= 11 && remainder100 <= 13) {
    return `${value}th`;
  }
  const suffix = ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th';
  return `${value}${suffix}`;
}
