import { HabitSchedule } from '../../models/schedule/schedule.model';
import { eachDay } from '../utils/date-key';
import { ACHIEVEMENTS, findNewUnlocks } from './achievement.rules';
import { XP_RULES, buildXpLedger, levelForXp, totalXp, xpThresholdForLevel } from './xp.rules';

const daily: HabitSchedule = { startDate: '2026-01-01', frequency: { kind: 'daily' } };

function habit(id: string, dates: string[], schedule = daily) {
  return { habitId: id, habitName: id, schedule, completedDates: new Set(dates) };
}

describe('xp rules', () => {
  it('awards completion XP plus a perfect-day bonus', () => {
    const ledger = buildXpLedger([habit('read', ['2026-01-01'])], [], ACHIEVEMENTS, '2026-01-01');
    expect(totalXp(ledger)).toBe(XP_RULES.completion + XP_RULES.perfectDay);
  });

  it('withholds the perfect-day bonus when another habit was missed', () => {
    const ledger = buildXpLedger(
      [habit('read', ['2026-01-02']), habit('run', [])],
      [],
      ACHIEVEMENTS,
      '2026-01-03',
    );
    expect(ledger.some((entry) => entry.source === 'perfect-day')).toBe(false);
  });

  it('awards a 7-day streak milestone exactly once', () => {
    const dates = eachDay('2026-01-01', '2026-01-10');
    const ledger = buildXpLedger([habit('read', dates)], [], ACHIEVEMENTS, '2026-01-10');
    const milestones = ledger.filter((entry) => entry.source === 'streak-milestone');
    expect(milestones).toHaveLength(1);
    expect(milestones[0].date).toBe('2026-01-07');
  });

  it('removes XP when a completion is undone, because XP is derived', () => {
    const before = totalXp(buildXpLedger([habit('read', ['2026-01-01', '2026-01-02'])], [], ACHIEVEMENTS, '2026-01-02'));
    const after = totalXp(buildXpLedger([habit('read', ['2026-01-01'])], [], ACHIEVEMENTS, '2026-01-02'));
    expect(before - after).toBe(XP_RULES.completion + XP_RULES.perfectDay);
  });

  it('ignores completions in the future or before the habit started', () => {
    const ledger = buildXpLedger([habit('read', ['2025-12-31', '2026-02-01'])], [], ACHIEVEMENTS, '2026-01-15');
    expect(totalXp(ledger)).toBe(0);
  });

  it('counts each achievement reward once even if listed twice', () => {
    const unlocked = [
      { achievementId: 'first-step', unlockedAt: '2026-01-01T10:00:00.000Z' },
      { achievementId: 'first-step', unlockedAt: '2026-01-02T10:00:00.000Z' },
    ];
    const ledger = buildXpLedger([], unlocked, ACHIEVEMENTS, '2026-01-02');
    expect(ledger.filter((entry) => entry.source === 'achievement')).toHaveLength(1);
  });

  describe('levels', () => {
    it('uses thresholds of 0, 100, 300, 600', () => {
      expect([1, 2, 3, 4].map(xpThresholdForLevel)).toEqual([0, 100, 300, 600]);
    });

    it('reports progress within the current level', () => {
      expect(levelForXp(0)).toMatchObject({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
      expect(levelForXp(99).level).toBe(1);
      expect(levelForXp(100).level).toBe(2);
      expect(levelForXp(450)).toMatchObject({ level: 3, xpIntoLevel: 150, xpForNextLevel: 300, progress: 0.5 });
    });

    it('treats negative XP as zero', () => {
      expect(levelForXp(-50).totalXp).toBe(0);
    });
  });

  describe('achievement unlocking', () => {
    const facts = { totalCompletions: 1, longestHabitStreak: 7, perfectDays: 0, habitsCreated: 1, level: 1 };

    it('unlocks achievements whose rule is met', () => {
      const ids = findNewUnlocks(facts, []).map((definition) => definition.id);
      expect(ids).toEqual(['first-step', 'week-warrior']);
    });

    it('never unlocks the same achievement twice', () => {
      const ids = findNewUnlocks(facts, [{ achievementId: 'first-step', unlockedAt: '2026-01-01T00:00:00Z' }]).map(
        (definition) => definition.id,
      );
      expect(ids).toEqual(['week-warrior']);
    });
  });
});
