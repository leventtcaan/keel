/**
 * The cardio's clock (K-1442, ADR-242; the founder in the gym: once on the bike the app had nothing to do, and "30 min done" had to
 * be tapped with the app kept open). Start, and the clock counts from a timestamp kept on the phone with the day it is for and what
 * was chosen (the kind, the goal, the talk test), so a phone in the pocket, the app sent behind or even killed, finds it again. At the
 * goal one notification says it is done; the lock screen's "Log it" (or the screen's Done) logs the minutes gone by. A timer the user
 * started, like the rest's (K-411): under its own id, outside the reminders, only where iOS already allows notifications (never
 * asked here). Starts and stops are taken in turn: a stop while a start still asks iOS leaves nothing set behind it.
 */
import { t } from '@/copy';
import type { KeyValue } from '@/units/preference';

import { CARDIO_EFFORTS, CARDIO_KINDS, type CardioEffort, type CardioKind } from './cardioKinds';
import { workoutParams } from './params';
import type { AlertAccess } from './restAlert';

export const CARDIO_ID = 'cardio';
const KEY = 'train.cardioClock';
/** Whether reading the cardio's time from Apple Health was offered (K-1443): its reason and Continue come once. */
const WORKOUTS_ASKED = 'train.healthWorkoutsAsked';

/** The cardio under way: when it began, and the goal, kind and talk test it began with. */
export type CardioRun = { startedAt: number; minutes: number; kind: CardioKind | undefined; effort: CardioEffort | undefined };

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/**
 * The whole minutes gone by since `startedAt`, as the log keeps them: at least 1 (a cardio stopped at once is still one logged),
 * at most what the server takes (`cardio_minutes_max`).
 */
export function minutesSince(startedAt: number, now: number): number {
  const minutes = Math.floor(Math.max(0, now - startedAt) / 60_000);
  return Math.min(workoutParams.cardioMinutesMax, Math.max(1, minutes));
}

/** The key "Log it" carries on the lock screen: this run's, so a press drawn for another moment is let go. */
export const runKey = (run: { startedAt: number }): string => `cardio-${run.startedAt}`;

export type CardioClock = ReturnType<typeof createCardioClock>;

type Options = {
  kv: KeyValue;
  access: AlertAccess;
  /** By name only (V3). A failure never holds up the cardio. */
  report: (problem: { name: string }) => void;
};

export function createCardioClock({ kv, access, report }: Options) {
  const reportError = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  // Each start and stop waits for the one before it, and a start overtaken by a stop sets nothing (review of K-1442).
  let chain: Promise<void> = Promise.resolve();
  let generation = 0;
  const inTurn = (work: () => Promise<void>): Promise<void> => {
    chain = chain.then(work, work);
    return chain;
  };
  return {
    /** The cardio of `day`, as kept; null for another day, none kept, or what cannot be read. */
    async read(day: string): Promise<CardioRun | null> {
      try {
        const kept = JSON.parse((await kv.getItemAsync(KEY)) ?? 'null') as Record<string, unknown> | null;
        if (kept === null || kept.day !== day || !isTime(kept.startedAt) || !isTime(kept.minutes)) return null;
        const kind = CARDIO_KINDS.find((k) => k === kept.kind);
        const effort = CARDIO_EFFORTS.find((e) => e === kept.effort);
        return { startedAt: kept.startedAt, minutes: kept.minutes, kind, effort };
      } catch {
        return null;
      }
    },
    /** Began: kept, and "done" set for the goal when notifications are allowed. `kindName` is what the notification calls it. */
    start(day: string, run: CardioRun, kindName: string): Promise<void> {
      const mine = ++generation;
      return inTurn(async () => {
        await kv.setItemAsync(KEY, JSON.stringify({ day, ...run })).catch(reportError);
        try {
          if (mine !== generation || !(await access.permission()).granted || mine !== generation) return;
          const at = new Date(run.startedAt + run.minutes * 60_000);
          await access.alertAt(CARDIO_ID, at, t('workout.cardio.alert.title', { minutes: run.minutes, kind: kindName }), t('workout.cardio.alert.body'));
          // A stop came while it was being set: what was set is not this cardio's to keep.
          if (mine !== generation) await access.cancel(CARDIO_ID);
        } catch (error) {
          reportError(error);
        }
      });
    },
    /** The answer to reading workouts from Apple Health (K-1443): Continue, Not now, or not asked yet (null). Not now is never read. */
    async workoutsAnswer(): Promise<'yes' | 'no' | null> {
      const kept = await kv.getItemAsync(WORKOUTS_ASKED).catch(() => null);
      return kept === 'yes' || kept === 'no' ? kept : null;
    },
    async answerWorkouts(answer: 'yes' | 'no'): Promise<void> {
      await kv.setItemAsync(WORKOUTS_ASKED, answer).catch(reportError);
    },
    /** What was chosen changed while it runs (the talk test): kept with it, the clock as it was. */
    keep(day: string, run: CardioRun): Promise<void> {
      return inTurn(async () => {
        await kv.setItemAsync(KEY, JSON.stringify({ day, ...run })).catch(reportError);
      });
    },
    /** At sign-out: the clock and its "done", and whether Health's workouts were offered (the next person is asked afresh). */
    async forget(): Promise<void> {
      await this.stop();
      await kv.removeItemAsync(WORKOUTS_ASKED).catch(reportError);
    },
    /** Logged, stopped, or the session left: nothing kept, and no "done" for a cardio that is over (nor one already shown). */
    stop(): Promise<void> {
      generation += 1;
      // Asked at once (a sign-out clears it with the rest's); a start still in turn sees the new generation and sets nothing.
      const cancelled = access.cancel(CARDIO_ID).catch(reportError);
      return inTurn(async () => {
        await cancelled;
        await kv.removeItemAsync(KEY).catch(reportError);
      });
    },
  };
}
