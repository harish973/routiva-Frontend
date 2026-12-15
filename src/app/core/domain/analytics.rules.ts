import { CategoryProgress, DaySummary, HabitStats, InsightsOverview } from '../../models/analytics/analytics.model';
import { HabitCategory } from '../../models/habit/habit.model';
import { HabitSchedule } from '../../models/schedule/schedule.model';
import { DateKey, addDays, eachDay, startOfMonth, startOfWeek } from '../utils/date-key';
import { completedUnitsOn, dueUnitsOn } from './schedule.rules';
import { calculateHabitStreak, calculateOverallStreak } from './streak.rules';

export interface AnalyticsHabitSource {
  readonly habitId: string;
  readonly category: HabitCategory;
  readonly schedule: HabitSchedule;
  readonly completedDates: ReadonlySet<DateKey>;
}

export function summariseDay(habits: readonly AnalyticsHabitSource[], date: DateKey, today: DateKey): DaySummary {
  let due = 0;
  let completed = 0;
  for (const habit of habits) {
    const context = { today, completedDates: habit.completedDates };
    due += dueUnitsOn(habit.schedule, date, context);
    completed += completedUnitsOn(habit.schedule, date, context);
  }
  return { date, due, completed, rate: due === 0 ? null : Math.min(1, completed / due) };
}

export function summariseRange(
  habits: readonly AnalyticsHabitSource[],
  from: DateKey,
  to: DateKey,
  today: DateKey,
): DaySummary[] {
  return eachDay(from, to).map((date) => summariseDay(habits, date, today));
}

/** Completed ÷ due across a range, or null when nothing was due. */
export function rateOf(days: readonly DaySummary[]): number | null {
  const due = days.reduce((sum, day) => sum + day.due, 0);
  const completed = days.reduce((sum, day) => sum + day.completed, 0);
  return due === 0 ? null : Math.min(1, completed / due);
}

export function habitStats(habit: AnalyticsHabitSource, from: DateKey, today: DateKey): HabitStats {
  const context = { today, completedDates: habit.completedDates };
  const streak = calculateHabitStreak(habit.schedule, context);
  let due = 0;
  let completed = 0;
  for (const date of eachDay(from, today)) {
    due += dueUnitsOn(habit.schedule, date, context);
    completed += completedUnitsOn(habit.schedule, date, context);
  }
  const totalCompletions = [...habit.completedDates].filter(
    (date) => date <= today && date >= habit.schedule.startDate,
  ).length;
  return {
    habitId: habit.habitId,
    currentStreak: streak.current,
    longestStreak: streak.longest,
    totalCompletions,
    consistency: due === 0 ? 0 : Math.min(1, completed / due),
  };
}

export function categoryProgress(
  habits: readonly AnalyticsHabitSource[],
  from: DateKey,
  today: DateKey,
): CategoryProgress[] {
  const byCategory = new Map<HabitCategory, { due: number; completed: number }>();
  for (const habit of habits) {
    const context = { today, completedDates: habit.completedDates };
    const totals = byCategory.get(habit.category) ?? { due: 0, completed: 0 };
    for (const date of eachDay(from, today)) {
      totals.due += dueUnitsOn(habit.schedule, date, context);
      totals.completed += completedUnitsOn(habit.schedule, date, context);
    }
    byCategory.set(habit.category, totals);
  }
  return [...byCategory.entries()]
    .filter(([, totals]) => totals.due > 0)
    .map(([category, totals]) => ({
      category,
      due: totals.due,
      completed: totals.completed,
      rate: Math.min(1, totals.completed / totals.due),
    }))
    .sort((a, b) => b.rate - a.rate);
}

/** Everything the Insights screen shows, derived from habits and completions only. */
export function buildInsights(habits: readonly AnalyticsHabitSource[], today: DateKey, trendDays = 30): InsightsOverview {
  const trendFrom = addDays(today, -(trendDays - 1));
  const trend = summariseRange(habits, trendFrom, today, today);
  const week = summariseRange(habits, startOfWeek(today), today, today);
  const month = summariseRange(habits, startOfMonth(today), today, today);
  const overall = calculateOverallStreak(habits, today);

  return {
    todayRate: trend.at(-1)?.rate ?? null,
    weekRate: rateOf(week),
    monthRate: rateOf(month),
    currentStreak: overall.current,
    longestStreak: overall.longest,
    trend,
    categories: categoryProgress(habits, trendFrom, today),
    habits: habits.map((habit) => habitStats(habit, trendFrom, today)),
  };
}
