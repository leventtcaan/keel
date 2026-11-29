/**
 * The user's usual training time (ADR-120 #3, K-1321), learned on the phone from the sessions it reads: the median start of the finished
 * sessions over the last `training_rhythm_window_days`, once there are `training_rhythm_min_sessions` of them, whatever the weekday. And
 * whether a session is already on today (ADR-120 #2): that day's training reminder is not planned. The weigh-in time the same way, from
 * the scale (ADR-120 #5). Pure, like mealRhythm.ts; nothing here
 * leaves the phone.
 */
import type { components } from '@/api/schema';
import { localDay } from '@/today/today';

import { median } from './mealRhythm';
import { notificationParams as P } from './params';

/** What a session needs to be learned from: when it started, and whether it was finished. */
export type ReadWorkout = Pick<components['schemas']['Workout'], 'startedAt' | 'endedAt'>;

/** The phone's day these facts are about; `trainedToday` is only trusted on that day. `minute`: none until enough sessions say so. */
/** The median, rounded to `rhythm_round_minutes` (a day's last minutes stay in the day). */
const learned = (minutes: number[]) => Math.min(Math.round(median(minutes) / P.rhythmRoundMinutes) * P.rhythmRoundMinutes, 24 * 60 - P.rhythmRoundMinutes);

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
  return { day: today, trainedToday, minute: minutes.length >= P.trainingRhythmMinSessions ? learned(minutes) : null, sessions: minutes.length };
}

/** What a weigh-in needs to be learned from: when it was measured. */
export type ReadWeighIn = Pick<components['schemas']['WeighIn'], 'measuredAt'>;

/** The usual weigh-in time and whether today has one (ADR-120 #5), as the training rhythm is learned. */
export type WeighInRhythm = { day: string; weighedToday: boolean; minute: number | null; logs: number };

export function learnWeighIns(weighIns: ReadWeighIn[], now: Date): WeighInRhythm {
  const today = localDay(now);
  const first = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (P.weighInRhythmWindowDays - 1)));
  const minutes: number[] = [];
  let weighedToday = false;
  for (const weighIn of weighIns) {
    const at = new Date(weighIn.measuredAt);
    if (Number.isNaN(at.getTime())) continue;
    const day = localDay(at);
    if (day < first || day > today) continue;
    if (day === today) weighedToday = true;
    minutes.push(at.getHours() * 60 + at.getMinutes());
  }
  return { day: today, weighedToday, minute: minutes.length >= P.weighInRhythmMinLogs ? learned(minutes) : null, logs: minutes.length };
}
