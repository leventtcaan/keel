/**
 * A week added up for Progress (K-1589): the finished workouts and their work sets, and the average calories of the days with food.
 * Plain sums of what the server listed, for the eye: no decision reads them (U1), and a day with no food is left out, never a zero.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { mid } from '@/food/single';
import { type Loaded, load } from '@/today/today';

import { progressParams } from './params';
import { weekOf } from './strength';

type Schemas = components['schemas'];

export type WeekRead = {
  workouts: Loaded<Schemas['Workout'][]>;
  days: Loaded<Schemas['DaySummary'][]>;
  targets: Loaded<Schemas['DailyTargets']>;
};
export type CalorieWeek = { weekOf: string; kcal: number | null };

const DAY_MS = 24 * 60 * 60 * 1000;
const plusDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The Mondays of the calorie bars, oldest first, `monday` the last. */
const mondays = (monday: string, weeks: number) => Array.from({ length: weeks }, (_, i) => plusDays(monday, -7 * (weeks - 1 - i)));

export async function loadWeeks(api: ApiClient, day: string): Promise<WeekRead> {
  const monday = weekOf(day);
  const [workouts, days, targets] = await Promise.all([
    load(() => api.GET('/v1/workouts', { params: { query: { from: monday, to: day } } })),
    load(() => api.GET('/v1/days', { params: { query: { from: mondays(monday, progressParams.calorieWeeksShown)[0], to: day } } })),
    load(() => api.GET('/v1/targets/daily')),
  ]);
  return { workouts, days, targets };
}

/** The finished workouts and the work sets done in them; one still open, a warm-up and a skipped set are not counted. */
export function weekTraining(workouts: Schemas['Workout'][]): { workouts: number; sets: number } {
  const finished = workouts.filter((workout) => workout.endedAt !== undefined);
  return { workouts: finished.length, sets: finished.flatMap((workout) => workout.sets).filter((set) => set.setType === 'WORKING' && set.reps > 0).length };
}

/** Each week's average over its days with food (the middle of each day's range, ADR-090 #5); null for a week with none. */
export function calorieWeeks(days: Schemas['DaySummary'][], monday: string, weeks: number): CalorieWeek[] {
  return mondays(monday, weeks).map((week) => {
    const eaten = days.filter((day) => weekOf(day.day) === week).map((day) => mid(day.eaten.kcal));
    return { weekOf: week, kcal: eaten.length === 0 ? null : Math.round(eaten.reduce((sum, kcal) => sum + kcal, 0) / eaten.length) };
  });
}
