/**
 * The phone's own permissions the app reads (ADR-221): what each one is now and the way to ask for it. Pure — the device side is
 * devicePhoneAccess.ts — so the screens are tested with a fake. Notifications are the reminders service's (reminders.permission),
 * Apple Health is its own (iOS never tells an app whether reading was refused), the photo library needs none (the system picker).
 */

/**
 * granted: on · ask: not asked yet, the app may show iOS's sheet · denied: refused, only iOS Settings can turn it on · unavailable:
 * not on this phone or not in this build (a simulator's pedometer, Expo Go).
 */
export type Access = 'granted' | 'ask' | 'denied' | 'unavailable';

/** One permission: what it is now (no sheet), and asking for it (iOS's sheet when it still can; the answer either way). */
export type AccessPort = { status(): Promise<Access>; request(): Promise<Access> };

export type PhoneAccess = { camera: AccessPort; motion: AccessPort };

/** Expo's permission answer as one word: on, still askable, or only Settings. */
export function accessOf(answer: { granted: boolean; canAskAgain: boolean }): Access {
  if (answer.granted) return 'granted';
  return answer.canAskAgain ? 'ask' : 'denied';
}

const none: AccessPort = { status: async () => 'unavailable', request: async () => 'unavailable' };

/** Where there is no device (tests, a build without the modules): nothing is there to ask. */
export const phoneAccessUnavailable: PhoneAccess = { camera: none, motion: none };
