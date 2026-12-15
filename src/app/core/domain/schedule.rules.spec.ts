import { HabitSchedule } from '../../models/schedule/schedule.model';
import {
  describeFrequency,
  dueUnitsOn,
  isActionableOn,
  isScheduledOn,
  nextScheduledDate,
  validateSchedule,
} from './schedule.rules';

const base = { startDate: '2026-01-01' } as const;

describe('schedule rules', () => {
  describe('validateSchedule', () => {
    it('accepts a valid daily schedule', () => {
      expect(validateSchedule({ ...base, frequency: { kind: 'daily' } })).toEqual([]);
    });

    it('rejects an end date before the start date', () => {
      const errors = validateSchedule({ ...base, endDate: '2025-12-31', frequency: { kind: 'daily' } });
      expect(errors).toContain('End date must be on or after the start date.');
    });

    it('rejects impossible dates and times', () => {
      const errors = validateSchedule({ startDate: '2026-02-30', reminderTime: '25:00', frequency: { kind: 'daily' } });
      expect(errors).toHaveLength(2);
    });

    it('requires at least one weekday', () => {
      expect(validateSchedule({ ...base, frequency: { kind: 'weekdays', days: [] } })).toHaveLength(1);
    });

    it('bounds weekly, monthly and interval values', () => {
      expect(validateSchedule({ ...base, frequency: { kind: 'weekly', timesPerWeek: 8 } })).toHaveLength(1);
      expect(validateSchedule({ ...base, frequency: { kind: 'monthly', daysOfMonth: [0] } })).toHaveLength(1);
      expect(validateSchedule({ ...base, frequency: { kind: 'interval', everyNDays: 1 } })).toHaveLength(1);
    });
  });

  describe('isScheduledOn', () => {
    it('never schedules outside the start and end dates', () => {
      const schedule: HabitSchedule = { ...base, endDate: '2026-01-10', frequency: { kind: 'daily' } };
      expect(isScheduledOn(schedule, '2025-12-31')).toBe(false);
      expect(isScheduledOn(schedule, '2026-01-05')).toBe(true);
      expect(isScheduledOn(schedule, '2026-01-11')).toBe(false);
    });

    it('matches selected weekdays', () => {
      // 2026-01-05 is a Monday.
      const schedule: HabitSchedule = { ...base, frequency: { kind: 'weekdays', days: [1, 3, 5] } };
      expect(isScheduledOn(schedule, '2026-01-05')).toBe(true);
      expect(isScheduledOn(schedule, '2026-01-06')).toBe(false);
      expect(isScheduledOn(schedule, '2026-01-07')).toBe(true);
    });

    it('moves month days that do not exist to the last day of the month', () => {
      const schedule: HabitSchedule = { ...base, frequency: { kind: 'monthly', daysOfMonth: [31] } };
      expect(isScheduledOn(schedule, '2026-02-28')).toBe(true);
      expect(isScheduledOn(schedule, '2026-04-30')).toBe(true);
      expect(isScheduledOn(schedule, '2026-05-30')).toBe(false);
      expect(isScheduledOn(schedule, '2026-05-31')).toBe(true);
    });

    it('repeats intervals from the start date, across month boundaries', () => {
      const schedule: HabitSchedule = { ...base, frequency: { kind: 'interval', everyNDays: 3 } };
      expect(isScheduledOn(schedule, '2026-01-01')).toBe(true);
      expect(isScheduledOn(schedule, '2026-01-02')).toBe(false);
      expect(isScheduledOn(schedule, '2026-01-31')).toBe(true);
      expect(isScheduledOn(schedule, '2026-02-03')).toBe(true);
    });

    it('stays correct across a daylight-saving change', () => {
      // Interval counting uses calendar days, so a 23- or 25-hour day does not shift it.
      const schedule: HabitSchedule = { startDate: '2026-03-01', frequency: { kind: 'interval', everyNDays: 7 } };
      expect(isScheduledOn(schedule, '2026-03-08')).toBe(true);
      expect(isScheduledOn(schedule, '2026-03-29')).toBe(true);
      expect(isScheduledOn(schedule, '2026-11-01')).toBe(true);
    });
  });

  describe('weekly-count habits', () => {
    const schedule: HabitSchedule = { ...base, frequency: { kind: 'weekly', timesPerWeek: 3 } };

    it('counts today as due while the week target is unmet', () => {
      const context = { today: '2026-01-07', completedDates: new Set(['2026-01-05']) };
      expect(dueUnitsOn(schedule, '2026-01-07', context)).toBe(1);
      expect(isActionableOn(schedule, '2026-01-07', context)).toBe(true);
    });

    it('drops off the today list once the target is met', () => {
      const context = { today: '2026-01-08', completedDates: new Set(['2026-01-05', '2026-01-06', '2026-01-07']) };
      expect(dueUnitsOn(schedule, '2026-01-08', context)).toBe(0);
      expect(isActionableOn(schedule, '2026-01-08', context)).toBe(false);
    });

    it('records a past shortfall on the last day of the week', () => {
      const context = { today: '2026-01-14', completedDates: new Set(['2026-01-05']) };
      // Week of Mon 5 Jan ends Sun 11 Jan: 1 done, 2 missed.
      expect(dueUnitsOn(schedule, '2026-01-11', context)).toBe(2);
      expect(dueUnitsOn(schedule, '2026-01-05', context)).toBe(1);
      expect(dueUnitsOn(schedule, '2026-01-06', context)).toBe(0);
    });
  });

  it('finds the next scheduled date', () => {
    const schedule: HabitSchedule = { ...base, frequency: { kind: 'weekdays', days: [0] } };
    expect(nextScheduledDate(schedule, '2026-01-05')).toBe('2026-01-11');
  });

  it('describes frequencies in plain language', () => {
    expect(describeFrequency({ ...base, frequency: { kind: 'weekdays', days: [1, 2, 3, 4, 5] } })).toBe('Weekdays');
    expect(describeFrequency({ ...base, frequency: { kind: 'weekdays', days: [5, 1] } })).toBe('Mon, Fri');
    expect(describeFrequency({ ...base, frequency: { kind: 'monthly', daysOfMonth: [1, 22] } })).toBe('Monthly on the 1st, 22nd');
    expect(describeFrequency({ ...base, frequency: { kind: 'weekly', timesPerWeek: 3 } })).toBe('3× a week');
  });
});
