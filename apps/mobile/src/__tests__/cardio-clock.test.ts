/**
 * The cardio's clock (K-1442, ADR-242): the start kept with its day, "done" set for the goal only where notifications are allowed,
 * both gone at stop; the minutes logged are the whole minutes gone by, at least one, at most what the server takes.
 */
import { CARDIO_ID, createCardioClock, minutesSince } from '@/train/cardioClock';
import { workoutParams } from '@/train/params';

function kv() {
  const store = new Map<string, string>();
  return {
    store,
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => void store.set(key, value)),
    removeItemAsync: jest.fn(async (key: string) => void store.delete(key)),
  };
}
const access = (granted: boolean) => ({
  permission: jest.fn(async () => ({ granted, canAskAgain: false })),
  alertAt: jest.fn(async (_id: string, _at: Date, _title: string, _body: string) => undefined),
  cancel: jest.fn(async (_id: string) => undefined),
});

test('the minutes gone by: whole minutes, at least 1, at most the server maximum', () => {
  expect(minutesSince(0, 20_000)).toBe(1);
  expect(minutesSince(0, 18 * 60_000 + 59_000)).toBe(18);
  expect(minutesSince(0, 10_000 * 60_000)).toBe(workoutParams.cardioMinutesMax);
  expect(minutesSince(1000, 0)).toBe(1); // a clock ahead of the phone's is not a negative cardio
});

test('started: kept with its day, read back for that day only, and "done" set at the goal', async () => {
  const store = kv();
  const alerts = access(true);
  const clock = createCardioClock({ kv: store, access: alerts, report: jest.fn() });
  await clock.start('2026-12-01', { startedAt: 1_000_000, minutes: 30, kind: 'BIKE', effort: undefined }, 'Bike');
  expect(await clock.read('2026-12-01')).toEqual({ startedAt: 1_000_000, minutes: 30, kind: 'BIKE', effort: undefined });
  expect(await clock.read('2026-12-02')).toBeNull();
  expect(alerts.alertAt).toHaveBeenCalledWith(CARDIO_ID, new Date(1_000_000 + 30 * 60_000), expect.any(String), expect.any(String));
  await clock.stop();
  expect(await clock.read('2026-12-01')).toBeNull();
  expect(alerts.cancel).toHaveBeenCalledWith(CARDIO_ID);
});

test('without notifications allowed it is kept, and nothing is asked or set', async () => {
  const alerts = access(false);
  const clock = createCardioClock({ kv: kv(), access: alerts, report: jest.fn() });
  await clock.start('2026-12-01', { startedAt: 1_000_000, minutes: 30, kind: 'BIKE', effort: undefined }, 'Bike');
  expect((await clock.read('2026-12-01'))?.startedAt).toBe(1_000_000);
  expect(alerts.alertAt).not.toHaveBeenCalled();
});

test('what cannot be read is no clock', async () => {
  const store = kv();
  store.store.set('train.cardioClock', '{not json');
  expect(await createCardioClock({ kv: store, access: access(true), report: jest.fn() }).read('2026-12-01')).toBeNull();
});

// Review of K-1442: a stop while a start still asks iOS sets nothing; a start after a stop is kept.
test('a stop while the start still waits for iOS leaves no "done" and nothing kept; Stop then Start keeps the new one', async () => {
  const store = kv();
  let release: (() => void) | undefined;
  const alerts = access(true);
  alerts.permission.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve({ granted: true, canAskAgain: false }))));
  const clock = createCardioClock({ kv: store, access: alerts, report: jest.fn() });
  const run = { startedAt: 1_000_000, minutes: 30, kind: undefined, effort: undefined };
  const started = clock.start('2026-12-01', run, 'Cardio');
  await new Promise((resolve) => setTimeout(resolve, 0)); // the start is asking iOS now
  expect(release).toBeDefined();
  const stopped = clock.stop();
  release?.();
  await Promise.all([started, stopped]);
  expect(alerts.alertAt).not.toHaveBeenCalled();
  expect(await clock.read('2026-12-01')).toBeNull();
  void clock.stop();
  await clock.start('2026-12-01', { ...run, startedAt: 2_000_000 }, 'Cardio');
  expect((await clock.read('2026-12-01'))?.startedAt).toBe(2_000_000);
});
