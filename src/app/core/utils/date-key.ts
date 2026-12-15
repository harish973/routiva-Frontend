/**
 * A calendar day in the user's local timezone, formatted as YYYY-MM-DD.
 *
 * Completions and schedules are keyed by local calendar day rather than by
 * UTC timestamp so that "today" always means the user's today, even when the
 * device timezone changes while travelling.
 */
export type DateKey = string;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: string): value is DateKey {
  if (!DATE_KEY_PATTERN.test(value)) {
    return false;
  }
  const date = fromDateKey(value);
  return toDateKey(date) === value;
}

/** Formats a Date as a local calendar day. */
export function toDateKey(date: Date): DateKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats an instant as a calendar day in an explicit IANA timezone.
 * Used when reconciling server timestamps with the user's profile timezone.
 */
export function toDateKeyInZone(instant: Date, timeZone: string): DateKey {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Parses a DateKey as local midday, which avoids DST edge cases at midnight. */
export function fromDateKey(key: DateKey): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDays(key: DateKey, amount: number): DateKey {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

export function addMonths(key: DateKey, amount: number): DateKey {
  const date = fromDateKey(key);
  const targetDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + amount);
  date.setDate(Math.min(targetDay, daysInMonth(date.getFullYear(), date.getMonth())));
  return toDateKey(date);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffInDays(from: DateKey, to: DateKey): number {
  const msPerDay = 86_400_000;
  return Math.round((fromDateKey(to).getTime() - fromDateKey(from).getTime()) / msPerDay);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(key: DateKey): number {
  return fromDateKey(key).getDay();
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** Monday-based start of the week containing `key`. */
export function startOfWeek(key: DateKey): DateKey {
  const offset = (dayOfWeek(key) + 6) % 7;
  return addDays(key, -offset);
}

export function startOfMonth(key: DateKey): DateKey {
  return `${key.slice(0, 7)}-01`;
}

export function endOfMonth(key: DateKey): DateKey {
  const date = fromDateKey(key);
  const last = daysInMonth(date.getFullYear(), date.getMonth());
  return `${key.slice(0, 7)}-${String(last).padStart(2, '0')}`;
}

/** Inclusive list of days between two keys. */
export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const days: DateKey[] = [];
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    days.push(cursor);
  }
  return days;
}

export function todayKey(now: Date = new Date()): DateKey {
  return toDateKey(now);
}
