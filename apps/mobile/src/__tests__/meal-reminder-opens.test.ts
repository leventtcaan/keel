/**
 * The meal reminder opens the meal (K-1278, ADR-098 #5): the reminder knows its slot, the notification carries where it opens, and a
 * tap, from a closed app or an open one, goes to meal logging on that slot. Taps are data from outside: only a meal slot we scheduled
 * is followed, anything else opens nothing.
 */
import * as Notifications from 'expo-notifications';

import { deviceNotifications } from '@/notifications/deviceNotifications';
import { type TapSource, destinationOf, opensOf, openOnTap } from '@/notifications/openOnTap';
import { learnRhythm } from '@/notifications/mealRhythm';
import { type Schedule, planReminders } from '@/notifications/plan';

jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
}));
const N = jest.mocked(Notifications);

const now = new Date(2026, 9, 14, 10, 0);
const at = (daysAgo: number, hour: number, minute = 0) => new Date(2026, 9, 14 - daysAgo, hour, minute).toISOString();
const lunches = [1, 2, 3, 4].map((d) => ({ slot: 'LUNCH' as const, eatenAt: at(d, 12, 30) }));
const SCHEDULE = { trainingDays: ['MONDAY'], checkInDay: 'MONDAY', timeZone: 'UTC' } as Schedule;

beforeEach(() => jest.clearAllMocks());

describe('the reminder knows where it opens', () => {
  test('a meal reminder opens meal logging on its own slot; no other kind opens meal logging (each its own place, ADR-120 #1)', () => {
    const plan = planReminders({ schedule: SCHEDULE, cue: null, lastOpened: now, now, muted: false, mutedUntil: null, restUntil: null, firstCall: 'weekly', meals: learnRhythm(lunches, now) });
    const meal = plan.filter((r) => r.kind === 'meal');

    expect(meal.length).toBeGreaterThan(0);
    for (const reminder of meal) expect(reminder.opens).toEqual({ pathname: '/meal', slot: 'LUNCH' });
    expect(plan.filter((r) => r.kind !== 'meal').every((r) => r.opens !== undefined && r.opens.pathname !== '/meal')).toBe(true);
  });

  test('the notification carries it as data, so a tap can read it', async () => {
    await deviceNotifications().replace([
      { id: 'meal-2026-10-14-LUNCH', kind: 'meal', when: { at: new Date(2026, 9, 14, 13, 0) }, title: 'M', body: 'B', opens: { pathname: '/meal', slot: 'LUNCH' } },
    ]);

    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ content: { title: 'M', body: 'B', data: { opens: { pathname: '/meal', slot: 'LUNCH' } } } }),
    );
  });
});

describe('a tap', () => {
  test('goes to /meal with the slot', () => {
    expect(destinationOf({ pathname: '/meal', slot: 'DINNER' })).toEqual({ pathname: '/meal', params: { slot: 'DINNER' } });
  });

  test('only a meal slot we scheduled is followed; anything else opens nothing', () => {
    expect(opensOf({ opens: { pathname: '/meal', slot: 'LUNCH' } })).toEqual({ pathname: '/meal', slot: 'LUNCH' });
    for (const data of [undefined, null, 'x', {}, { opens: null }, { opens: { pathname: '/settings', slot: 'LUNCH' } }, { opens: { pathname: '/meal', slot: 'ELEVENSES' } }, { opens: { pathname: '/meal' } }]) {
      expect(opensOf(data)).toBeNull();
    }
  });

  function source(last: unknown) {
    let listener: ((data: unknown) => void) | null = null;
    const src: TapSource = {
      last: () => last,
      onTap: (fn) => {
        listener = fn;
        return () => {
          listener = null;
        };
      },
      clear: jest.fn(),
    };
    return { src, tap: (data: unknown) => listener?.(data), listening: () => listener !== null };
  }
  const lunch = { opens: { pathname: '/meal', slot: 'LUNCH' } };

  test('from a closed app: the tap that started it opens the meal once, and is cleared so it does not open it again', () => {
    const { src } = source(lunch);
    const go = jest.fn();
    openOnTap(src, go);

    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith({ pathname: '/meal', params: { slot: 'LUNCH' } });
    expect(src.clear).toHaveBeenCalled();
  });

  test('from an open app: each tap opens the meal; after the listener is removed, none does', () => {
    const { src, tap, listening } = source(null);
    const go = jest.fn();
    const stop = openOnTap(src, go);
    expect(go).not.toHaveBeenCalled();

    tap({ opens: { pathname: '/meal', slot: 'SNACK' } });
    expect(go).toHaveBeenCalledWith({ pathname: '/meal', params: { slot: 'SNACK' } });
    tap({ opens: { pathname: '/elsewhere', slot: 'SNACK' } });
    expect(go).toHaveBeenCalledTimes(1);

    stop();
    expect(listening()).toBe(false);
  });
});
