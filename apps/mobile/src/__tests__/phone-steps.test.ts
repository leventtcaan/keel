/**
 * The phone's own step counter (K-1275): read only where the binary has it and the user allowed motion, from this local
 * day's midnight to now; and ONE source for today's steps — Apple Health's when it gave a count, the phone's only when it
 * did not. Never added together: Apple Health already holds the iPhone's own counts.
 */
import { type PedometerModule, choosePhoneSteps, motionAccessFor, phoneStepDaysFor, phoneStepsFor, stepsOfToday, syncPhoneStepDays } from '@/health/phoneSteps';
import { localDay } from '@/today/today';

type Pedometer = PedometerModule;
type Granted = { status: 'granted' | 'denied' | 'undetermined'; granted: boolean; canAskAgain: boolean };
const answer = (status: Granted['status'], canAskAgain = true): Granted => ({ status, granted: status === 'granted', canAskAgain });

function pedometer(over: Partial<Pedometer> = {}) {
  const asked: { start: Date; end: Date }[] = [];
  const module = {
    isAvailableAsync: async () => true,
    getPermissionsAsync: async () => answer('granted'),
    requestPermissionsAsync: async () => answer('granted'),
    getStepCountAsync: async (start: Date, end: Date) => (asked.push({ start, end }), { steps: 4321 }),
    ...over,
  } as Pedometer;
  return { module, asked };
}
const NOW = new Date(2026, 10, 29, 15, 30);

describe('the phone counter', () => {
  test('counts from this local midnight to now', async () => {
    const { module, asked } = pedometer();
    expect(await phoneStepsFor(() => module)(NOW)).toBe(4321);
    expect(asked).toEqual([{ start: new Date(2026, 10, 29), end: NOW }]);
  });

  test('a binary without the native module: no count, no crash', async () => {
    const none = phoneStepsFor(() => {
      throw new Error('ExponentPedometer is not in this binary');
    });
    expect(await none(NOW)).toBeNull();
  });

  test('a phone without a pedometer: no count', async () => {
    const { module, asked } = pedometer({ isAvailableAsync: async () => false });
    expect(await phoneStepsFor(() => module)(NOW)).toBeNull();
    expect(asked).toEqual([]);
  });

  test('motion denied: no count and no second prompt', async () => {
    const request = jest.fn();
    const { module, asked } = pedometer({ getPermissionsAsync: async () => answer('denied', false), requestPermissionsAsync: request });
    expect(await phoneStepsFor(() => module)(NOW)).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(asked).toEqual([]);
  });

  // K1 (ADR-271): the read asked iOS itself when Motion & Fitness was not asked yet, before anything said why; it reads only now, and
  // the steps call on This week asks, after its reason. Stronger: the read must never ask.
  test('not asked yet: no count, and the read never asks (the steps call does, ADR-271)', async () => {
    const request = jest.fn(async () => answer('granted'));
    const { module } = pedometer({ getPermissionsAsync: async () => answer('undetermined'), requestPermissionsAsync: request });
    expect(await phoneStepsFor(() => module)(NOW)).toBeNull();
    expect(await phoneStepDaysFor(() => module)(NOW)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  test('a read that fails says nothing: no count, never zero', async () => {
    const { module } = pedometer({ getStepCountAsync: () => Promise.reject(new Error('CMErrorMotionActivityNotAuthorized')) });
    expect(await phoneStepsFor(() => module)(NOW)).toBeNull();
  });
});

describe('one source, never two', () => {
  test('Apple Health gave a count: it stands, the phone counter is not even asked', async () => {
    const phone = jest.fn(async () => 9000);
    expect(await stepsOfToday(5000, phone, NOW)).toBe(5000);
    expect(phone).not.toHaveBeenCalled();
  });

  test('Apple Health gave 0: that is a count, the phone counter does not replace it', async () => {
    const phone = jest.fn(async () => 9000);
    expect(await stepsOfToday(0, phone, NOW)).toBe(0);
    expect(phone).not.toHaveBeenCalled();
  });

  test('Apple Health gave nothing (not connected, not allowed, no day): the phone counter', async () => {
    expect(await stepsOfToday(null, async () => 3100, NOW)).toBe(3100);
  });

  test('neither: null, so the box shows no measurement', async () => {
    expect(await stepsOfToday(null, async () => null, NOW)).toBeNull();
  });

  test('the choice itself never adds', () => {
    expect(choosePhoneSteps(5000, 9000)).toBe(5000);
    expect(choosePhoneSteps(null, 9000)).toBe(9000);
    expect(choosePhoneSteps(null, null)).toBeNull();
  });
});

describe('the phone counter reaches the engine (K-1275 follow-up)', () => {
  const day = (offset: number) => localDay(new Date(2026, 10, 29 + offset));
  function memoryKv() {
    const items = new Map<string, string>();
    return {
      getItemAsync: async (key: string) => items.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void items.set(key, value),
      removeItemAsync: async (key: string) => void items.delete(key),
    };
  }
  function api() {
    const sent: unknown[] = [];
    return { sent, PUT: jest.fn(async (_p: string, init: { body: unknown }) => (sent.push(init.body), { data: init.body, response: new Response(null, { status: 200 }) })) };
  }
  const { module } = pedometer({ getStepCountAsync: async (start: Date) => ({ steps: 1000 + start.getDate() }) });

  test('the last seven days, one count each, from local midnight; the pedometer keeps no more', async () => {
    const days = await phoneStepDaysFor(() => module)(NOW);
    expect(Object.keys(days ?? {})).toEqual([-6, -5, -4, -3, -2, -1, 0].map(day));
    expect(days?.[day(0)]).toBe(1029);
    expect(days?.[day(-1)]).toBe(1028);
  });

  test('without the pedometer: no days', async () => {
    const none = phoneStepDaysFor(() => {
      throw new Error('none');
    });
    expect(await none(NOW)).toBeNull();
  });

  test('sent as steps only, through the activity-days path, once per value', async () => {
    const a = api();
    const deps = { api: a as never, kv: memoryKv(), consented: async () => true, days: { [day(-1)]: 8000, [day(0)]: 3000 }, skip: new Set<string>() };
    await syncPhoneStepDays(deps);
    await syncPhoneStepDays(deps);
    expect(a.PUT.mock.calls.map(([path]) => path)).toEqual(['/v1/activity-days', '/v1/activity-days']);
    expect(a.sent).toEqual([{ day: day(-1), steps: 8000 }, { day: day(0), steps: 3000 }]);
  });

  test('a day Apple Health has a row for is never sent from the phone: one source per day', async () => {
    const a = api();
    await syncPhoneStepDays({ api: a as never, kv: memoryKv(), consented: async () => true, days: { [day(-1)]: 8000, [day(0)]: 3000 }, skip: new Set([day(-1)]) });
    expect(a.sent).toEqual([{ day: day(0), steps: 3000 }]);
  });

  test('without the health data consent: nothing is sent', async () => {
    const a = api();
    await syncPhoneStepDays({ api: a as never, kv: memoryKv(), consented: async () => false, days: { [day(0)]: 3000 }, skip: new Set() });
    expect(a.PUT).not.toHaveBeenCalled();
  });
});


test('the phone counter keeps the same sent record as Apple Health, so a day goes once', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  expect(require('@/health/phoneSteps').PHONE_SENT_KEY).toBe(require('@/health/activitySync').ACTIVITY_SENT_KEY);
});

describe('the counter permission is read and asked, never asked by a read', () => {
  const pedometer = (status: 'granted' | 'denied' | 'undetermined', available = true): PedometerModule => ({
    isAvailableAsync: jest.fn(async () => available),
    getPermissionsAsync: jest.fn(async () => ({ status, granted: status === 'granted', canAskAgain: status === 'undetermined' })),
    requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' as const, granted: true, canAskAgain: false })),
    getStepCountAsync: jest.fn(async () => ({ steps: 0 })),
  });

  test('state reads without asking; ask asks', async () => {
    const p = pedometer('undetermined');
    const access = motionAccessFor(() => p);
    expect(await access.state()).toBe('undetermined');
    expect(p.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await access.ask()).toBe('granted');
    expect(p.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('refused, and no counter (or no native module) is unavailable, never a crash', async () => {
    expect(await motionAccessFor(() => pedometer('denied')).state()).toBe('denied');
    expect(await motionAccessFor(() => pedometer('granted', false)).state()).toBe('unavailable');
    expect(
      await motionAccessFor(() => {
        throw new Error('ExponentPedometer is not in this binary');
      }).state(),
    ).toBe('unavailable');
  });
});
