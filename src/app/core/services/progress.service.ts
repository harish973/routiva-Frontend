import { Injectable, computed, inject, signal } from '@angular/core';
import { CompletionRepository } from '../../data-access/repositories/completion.repository';
import { HabitRepository } from '../../data-access/repositories/habit.repository';
import { Completion } from '../../models/completion/completion.model';
import { Habit } from '../../models/habit/habit.model';
import { buildInsights, summariseDay, summariseRange } from '../domain/analytics.rules';
import { isActionableOn } from '../domain/schedule.rules';
import { calculateHabitStreak, calculateOverallStreak } from '../domain/streak.rules';
import { DateKey, addDays, startOfWeek, todayKey } from '../utils/date-key';

export interface TodayHabit {
  readonly habit: Habit;
  readonly completion: Completion | undefined;
  readonly done: boolean;
  readonly progress: number;
  readonly streak: number;
  readonly streakUnit: 'days' | 'weeks';
}

/**
 * Read-side facade that combines habits, completions and the domain rules into
 * what screens display. Everything is a computed signal, so the dashboard,
 * calendar and insights update the moment a completion changes.
 */
@Injectable({ providedIn: 'root' })
export class ProgressService {
  private readonly habitRepository = inject(HabitRepository);
  private readonly completionRepository = inject(CompletionRepository);

  /** Bumped at midnight and on app resume so "today" moves forward. */
  private readonly todaySignal = signal<DateKey>(todayKey());
  readonly today = this.todaySignal.asReadonly();

  readonly sources = computed(() => {
    const completed = this.completionRepository.completedDatesByHabit();
    return this.habitRepository.activeHabits().map((habit) => ({
      habit,
      habitId: habit.id,
      habitName: habit.name,
      category: habit.category,
      schedule: habit.schedule,
      completedDates: completed.get(habit.id) ?? new Set<DateKey>(),
    }));
  });

  readonly todayHabits = computed<TodayHabit[]>(() => this.habitsFor(this.todaySignal()));

  readonly todaySummary = computed(() => summariseDay(this.sources(), this.todaySignal(), this.todaySignal()));

  readonly overallStreak = computed(() => calculateOverallStreak(this.sources(), this.todaySignal()));

  /** Monday-to-Sunday summaries for the current week. */
  readonly currentWeek = computed(() => {
    const start = startOfWeek(this.todaySignal());
    return summariseRange(this.sources(), start, addDays(start, 6), this.todaySignal());
  });

  readonly insights = computed(() => buildInsights(this.sources(), this.todaySignal()));

  refreshToday(): void {
    const now = todayKey();
    if (now !== this.todaySignal()) {
      this.todaySignal.set(now);
    }
  }

  habitsFor(date: DateKey): TodayHabit[] {
    const today = this.todaySignal();
    const byHabit = this.completionRepository.byHabit();
    return this.sources()
      .filter((source) => isActionableOn(source.schedule, date, { today, completedDates: source.completedDates }))
      .map((source) => {
        const completion = byHabit.get(source.habitId)?.get(date);
        const streak = calculateHabitStreak(source.schedule, { today, completedDates: source.completedDates });
        return {
          habit: source.habit,
          completion,
          done: completion?.completed ?? false,
          progress: Math.min(1, (completion?.quantity ?? 0) / source.habit.target.quantity),
          streak: streak.current,
          streakUnit: streak.unit,
        };
      });
  }

  daySummary(date: DateKey) {
    return summariseDay(this.sources(), date, this.todaySignal());
  }

  monthSummaries(from: DateKey, to: DateKey) {
    return summariseRange(this.sources(), from, to, this.todaySignal());
  }
}
