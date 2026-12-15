import {
  addDays,
  addMonths,
  diffInDays,
  endOfMonth,
  isDateKey,
  startOfWeek,
  toDateKey,
  toDateKeyInZone,
} from './date-key';

describe('date keys', () => {
  it('validates real calendar dates only', () => {
    expect(isDateKey('2026-02-28')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('2028-02-29')).toBe(true);
    expect(isDateKey('2026-1-1')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('clamps month arithmetic to the end of short months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });

  it('counts calendar days, not 24-hour periods', () => {
    expect(diffInDays('2026-03-01', '2026-04-01')).toBe(31);
    expect(diffInDays('2026-10-01', '2026-11-01')).toBe(31);
  });

  it('uses Monday as the start of the week', () => {
    expect(startOfWeek('2026-01-11')).toBe('2026-01-05');
    expect(startOfWeek('2026-01-05')).toBe('2026-01-05');
  });

  it('finds the end of the month', () => {
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
  });

  it('resolves the same instant to different days in different timezones', () => {
    const instant = new Date('2026-06-01T20:30:00Z');
    expect(toDateKeyInZone(instant, 'America/New_York')).toBe('2026-06-01');
    expect(toDateKeyInZone(instant, 'Asia/Kolkata')).toBe('2026-06-02');
    expect(toDateKeyInZone(instant, 'Pacific/Auckland')).toBe('2026-06-02');
  });

  it('formats local dates', () => {
    expect(toDateKey(new Date(2026, 0, 9))).toBe('2026-01-09');
  });
});
