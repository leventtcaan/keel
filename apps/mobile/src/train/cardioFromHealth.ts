/**
 * The cardio's time from Apple Health (K-1443, ADR-245): a watch or another app may have timed the
 * same cardio. Of the cardio workouts in Health that overlap the app's clock (its start, less a small margin, to now), the one that
 * overlaps most is offered: its whole minutes and its kind. Read on the phone only; nothing about it leaves the phone unless the
 * person logs it (then as the cardio's minutes and kind, source APPLE_HEALTH).
 */
import type { HealthWorkout } from '@/health/health';
import { healthParams } from '@/health/params';

import { CARDIO_KINDS, type CardioKind } from './cardioKinds';
import { workoutParams } from './params';

export type HealthCardio = { minutes: number; kind: CardioKind };

/** The window a watch's workout of this cardio falls in: from a little before Start to now. */
export function healthWindow(startedAt: number, now: number): { from: Date; to: Date } {
  return { from: new Date(startedAt - healthParams.workoutMarginMinutes * 60_000), to: new Date(now) };
}

/** The workout to offer, or null: none overlapping, or one that says no more than the app's own clock (same whole minutes). */
export function healthSuggestion(workouts: readonly HealthWorkout[], startedAt: number, now: number, ownMinutes: number): HealthCardio | null {
  // Searched from a little before Start (a watch started early), matched only on the clock's own time (Codex review: a walk ended
  // before Start is not this cardio).
  const overlap = (w: HealthWorkout) => Math.min(w.end.getTime(), now) - Math.max(w.start.getTime(), startedAt);
  const best = [...workouts].filter((w) => overlap(w) > 0).sort((a, b) => overlap(b) - overlap(a))[0];
  if (best === undefined) return null;
  // Health's own length, pauses left out (HKWorkout.duration), not its end less its start.
  const minutes = Math.min(workoutParams.cardioMinutesMax, Math.max(1, Math.round(best.seconds / 60)));
  if (minutes === ownMinutes) return null;
  const named = healthParams.workoutCardioKinds[String(best.activityType)];
  const kind = CARDIO_KINDS.find((k) => k === named) ?? 'OTHER';
  return { minutes, kind };
}
