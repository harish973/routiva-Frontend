import { HabitSchedule } from '../../models/schedule/schedule.model';
import { addDays, eachDay } from '../utils/date-key';
import { calculateHabitStreak, calculateOverallStreak, isPerfectDay } from './streak.rules';

const daily: HabitSchedule = { startDate: '2026-01-01', frequency: { kind: 'daily' } };

describe('streak rules', () => {
  it('counts consecutive completed days', () => {
    const completed = new Set(eachDay('2026-01-01', '2026-01-05'));
    expect(calculateHabitStreak(daily, { today: '2026-01-05', completedDates: completed })).toEqual({
      current: 5,
      longest: 5,
      unit: 'days',
    });
  });

  it('does not break the streak because today is not done yet', () => {
    const completed = new Set(eachDay('2026-01-01', '2026-01-04'));
    expect(calculateHabitStreak(daily, { today: '2026-01-05', completedDates: completed }).current).toBe(4);
  });

  it('resets after a missed day but remembers the longest run', () => {
    const completed = new Set([...eachDay('2026-01-01', '2026-01-06'), '2026-01-08', '2026-01-09']);
    const result = calculateHabitStreak(daily, { today: '2026-01-09', completedDates: completed });
    expect(result.current).toBe(2);
    expect(result.longest).toBe(6);
  });

  it('ignores unscheduled days for weekday habits', () => {
    // Mon/Wed/Fri: 5, 7, 9, 12 January 2026.
    const schedule: HabitSchedule = { startDate: '2026-01-05', frequency: { kind: 'weekdays', days: [1, 3, 5] } };
    const completed = new Set(['2026-01-05', '2026-01-07', '2026-01-09', '2026-01-12']);
    expect(calculateHabitStreak(schedule, { today: '2026-01-13', completedDates: completed }).current).toBe(4);
  });

  it('counts weekly-count habits in weeks', () => {
    const schedule: HabitSchedule = { startDate: '2026-01-05', frequency: { kind: 'weekly', timesPerWeek: 2 } };
    const completed = new Set(['2026-01-05', '2026-01-09', '2026-01-13', '2026-01-14', '2026-01-19']);
    const result = calculateHabitStreak(schedule, { today: '2026-01-20', completedDates: completed });
    // Two full weeks met; the current week is in progress and does not break it.
    expect(result).toEqual({ current: 2, longest: 2, unit: 'weeks' });
  });

  it('breaks a weekly streak after a week below target', () => {
    const schedule: HabitSchedule = { startDate: '2026-01-05', frequency: { kind: 'weekly', timesPerWeek: 2 } };
    const completed = new Set(['2026-01-05', '2026-01-06', '2026-01-13']);
    const result = calculateHabitStreak(schedule, { today: '2026-01-21', completedDates: completed });
    expect(result.current).toBe(0);
    expect(result.longest).toBe(1);
  });

  describe('perfect days', () => {
    const reading: HabitSchedule = { startDate: '2026-01-01', frequency: { kind: 'daily' } };
    const gym: HabitSchedule = { startDate: '2026-01-01', frequency: { kind: 'weekdays', days: [1] } };

    it('needs every due habit done', () => {
      const habits = [
        { schedule: reading, completedDates: new Set(['2026-01-05']) },
        { schedule: gym, completedDates: new Set<string>() },
      ];
      expect(isPerfectDay(habits, '2026-01-05', '2026-01-06')).toBe(false);
      expect(isPerfectDay(habits, '2026-01-06', '2026-01-06')).toBe(false);
    });

    it('builds an overall streak that skips days with nothing due', () => {
      const start = '2026-01-05';
      const days = eachDay(start, addDays(start, 6));
      const habits = [{ schedule: gym, completedDates: new Set(['2026-01-05', '2026-01-12']) }];
      expect(days).toHaveLength(7);
      expect(calculateOverallStreak(habits, '2026-01-13').current).toBe(2);
    });
  });
});
