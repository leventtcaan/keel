/**
 * The user's usual training time (ADR-120 #3, K-1321), learned on the phone from the sessions it reads: the median start of the finished
 * sessions over the last `training_rhythm_window_days`, once there are `training_rhythm_min_sessions` of them, whatever the weekday. And
 * whether a session is already on today (ADR-120 #2): that day's training reminder is not planned. Pure, like mealRhythm.ts; nothing here
 * leaves the phone.
 */
import type { components } from '@/api/schema';
import { localDay } from '@/today/today';

import { median } from './mealRhythm';
import { notificationParams as P } from './params';

/** What a session needs to be learned from: when it started, and whether it was finished. */
export type ReadWorkout = Pick<components['schemas']['Workout'], 'startedAt' | 'endedAt'>;

/** The phone's day these facts are about; `trainedToday` is only trusted on that day. `minute`: none until enough sessions say so. */
export type TrainingRhythm = { day: string; trainedToday: boolean; minute: number | null; sessions: number };

export function learnTraining(workouts: ReadWorkout[], now: Date): TrainingRhythm {
  const today = localDay(now);
  const first = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (P.trainingRhythmWindowDays - 1)));
  const minutes: number[] = [];
  let trainedToday = false;
  for (const workout of workouts) {
    const at = new Date(workout.startedAt);
    if (Number.isNaN(at.getTime())) continue;
    const day = localDay(at);
    if (day < first || day > today) continue;
    // Any session today counts as trained: one begun and not yet finished is on its way.
    if (day === today) trainedToday = true;
    if (workout.endedAt !== undefined) minutes.push(at.getHours() * 60 + at.getMinutes());
  }
  return { day: today, trainedToday, minute: minutes.length >= P.trainingRhythmMinSessions ? median(minutes) : null, sessions: minutes.length };
}
