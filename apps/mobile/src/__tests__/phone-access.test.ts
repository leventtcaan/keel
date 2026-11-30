/**
 * The phone's permissions as one word each (ADR-221): on, not asked yet, refused for good, not on this phone. Motion & Fitness through
 * the pedometer: its state without a sheet, and the sheet only when asked for; no counter or no module is "unavailable", never a crash.
 */
import { type PedometerModule, motionAccess } from '@/health/phoneSteps';
import { createReminders } from '@/notifications/reminders';
import { accessOf, phoneAccessUnavailable } from '@/permissions/phoneAccess';

type Answer = { status: 'granted' | 'denied' | 'undetermined'; granted: boolean; canAskAgain: boolean };
const answer = (status: Answer['status'], canAskAgain = true): Answer => ({ status, granted: status === 'granted', canAskAgain });

function pedometer(over: Partial<PedometerModule> = {}): PedometerModule {
  return {
    isAvailableAsync: async () => true,
    getPermissionsAsync: async () => answer('undetermined'),
    requestPermissionsAsync: async () => answer('granted'),
    getStepCountAsync: async () => ({ steps: 0 }),
    ...over,
  };
}

test.each([
  [{ granted: true, canAskAgain: true }, 'granted'],
  [{ granted: true, canAskAgain: false }, 'granted'],
  [{ granted: false, canAskAgain: true }, 'ask'],
  [{ granted: false, canAskAgain: false }, 'denied'],
] as const)('%p is %s', (given, word) => {
  expect(accessOf(given)).toBe(word);
});

describe('Motion & Fitness', () => {
  test('its state is read without iOS asking anything', async () => {
    const request = jest.fn(async () => answer('granted'));
    const access = motionAccess(() => pedometer({ requestPermissionsAsync: request }));
    expect(await access.status()).toBe('ask');
    expect(request).not.toHaveBeenCalled();
  });

  test('asked: iOS answers, and the answer is the word', async () => {
    expect(await motionAccess(() => pedometer()).request()).toBe('granted');
    expect(await motionAccess(() => pedometer({ requestPermissionsAsync: async () => answer('denied', false) })).request()).toBe('denied');
  });

  test('refused before: denied, and only iOS Settings can change it', async () => {
    expect(await motionAccess(() => pedometer({ getPermissionsAsync: async () => answer('denied', false) })).status()).toBe('denied');
  });

  test('no counter on this phone (a simulator), no module in the build, or a read that fails: unavailable', async () => {
    expect(await motionAccess(() => pedometer({ isAvailableAsync: async () => false })).status()).toBe('unavailable');
    const missing = motionAccess(() => {
      throw new Error('ExponentPedometer is not in this binary');
    });
    expect(await missing.status()).toBe('unavailable');
    expect(await missing.request()).toBe('unavailable');
    expect(await motionAccess(() => pedometer({ getPermissionsAsync: () => Promise.reject(new Error('x')) })).status()).toBe('unavailable');
  });
});

describe('notifications from Phone access (ADR-221 #4)', () => {
  function setup(enabled: boolean) {
    const items = new Map<string, string>(
      enabled
        ? [
            ['reminders.enabled', 'on'],
            ['reminders.only', 'check_in'],
          ]
        : [],
    );
    const kv = {
      getItemAsync: async (key: string) => items.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void items.set(key, value),
      removeItemAsync: async (key: string) => void items.delete(key),
    };
    let granted = false;
    const replace = jest.fn(async () => undefined);
    const access = {
      permission: async () => ({ granted, canAskAgain: !granted }),
      request: jest.fn(async () => {
        granted = true;
        return { granted, canAskAgain: false };
      }),
      replace,
      clear: async () => undefined,
    };
    return { kv, access, replace, items };
  }

  test("iOS's sheet alone: reminders that were off stay off, nothing planned", async () => {
    const { kv, access, replace, items } = setup(false);
    const reminders = await createReminders({ kv, access, now: () => new Date(2026, 11, 1, 9), report: jest.fn() });
    expect(await reminders.askPermission()).toEqual({ granted: true, canAskAgain: false });
    expect(reminders.current().enabled).toBe(false);
    expect(items.has('reminders.enabled')).toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });

  test('reminders that were on keep their choice (the check-in morning alone) and are planned now that iOS allows', async () => {
    const { kv, access, replace } = setup(true);
    const reminders = await createReminders({ kv, access, now: () => new Date(2026, 11, 1, 9), report: jest.fn() });
    await reminders.askPermission();
    expect(reminders.current().only).toBe('check_in');
    expect(replace).toHaveBeenCalled();
  });
});

test('where there is no device (tests, Expo Go): nothing to ask', async () => {
  expect(await phoneAccessUnavailable.camera.status()).toBe('unavailable');
  expect(await phoneAccessUnavailable.motion.request()).toBe('unavailable');
});
