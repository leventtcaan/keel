/**
 * ADR-120 #6-#7 (K-1323): the reminders not turned on in onboarding arrive quietly (iOS's provisional authorization: no sheet, Notification
 * Center only), asked once; after the first session the lock screen is offered once. Turned off by the user, nothing quiet is asked again.
 */
import type { Reminder, Schedule } from '@/notifications/plan';
import { type NotificationAccess, type NotificationPermission, createReminders } from '@/notifications/reminders';

const schedule: Schedule = { trainingDays: ['MONDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' };
const now = new Date(2026, 9, 2, 12, 0);

function memoryKv() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
}

const UNDECIDED: NotificationPermission = { granted: false, canAskAgain: true };
const QUIET: NotificationPermission = { granted: true, canAskAgain: true, provisional: true };
const FULL: NotificationPermission = { granted: true, canAskAgain: false };

async function make(start: NotificationPermission = UNDECIDED, kv = memoryKv()) {
  const device = { permission: start, asks: [] as ({ provisional?: true } | undefined)[], scheduled: [] as Reminder[] };
  const access: NotificationAccess = {
    permission: async () => device.permission,
    request: async (options) => {
      device.asks.push(options);
      device.permission = options?.provisional === true ? (device.permission.granted ? device.permission : QUIET) : FULL;
      return device.permission;
    },
    replace: async (reminders) => void (device.scheduled = reminders),
    clear: async () => void (device.scheduled = []),
  };
  const reminders = await createReminders({ kv, access, now: () => now, report: jest.fn() });
  await reminders.keepSchedule(schedule);
  return { reminders, device, kv };
}

describe('quietly, when not turned on in onboarding (ADR-120 #7)', () => {
  test('iOS is asked for provisional delivery, no sheet; the reminders are on and planned', async () => {
    const { reminders, device } = await make();
    await reminders.turnOnQuietly();
    expect(device.asks).toEqual([{ provisional: true }]);
    expect(reminders.current().enabled).toBe(true);
    expect(device.scheduled.some((r) => r.kind === 'training')).toBe(true);
  });

  test('asked once only: a second end of onboarding, or after the user turned them off, asks nothing', async () => {
    const { reminders, device } = await make();
    await reminders.turnOnQuietly();
    await reminders.turnOff();
    await reminders.turnOnQuietly();
    expect(device.asks).toHaveLength(1);
    expect(reminders.current().enabled).toBe(false);
  });

  test('already on (the switch on the plan), or iOS has said no for good: nothing asked', async () => {
    const on = await make();
    await on.reminders.turnOn();
    await on.reminders.turnOnQuietly();
    expect(on.device.asks).toEqual([undefined]);

    const refused = await make({ granted: false, canAskAgain: false });
    await refused.reminders.turnOnQuietly();
    expect(refused.device.asks).toEqual([]);
    expect(refused.reminders.current().enabled).toBe(false);
  });
});

describe('the lock screen, offered once after the first session (ADR-120 #7)', () => {
  test('quiet: offered; taken, iOS shows its sheet for full delivery; offered no more', async () => {
    const { reminders, device } = await make();
    await reminders.turnOnQuietly();
    expect(await reminders.lockScreenOffer()).toBe(true);
    const answer = await reminders.showOnLockScreen();
    expect(device.asks.at(-1)).toBeUndefined();
    expect(answer).toEqual(FULL);
    expect(await reminders.lockScreenOffer()).toBe(false);
  });

  test('let go: offered no more, and the quiet delivery stays', async () => {
    const { reminders, device } = await make();
    await reminders.turnOnQuietly();
    await reminders.notOnLockScreen();
    expect(await reminders.lockScreenOffer()).toBe(false);
    expect(device.permission).toEqual(QUIET);
  });

  test('full delivery already, or off: never offered', async () => {
    const full = await make();
    await full.reminders.turnOn();
    expect(await full.reminders.lockScreenOffer()).toBe(false);
    const off = await make(QUIET);
    expect(await off.reminders.lockScreenOffer()).toBe(false);
  });

  test('a sign-out forgets both marks', async () => {
    const { reminders, kv } = await make();
    await reminders.turnOnQuietly();
    await reminders.notOnLockScreen();
    await reminders.forget();
    expect([...kv.items.keys()].filter((key) => key.startsWith('reminders.'))).toEqual([]);
  });
});
