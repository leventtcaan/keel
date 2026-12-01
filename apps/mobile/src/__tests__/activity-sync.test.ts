/**
 * Steps from Apple Health (K-404, ADR-018 §2; sleep and active energy are no longer read, K-1271, ADR-098 #4): read only
 * with both consents — Apple Health's to read, the health data consent to keep (K-309 review: the Health permission can
 * outlive a withdrawn health data consent) — and stopped the moment either is withdrawn. One activity day per calendar
 * day, sent when its values are new.
 */
import type { HealthAccess } from '@/health/health';
import { syncActivityDays } from '@/health/activitySync';
import { localDay } from '@/today/today';

function health(totals: Awaited<ReturnType<HealthAccess['readDailyTotals']>>, available = true) {
  const asked: string[] = [];
  const access: HealthAccess = {
    available,
    requestRead: async () => {},
    readWeights: async () => [],
    readDailyTotals: async () => (asked.push('totals'), totals),
    requestWorkouts: async () => undefined,
    readWorkouts: async () => [],
  };
  return { access, asked };
}
function memoryKv() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
}
function api() {
  const sent: unknown[] = [];
  return {
    sent,
    PUT: jest.fn(
      async (_path: string, init: { body: unknown }) => (sent.push(init.body), { data: init.body, response: new Response(null, { status: 200 }) }),
    ),
  };
}

const NOW = new Date('2026-10-01T18:00:00');
const TODAY = localDay(NOW);
const YESTERDAY = localDay(new Date('2026-09-30T12:00:00'));

test('with both consents: each day with steps, as whole numbers, and nothing else; today steps known', async () => {
  const h = health([
    { day: YESTERDAY, steps: 9120 },
    { day: TODAY, steps: 6240.4 },
  ]);
  const a = api();

  const result = await syncActivityDays({ health: h.access, api: a as never, kv: memoryKv(), consented: async () => true, now: NOW });

  expect(a.PUT.mock.calls.map(([path]) => path)).toEqual(['/v1/activity-days', '/v1/activity-days']);
  expect(a.sent).toEqual([
    { day: YESTERDAY, steps: 9120 },
    { day: TODAY, steps: 6240 },
  ]);
  expect(result).toEqual({ stepsToday: 6240 });
});

test('sleep and active energy are neither read nor sent (K-1271, ADR-098 #4)', async () => {
  const h = health([{ day: TODAY, steps: 100 }]);
  const a = api();
  await syncActivityDays({ health: h.access, api: a as never, kv: memoryKv(), consented: async () => true, now: NOW });
  expect(h.asked).toEqual(['totals']);
  expect(JSON.stringify(a.sent)).not.toMatch(/sleep|activeEnergy/i);
});

test('a day already sent with the same values is not sent again; a changed one is', async () => {
  const kv = memoryKv();
  const a = api();
  await syncActivityDays({ health: health([{ day: TODAY, steps: 100 }]).access, api: a as never, kv, consented: async () => true, now: NOW });
  await syncActivityDays({ health: health([{ day: TODAY, steps: 100 }]).access, api: a as never, kv, consented: async () => true, now: NOW });
  expect(a.PUT).toHaveBeenCalledTimes(1);
  await syncActivityDays({ health: health([{ day: TODAY, steps: 250 }]).access, api: a as never, kv, consented: async () => true, now: NOW });
  expect(a.sent.at(-1)).toEqual({ day: TODAY, steps: 250 });
});

test('a day the server did not take is sent again next time', async () => {
  const kv = memoryKv();
  const failing = { PUT: jest.fn(async () => Promise.reject(new TypeError('offline'))) };
  await syncActivityDays({
    health: health([{ day: TODAY, steps: 100 }]).access,
    api: failing as never,
    kv,
    consented: async () => true,
    now: NOW,
  });
  const a = api();
  await syncActivityDays({ health: health([{ day: TODAY, steps: 100 }]).access, api: a as never, kv, consented: async () => true, now: NOW });
  expect(a.PUT).toHaveBeenCalledTimes(1);
});

test('a day the server refused is not taken for sent either', async () => {
  const kv = memoryKv();
  const refusing = { PUT: jest.fn(async () => ({ error: { code: 'CONSENT_REQUIRED' }, response: new Response(null, { status: 403 }) })) };
  await syncActivityDays({ health: health([{ day: TODAY, steps: 100 }]).access, api: refusing as never, kv, consented: async () => true, now: NOW });
  const a = api();
  await syncActivityDays({ health: health([{ day: TODAY, steps: 100 }]).access, api: a as never, kv, consented: async () => true, now: NOW });
  expect(a.PUT).toHaveBeenCalledTimes(1);
});

test('without both consents (or once either is withdrawn): nothing read, nothing sent', async () => {
  const h = health([{ day: TODAY, steps: 100 }]);
  const a = api();
  expect(await syncActivityDays({ health: h.access, api: a as never, kv: memoryKv(), consented: async () => false, now: NOW })).toEqual({
    stepsToday: null,
  });
  expect(h.asked).toEqual([]);
  expect(a.PUT).not.toHaveBeenCalled();
});

test('where Apple Health is not available: nothing asked', async () => {
  const consented = jest.fn(async () => true);
  expect(await syncActivityDays({ health: health([], false).access, api: api() as never, kv: memoryKv(), consented, now: NOW })).toEqual({
    stepsToday: null,
  });
  expect(consented).not.toHaveBeenCalled();
});
