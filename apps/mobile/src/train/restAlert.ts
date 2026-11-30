/**
 * The rest timer in the background (K-411): the screen's timer counts from a timestamp, so it is right again whenever
 * the app comes back; what the background needs is a voice. When a rest starts, one notification is set for the band's
 * lower end (G1 K-49: 2-3 minutes); a new rest moves it, the end of the session takes it away. It is a timer the user
 * started, not a reminder: outside the three reminder kinds (ADR-036), under its own id, so rebuilding the reminders
 * never touches it. Only where iOS already allows notifications — iOS is never asked mid-set (Settings asks, K-410).
 *
 * With the rest's sound on (K-1371, ADR-170 #2) the rest has two, each with a short tone of its own: one `rest_warn_seconds`
 * before the end and one at it. In front, the notification handler plays them as sound only (deviceNotifications); behind and
 * locked, iOS shows and plays them. With it off, the one at the end as before, and nothing in front.
 */
import { t } from '@/copy';
import type { NotificationPermission } from '@/notifications/reminders';

import { workoutParams } from './params';
import { restText } from './session';

/** The rest's notifications: the one at the end, and the warning before it (only with the sound on). */
export const REST_ID = 'rest';
export const REST_SOON_ID = 'rest-soon';
/** The tones' files, bundled by the expo-notifications plugin (app.config.ts) and named by file name, as iOS wants. */
export const REST_SOUNDS = { soon: 'rest_soon.wav', end: 'rest_end.wav' } as const;

/**
 * What the rest alert needs of the phone's notifications — and no more: there is no way to ask iOS here, so a set can
 * never bring up the permission sheet.
 */
export type AlertAccess = {
  permission(): Promise<NotificationPermission>;
  /** One notification at a moment under this id; the same id replaces it. `sound`: a bundled file's name, the system's when not given. */
  alertAt(id: string, at: Date, title: string, body: string, sound?: string): Promise<void>;
  /** The notification not yet shown is not shown, and one already shown leaves the notification list. */
  cancel(id: string): Promise<void>;
};

/** Where there are no notifications (tests, a build without the module): never allowed, nothing set. */
export const alertsUnavailable: AlertAccess = {
  permission: async () => ({ granted: false, canAskAgain: false }),
  alertAt: async () => undefined,
  cancel: async () => undefined,
};

type Options = {
  access: AlertAccess;
  /** By name only (V3). A failure never holds up the set that started the rest. */
  report: (problem: { name: string }) => void;
  /** Whether the rest's sound is on now (Settings › Training › Rest); off when not said. */
  sound?: () => boolean;
  /** The clock (ms), for a warning already past. */
  now?: () => number;
};

export type RestAlert = ReturnType<typeof createRestAlert>;

export function createRestAlert({ access, report, sound = () => false, now = Date.now }: Options) {
  const reportError = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
  const clearMine = async () => {
    await access.cancel(REST_SOON_ID).catch(reportError);
    await access.cancel(REST_ID).catch(reportError);
  };
  // Bumped by every start and stop: a start still asking iOS when a newer start or a stop came must set nothing.
  let generation = 0;
  return {
    /**
     * A rest began at `since` (ms): "rest's up" at the band's lower end (`low` seconds: the move's own, K-1214; the recommended
     * band's when not said), replacing any rest alert before it; with the sound on, the warning `rest_warn_seconds` before it too
     * (none when the rest is no longer than that).
     */
    start: async (since: number, low: number = workoutParams.restSecondsMin): Promise<void> => {
      const mine = ++generation;
      try {
        if (!(await access.permission()).granted || mine !== generation) return;
        const at = new Date(since + low * 1000);
        const min = restText(low);
        const withSound = sound();
        const warn = new Date(at.getTime() - workoutParams.restWarnSeconds * 1000);
        await access.cancel(REST_SOON_ID);
        // The end first: a warning that cannot be set never costs the rest its end. A warning already past (the rest made shorter
        // late) is not set at all.
        if (mine !== generation) return;
        await access.alertAt(REST_ID, at, t('workout.rest.alert.title'), t('workout.rest.alert.body', { min }), withSound ? REST_SOUNDS.end : undefined);
        if (withSound && mine === generation && warn.getTime() > now()) {
          await access
            .alertAt(REST_SOON_ID, warn, t('workout.rest.alert.soonTitle', { seconds: workoutParams.restWarnSeconds }), t('workout.rest.alert.soonBody'), REST_SOUNDS.soon)
            .catch(reportError);
        }
        // A stop or a newer start came while these were being set: what was set here is not this rest's to keep.
        if (mine !== generation) await clearMine();
      } catch (error) {
        reportError(error);
      }
    },
    /** The session ended or was left, or the rest is over: no voice for a rest that is over, and nothing of it left in the list. */
    stop: async (): Promise<void> => {
      generation += 1;
      await clearMine();
    },
  };
}
