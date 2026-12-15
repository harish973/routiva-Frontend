import { Injectable, computed, inject, signal } from '@angular/core';
import { HabitRepository } from '../../data-access/repositories/habit.repository';
import { LocalDatabaseService } from '../../data-access/local-storage/local-database.service';
import {
  AchievementDefinition,
  ChallengeDefinition,
  ChallengeEnrollment,
  UnlockedAchievement,
} from '../../models/achievement/achievement.model';
import { ACHIEVEMENTS, CHALLENGES, achievementProgress, findNewUnlocks } from '../domain/achievement.rules';
import { isPerfectDay } from '../domain/streak.rules';
import { buildXpLedger, levelForXp, totalXp, xpEarnedOn } from '../domain/xp.rules';
import { DateKey, addDays, eachDay } from '../utils/date-key';
import { ProgressService } from './progress.service';

const UNLOCKED_KEY = 'gamification.unlocked';
const CHALLENGES_KEY = 'gamification.challenges';

export interface ChallengeProgress {
  readonly definition: ChallengeDefinition;
  readonly enrollment: ChallengeEnrollment | undefined;
  readonly perfectDays: number;
  readonly daysLeft: number;
  readonly status: 'available' | 'active' | 'completed' | 'expired';
}

/** XP, levels, achievements and challenges, all derived from real completions. */
@Injectable({ providedIn: 'root' })
export class GamificationService {
  private readonly db = inject(LocalDatabaseService);
  private readonly progress = inject(ProgressService);
  private readonly habits = inject(HabitRepository);

  private readonly unlocked = signal<readonly UnlockedAchievement[]>([]);
  private readonly enrollments = signal<readonly ChallengeEnrollment[]>([]);
  /** Achievements unlocked during this session that the UI has not celebrated yet. */
  private readonly celebrationQueue = signal<readonly AchievementDefinition[]>([]);
  private loaded = false;

  readonly ledger = computed(() =>
    buildXpLedger(this.progress.sources(), this.unlocked(), ACHIEVEMENTS, this.progress.today()),
  );
  readonly totalXp = computed(() => totalXp(this.ledger()) + this.challengeXp());
  readonly level = computed(() => levelForXp(this.totalXp()));
  readonly xpToday = computed(() => xpEarnedOn(this.ledger(), this.progress.today()));

  readonly perfectDayCount = computed(() => {
    const sources = this.progress.sources();
    const today = this.progress.today();
    const dates = new Set<DateKey>();
    for (const source of sources) {
      source.completedDates.forEach((date) => dates.add(date));
    }
    return [...dates].filter((date) => date <= today && isPerfectDay(sources, date, today)).length;
  });

  readonly facts = computed(() => {
    const insights = this.progress.insights();
    const sources = this.progress.sources();
    return {
      totalCompletions: sources.reduce((sum, source) => sum + source.completedDates.size, 0),
      longestHabitStreak: insights.habits.reduce(
        (max, stats, index) => (sources[index]?.schedule.frequency.kind === 'weekly' ? max : Math.max(max, stats.longestStreak)),
        0,
      ),
      perfectDays: this.perfectDayCount(),
      habitsCreated: this.habits.createdCount(),
      level: levelForXp(totalXp(this.ledger())).level,
    };
  });

  readonly achievements = computed(() => achievementProgress(this.facts(), this.unlocked()));
  readonly pendingCelebration = computed(() => this.celebrationQueue()[0] ?? null);

  readonly challenges = computed<ChallengeProgress[]>(() =>
    CHALLENGES.map((definition) => this.challengeProgress(definition)),
  );

  async load(): Promise<void> {
    this.unlocked.set((await this.db.getValue<UnlockedAchievement[]>(UNLOCKED_KEY)) ?? []);
    this.enrollments.set((await this.db.getValue<ChallengeEnrollment[]>(CHALLENGES_KEY)) ?? []);
    this.loaded = true;
  }

  reset(): void {
    this.unlocked.set([]);
    this.enrollments.set([]);
    this.celebrationQueue.set([]);
    this.loaded = false;
  }

  /**
   * Unlocks any achievements whose rules are now met. Safe to call as often
   * as needed: an achievement id is stored once and never awarded again.
   */
  async evaluate(): Promise<void> {
    // Never evaluate before stored unlocks are loaded, or old unlocks would be re-awarded.
    if (!this.loaded || !this.db.isOpen) {
      return;
    }
    const newlyUnlocked = findNewUnlocks(this.facts(), this.unlocked());
    if (newlyUnlocked.length > 0) {
      const now = new Date().toISOString();
      const next = [...this.unlocked(), ...newlyUnlocked.map((definition) => ({ achievementId: definition.id, unlockedAt: now }))];
      this.unlocked.set(next);
      await this.db.setValue(UNLOCKED_KEY, next);
      this.celebrationQueue.update((queue) => [...queue, ...newlyUnlocked]);
    }
    await this.completeFinishedChallenges();
  }

  dismissCelebration(): void {
    this.celebrationQueue.update((queue) => queue.slice(1));
  }

  async joinChallenge(challengeId: string): Promise<void> {
    const existing = this.challenges().find((challenge) => challenge.definition.id === challengeId);
    // Completed challenges stay completed (their reward is paid once); expired ones can be retried.
    if (existing === undefined || existing.status === 'active' || existing.status === 'completed') {
      return;
    }
    const next = [
      ...this.enrollments().filter((enrollment) => enrollment.challengeId !== challengeId),
      { challengeId, startDate: this.progress.today() },
    ];
    this.enrollments.set(next);
    await this.db.setValue(CHALLENGES_KEY, next);
  }

  async leaveChallenge(challengeId: string): Promise<void> {
    const next = this.enrollments().filter(
      (enrollment) => enrollment.challengeId !== challengeId || enrollment.completedAt !== undefined,
    );
    this.enrollments.set(next);
    await this.db.setValue(CHALLENGES_KEY, next);
  }

  private challengeXp(): number {
    const rewards = new Map(CHALLENGES.map((challenge) => [challenge.id, challenge.xpReward]));
    // One reward per challenge id, however many times it was completed.
    const completedIds = new Set(
      this.enrollments().filter((enrollment) => enrollment.completedAt !== undefined).map((enrollment) => enrollment.challengeId),
    );
    return [...completedIds].reduce((sum, id) => sum + (rewards.get(id) ?? 0), 0);
  }

  private challengeProgress(definition: ChallengeDefinition): ChallengeProgress {
    const enrollment = this.enrollments().find((item) => item.challengeId === definition.id);
    const today = this.progress.today();
    if (enrollment === undefined) {
      return { definition, enrollment, perfectDays: 0, daysLeft: definition.durationDays, status: 'available' };
    }
    const end = addDays(enrollment.startDate, definition.durationDays - 1);
    const sources = this.progress.sources();
    const lastCounted = end < today ? end : today;
    const perfectDays =
      lastCounted < enrollment.startDate
        ? 0
        : eachDay(enrollment.startDate, lastCounted).filter((date) => isPerfectDay(sources, date, today)).length;
    const daysLeft = Math.max(0, eachDay(today, end).length);
    const status =
      enrollment.completedAt !== undefined || perfectDays >= definition.targetPerfectDays
        ? 'completed'
        : today > end
          ? 'expired'
          : 'active';
    return { definition, enrollment, perfectDays, daysLeft, status };
  }

  private async completeFinishedChallenges(): Promise<void> {
    const now = new Date().toISOString();
    let changed = false;
    const next = this.enrollments().map((enrollment) => {
      const progress = this.challenges().find((challenge) => challenge.definition.id === enrollment.challengeId);
      if (enrollment.completedAt === undefined && progress?.status === 'completed') {
        changed = true;
        return { ...enrollment, completedAt: now };
      }
      return enrollment;
    });
    if (changed) {
      this.enrollments.set(next);
      await this.db.setValue(CHALLENGES_KEY, next);
    }
  }
}
