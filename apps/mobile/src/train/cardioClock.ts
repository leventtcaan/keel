/**
 * The cardio's clock (K-1442, ADR-242; the founder in the gym: once on the bike the app had nothing to do, and "30 min done" had to
 * be tapped with the app kept open). Start, and the clock counts from a timestamp kept on the phone with the day it is for, so a
 * phone in the pocket, the app sent behind or even killed, finds it again. At the target one notification says it is done; the
 * lock screen's "Log it" (or the screen's Done) logs the minutes gone by. A timer the user started, like the rest's (K-411): under
 * its own id, outside the reminders, only where iOS already allows notifications (never asked here).
 */
import { t } from '@/copy';
import type { KeyValue } from '@/units/preference';

import { workoutParams } from './params';
import type { AlertAccess } from './restAlert';

export const CARDIO_ID = 'cardio';
const KEY = 'train.cardioClock';

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/**
 * The whole minutes gone by since `startedAt`, as the log keeps them: at least 1 (a cardio stopped at once is still one logged),
 * at most what the server takes (`cardio_minutes_max`).
 */
export function minutesSince(startedAt: number, now: number): number {
  const minutes = Math.floor(Math.max(0, now - startedAt) / 60_000);
  return Math.min(workoutParams.cardioMinutesMax, Math.max(1, minutes));
}

export type CardioClock = ReturnType<typeof createCardioClock>;

type Options = {
  kv: KeyValue;
  access: AlertAccess;
  /** By name only (V3). A failure never holds up the cardio. */
  report: (problem: { name: string }) => void;
};

export function createCardioClock({ kv, access, report }: Options) {
  const reportError = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  return {
    /** When the cardio of `day` began, as kept; null for another day, none kept, or what cannot be read. */
    async read(day: string): Promise<number | null> {
      try {
        const kept = JSON.parse((await kv.getItemAsync(KEY)) ?? 'null') as { day?: unknown; startedAt?: unknown } | null;
        return kept !== null && kept.day === day && isTime(kept.startedAt) ? kept.startedAt : null;
      } catch {
        return null;
      }
    },
    /** Began now: kept, and "done" set for the target (`minutes`) when notifications are allowed. */
    async start(day: string, startedAt: number, minutes: number, kind: string): Promise<void> {
      await kv.setItemAsync(KEY, JSON.stringify({ day, startedAt })).catch(reportError);
      try {
        if (!(await access.permission()).granted) return;
        await access.alertAt(CARDIO_ID, new Date(startedAt + minutes * 60_000), t('workout.cardio.alert.title', { minutes, kind }), t('workout.cardio.alert.body'));
      } catch (error) {
        reportError(error);
      }
    },
    /** Logged, stopped, or the session left: nothing kept, and no "done" for a cardio that is over. */
    async stop(): Promise<void> {
      await access.cancel(CARDIO_ID).catch(reportError);
      await kv.removeItemAsync(KEY).catch(reportError);
    },
  };
}
