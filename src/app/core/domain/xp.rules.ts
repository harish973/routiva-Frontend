import { AchievementDefinition, LevelInfo, UnlockedAchievement, XpEntry } from '../../models/achievement/achievement.model';
import { HabitSchedule } from '../../models/schedule/schedule.model';
import { DateKey, addDays } from '../utils/date-key';
import { DayPerformanceSource, collectRuns, isPerfectDay } from './streak.rules';

/**
 * Routiva XP rules. These are deliberately simple, public and deterministic:
 *
 * | Event                                    | XP  |
 * |------------------------------------------|-----|
 * | Complete a habit for a day               | 10  |
 * | Perfect day (every due habit done)       | 25  |
 * | Streak reaches 7 / 30 / 100 occurrences  | 50 / 150 / 500 |
 * | Unlock an achievement                    | the achievement's own reward |
 *
 * XP is *derived* from stored completions every time rather than incremented
 * as events happen. Each ledger entry has an id built from what earned it
 * (for example `completion:<habitId>:<date>`), so the same event can never be
 * counted twice, and undoing a completion removes the XP it earned.
 *
 * Achievements are the exception: once unlocked they stay unlocked, and their
 * reward stays, even if the completions behind them are later undone.
 */
export const XP_RULES = {
  completion: 10,
  perfectDay: 25,
  streakMilestones: [
    { length: 7, xp: 50 },
    { length: 30, xp: 150 },
    { length: 100, xp: 500 },
  ],
} as const;

export interface XpHabitSource extends DayPerformanceSource {
  readonly habitId: string;
  readonly habitName: string;
  readonly schedule: HabitSchedule;
}

export function buildXpLedger(
  habits: readonly XpHabitSource[],
  unlocked: readonly UnlockedAchievement[],
  definitions: readonly AchievementDefinition[],
  today: DateKey,
): XpEntry[] {
  const entries = new Map<string, XpEntry>();
  const add = (entry: XpEntry): void => {
    if (!entries.has(entry.id)) {
      entries.set(entry.id, entry);
    }
  };

  const allDates = new Set<DateKey>();
  for (const habit of habits) {
    for (const date of habit.completedDates) {
      if (date > today || date < habit.schedule.startDate) {
        continue;
      }
      allDates.add(date);
      add({
        id: `completion:${habit.habitId}:${date}`,
        source: 'completion',
        amount: XP_RULES.completion,
        date,
        label: `Completed ${habit.habitName}`,
      });
    }

    const runs = collectRuns(habit.schedule, { today, completedDates: habit.completedDates });
    for (const run of runs) {
      for (const milestone of XP_RULES.streakMilestones) {
        const reachedOn = run.occurrenceDates[milestone.length - 1];
        if (reachedOn !== undefined) {
          add({
            id: `streak:${habit.habitId}:${milestone.length}:${run.startDate}`,
            source: 'streak-milestone',
            amount: milestone.xp,
            date: reachedOn,
            label: `${milestone.length}-${habit.schedule.frequency.kind === 'weekly' ? 'week' : 'day'} streak on ${habit.habitName}`,
          });
        }
      }
    }
  }

  for (const date of allDates) {
    if (isPerfectDay(habits, date, today)) {
      add({ id: `perfect-day:${date}`, source: 'perfect-day', amount: XP_RULES.perfectDay, date, label: 'Perfect day' });
    }
  }

  const definitionsById = new Map(definitions.map((definition) => [definition.id, definition]));
  for (const unlock of unlocked) {
    const definition = definitionsById.get(unlock.achievementId);
    if (definition !== undefined && definition.xpReward > 0) {
      add({
        id: `achievement:${definition.id}`,
        source: 'achievement',
        amount: definition.xpReward,
        date: unlock.unlockedAt.slice(0, 10),
        label: `Unlocked ${definition.title}`,
      });
    }
  }

  return [...entries.values()].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : b.date.localeCompare(a.date)));
}

export function totalXp(ledger: readonly XpEntry[]): number {
  return ledger.reduce((sum, entry) => sum + entry.amount, 0);
}

/**
 * Total XP needed to reach a level: 0, 100, 300, 600, 1000, …
 * Each level needs 100 XP more than the previous one.
 */
export function xpThresholdForLevel(level: number): number {
  return 50 * level * (level - 1);
}

export function levelForXp(xp: number): LevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  while (xpThresholdForLevel(level + 1) <= safeXp) {
    level += 1;
  }
  const floor = xpThresholdForLevel(level);
  const ceiling = xpThresholdForLevel(level + 1);
  const xpIntoLevel = safeXp - floor;
  const xpForNextLevel = ceiling - floor;
  return { level, totalXp: safeXp, xpIntoLevel, xpForNextLevel, progress: xpIntoLevel / xpForNextLevel };
}

/** XP earned on a single day, for the dashboard's "+N XP today" figure. */
export function xpEarnedOn(ledger: readonly XpEntry[], date: DateKey): number {
  return ledger.filter((entry) => entry.date === date).reduce((sum, entry) => sum + entry.amount, 0);
}

/** XP earned in the 7 days ending on `today`. */
export function xpEarnedThisWeek(ledger: readonly XpEntry[], today: DateKey): number {
  const from = addDays(today, -6);
  return ledger.filter((entry) => entry.date >= from && entry.date <= today).reduce((sum, entry) => sum + entry.amount, 0);
}
