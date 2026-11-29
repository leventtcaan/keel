/**
 * Your routine says when the training reminder comes and lets the user set it (ADR-120 #3-#4, K-1321): the time is the user's own, else
 * learned from the sessions, else the usual one (the profile's, else the default). The user's own time stays on the phone.
 */
import type { Reminder, Schedule } from '@/notifications/plan';
import { type NotificationAccess, createReminders } from '@/notifications/reminders';

const schedule: Schedule = { trainingDays: ['MONDAY', 'THURSDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' };
const now = new Date(2026, 9, 2, 12, 0); // a Friday

function memoryKv() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => items.delete(key),
  };
}

async function make() {
  const kv = memoryKv();
  let scheduled: Reminder[] = [];
  const access: NotificationAccess = {
    permission: async () => ({ granted: true, canAskAgain: true }),
    request: async () => ({ granted: true, canAskAgain: true }),
    replace: async (reminders) => void (scheduled = reminders),
    clear: async () => void (scheduled = []),
  };
  const reminders = await createReminders({ kv, access, now: () => now, report: jest.fn() });
  await reminders.keepSchedule(schedule);
  await reminders.turnOn();
  const weekly = () => scheduled.filter((r) => r.kind === 'training').map((r) => r.when);
  return { reminders, kv, weekly };
}

test('nothing learned and nothing set: the usual time (the default), on the program days', async () => {
  const { reminders } = await make();
  expect(await reminders.routine()).toEqual({ minute: 18 * 60, source: 'usual', days: ['MONDAY', 'THURSDAY'] });
});

test('learned from the sessions: the learned time, said as learned', async () => {
  const { reminders, weekly } = await make();
  await reminders.keepTrainingRhythm({ day: '2026-10-02', trainedToday: false, minute: 7 * 60 + 10, sessions: 4 });
  expect(await reminders.routine()).toEqual({ minute: 7 * 60 + 10, source: 'learned', days: ['MONDAY', 'THURSDAY'] });
  expect(weekly()).toEqual([
    { weekday: 2, hour: 6, minute: 40 },
    { weekday: 5, hour: 6, minute: 40 },
  ]);
});

test("the user's own time wins over the learned one and moves the reminder; cleared, the learned one is back", async () => {
  const { reminders, kv, weekly } = await make();
  await reminders.keepTrainingRhythm({ day: '2026-10-02', trainedToday: false, minute: 7 * 60 + 10, sessions: 4 });
  await reminders.setTrainingTime(19 * 60 + 15);
  expect(await reminders.routine()).toEqual({ minute: 19 * 60 + 15, source: 'yours', days: ['MONDAY', 'THURSDAY'] });
  expect(weekly()[0]).toEqual({ weekday: 2, hour: 18, minute: 45 });
  expect(kv.items.get('reminders.trainingTime')).toBe('19:15');

  await reminders.setTrainingTime(null);
  expect((await reminders.routine()).source).toBe('learned');
  expect(kv.items.has('reminders.trainingTime')).toBe(false);
  expect(weekly()[0]).toEqual({ weekday: 2, hour: 6, minute: 40 });
});

test('a sign-out takes the own time with it', async () => {
  const { reminders, kv } = await make();
  await reminders.setTrainingTime(6 * 60);
  await reminders.forget();
  expect(kv.items.has('reminders.trainingTime')).toBe(false);
});
