import { DateKey } from '../../core/utils/date-key';

/** What a user has to do to unlock an achievement. */
export type AchievementRule =
  | { readonly kind: 'total-completions'; readonly count: number }
  | { readonly kind: 'habit-streak'; readonly days: number }
  | { readonly kind: 'perfect-days'; readonly count: number }
  | { readonly kind: 'habits-created'; readonly count: number }
  | { readonly kind: 'level'; readonly level: number };

export interface AchievementDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  readonly rule: AchievementRule;
  readonly xpReward: number;
}

/** Stored once, the first time an achievement's rule is met. Never awarded twice. */
export interface UnlockedAchievement {
  readonly achievementId: string;
  readonly unlockedAt: string;
}

export interface AchievementProgress {
  readonly definition: AchievementDefinition;
  readonly current: number;
  readonly target: number;
  readonly unlockedAt?: string;
}

/** One line of the XP ledger: every source of XP is listed and explainable. */
export interface XpEntry {
  /** Deterministic id; the same event always produces the same id. */
  readonly id: string;
  readonly source: 'completion' | 'perfect-day' | 'streak-milestone' | 'achievement';
  readonly amount: number;
  readonly date: DateKey;
  readonly label: string;
}

export interface LevelInfo {
  readonly level: number;
  readonly totalXp: number;
  readonly xpIntoLevel: number;
  readonly xpForNextLevel: number;
  /** 0–1 progress through the current level. */
  readonly progress: number;
}

export interface ChallengeDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly durationDays: number;
  /** Number of perfect days needed within the window. */
  readonly targetPerfectDays: number;
  readonly xpReward: number;
}

export interface ChallengeEnrollment {
  readonly challengeId: string;
  readonly startDate: DateKey;
  readonly completedAt?: string;
}
