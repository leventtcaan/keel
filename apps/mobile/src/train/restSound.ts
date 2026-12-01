/**
 * The rest's sound (K-1371, ADR-170 #2): a phone setting like the rest band, off until the user turns it on in Settings › Training ›
 * Rest. On, a rest plays two short tones of its own through the phone's notifications: one `rest_warn_seconds` before its end and
 * one at it, in front (sound only, no banner), behind and locked. It lives on the phone only, goes at sign-out, and nothing about
 * it reaches the server.
 */
import type { NotificationPermission } from '@/notifications/reminders';
import type { KeyValue } from '@/units/preference';

const KEY = 'train.restSound';
/** Whether the session has offered the sound once (K-1444, ADR-243): at the first rest, never again after an answer. */
const OFFERED = 'train.restSoundOffered';

/**
 * Whether iOS lets the tones play (review of K-1371): allowed, not the quiet delivery of a provisional answer (no sound, ADR-120 #7),
 * and with the app's sounds not turned off in iOS Settings.
 */
export const tonesAllowed = (answer: NotificationPermission): boolean => answer.granted && answer.provisional !== true && answer.sound !== false;

export type RestSound = Awaited<ReturnType<typeof createRestSound>>;

type Options = {
  kv: KeyValue;
  /** iOS's answer as it stands, and the way to ask it: only from Settings, where the switch is turned on (K-410). */
  permission: () => Promise<NotificationPermission>;
  ask: () => Promise<NotificationPermission>;
};

export async function createRestSound({ kv, permission, ask }: Options) {
  let on = (await kv.getItemAsync(KEY)) === 'on';
  // Someone who already chose (on, or off in Settings) is not offered it: only a sound never touched is.
  let offered = (await kv.getItemAsync(OFFERED)) === 'yes' || (await kv.getItemAsync(KEY)) !== null;
  const listeners = new Set<() => void>();
  const change = (next: boolean) => {
    on = next;
    listeners.forEach((listener) => listener());
  };
  return {
    /** Synchronous, for rendering (useSyncExternalStore) and for the notification handler, which cannot wait. */
    current: (): boolean => on,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Whether the first rest still offers it (synchronous, for rendering; it changes with the answer, said to the listeners). */
    offer: (): boolean => !offered && !on,
    /** The offer answered ("Not now", or turned on): never again. */
    offered: async (): Promise<void> => {
      offered = true;
      listeners.forEach((listener) => listener());
      await kv.setItemAsync(OFFERED, 'yes');
    },
    set: async (next: boolean): Promise<void> => {
      await kv.setItemAsync(KEY, next ? 'on' : 'off');
      offered = true; // a choice made (Settings or the rest) is an answer: no offer after it (Codex review of K-1444)
      change(next);
    },
    /**
     * Turned on: kept on, and iOS asked when it has not answered yet. The answer is returned so the switch can say where to allow it
     * (the tones need notifications; the haptics do not, and go on either way).
     */
    turnOn: async (): Promise<NotificationPermission> => {
      await kv.setItemAsync(KEY, 'on');
      offered = true;
      change(true);
      const now = await permission();
      // Quiet delivery is no sound: the full answer is asked for, which iOS shows its sheet for (a provisional answer can still ask).
      if (tonesAllowed(now) || (!now.canAskAgain && now.provisional !== true)) return now;
      return ask();
    },
    permission,
    forget: async (): Promise<void> => {
      await kv.removeItemAsync(KEY);
      await kv.removeItemAsync(OFFERED);
      offered = false;
      change(false);
    },
  };
}
