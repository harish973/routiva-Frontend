import {
  AchievementDefinition,
  AchievementProgress,
  AchievementRule,
  ChallengeDefinition,
  UnlockedAchievement,
} from '../../models/achievement/achievement.model';

/** Facts about the user that achievement rules are checked against. */
export interface AchievementFacts {
  readonly totalCompletions: number;
  readonly longestHabitStreak: number;
  readonly perfectDays: number;
  readonly habitsCreated: number;
  readonly level: number;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  { id: 'first-step', title: 'First Step', description: 'Complete your first habit.', icon: 'footsteps-outline', tier: 'bronze', rule: { kind: 'total-completions', count: 1 }, xpReward: 20 },
  { id: 'habit-builder', title: 'Habit Builder', description: 'Create three habits.', icon: 'construct-outline', tier: 'bronze', rule: { kind: 'habits-created', count: 3 }, xpReward: 30 },
  { id: 'week-warrior', title: 'Week Warrior', description: 'Keep any habit going for 7 days in a row.', icon: 'flame-outline', tier: 'silver', rule: { kind: 'habit-streak', days: 7 }, xpReward: 75 },
  { id: 'perfect-week', title: 'Perfect Week', description: 'Have 7 perfect days.', icon: 'sparkles-outline', tier: 'silver', rule: { kind: 'perfect-days', count: 7 }, xpReward: 100 },
  { id: 'century', title: 'Century', description: 'Complete habits 100 times.', icon: 'ribbon-outline', tier: 'gold', rule: { kind: 'total-completions', count: 100 }, xpReward: 200 },
  { id: 'month-master', title: 'Month Master', description: 'Keep any habit going for 30 days in a row.', icon: 'trophy-outline', tier: 'gold', rule: { kind: 'habit-streak', days: 30 }, xpReward: 250 },
  { id: 'level-10', title: 'Rising Star', description: 'Reach level 10.', icon: 'star-outline', tier: 'gold', rule: { kind: 'level', level: 10 }, xpReward: 300 },
  { id: 'unstoppable', title: 'Unstoppable', description: 'Keep any habit going for 100 days in a row.', icon: 'diamond-outline', tier: 'platinum', rule: { kind: 'habit-streak', days: 100 }, xpReward: 1000 },
];

export const CHALLENGES: readonly ChallengeDefinition[] = [
  { id: 'seven-day-reset', title: '7-Day Reset', description: 'Have 5 perfect days within one week.', icon: 'refresh-outline', durationDays: 7, targetPerfectDays: 5, xpReward: 150 },
  { id: 'fortnight-focus', title: 'Fortnight Focus', description: 'Have 10 perfect days within two weeks.', icon: 'locate-outline', durationDays: 14, targetPerfectDays: 10, xpReward: 300 },
  { id: 'thirty-day-flow', title: '30-Day Flow', description: 'Have 24 perfect days within 30 days.', icon: 'water-outline', durationDays: 30, targetPerfectDays: 24, xpReward: 750 },
];

export function ruleTarget(rule: AchievementRule): number {
  switch (rule.kind) {
    case 'total-completions':
    case 'perfect-days':
    case 'habits-created':
      return rule.count;
    case 'habit-streak':
      return rule.days;
    case 'level':
      return rule.level;
  }
}

export function ruleCurrent(rule: AchievementRule, facts: AchievementFacts): number {
  switch (rule.kind) {
    case 'total-completions':
      return facts.totalCompletions;
    case 'perfect-days':
      return facts.perfectDays;
    case 'habits-created':
      return facts.habitsCreated;
    case 'habit-streak':
      return facts.longestHabitStreak;
    case 'level':
      return facts.level;
  }
}

/** Achievements whose rule is now met but which have not been unlocked before. */
export function findNewUnlocks(
  facts: AchievementFacts,
  alreadyUnlocked: readonly UnlockedAchievement[],
  definitions: readonly AchievementDefinition[] = ACHIEVEMENTS,
): AchievementDefinition[] {
  const unlockedIds = new Set(alreadyUnlocked.map((unlock) => unlock.achievementId));
  return definitions.filter(
    (definition) => !unlockedIds.has(definition.id) && ruleCurrent(definition.rule, facts) >= ruleTarget(definition.rule),
  );
}

export function achievementProgress(
  facts: AchievementFacts,
  unlocked: readonly UnlockedAchievement[],
  definitions: readonly AchievementDefinition[] = ACHIEVEMENTS,
): AchievementProgress[] {
  const unlockedById = new Map(unlocked.map((unlock) => [unlock.achievementId, unlock.unlockedAt]));
  return definitions.map((definition) => {
    const target = ruleTarget(definition.rule);
    const unlockedAt = unlockedById.get(definition.id);
    const current = unlockedAt !== undefined ? target : Math.min(target, ruleCurrent(definition.rule, facts));
    return { definition, current, target, unlockedAt };
  });
}
