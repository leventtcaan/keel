/**
 * The phone's notifications behind NotificationAccess (K-410): the plan's times become expo-notifications triggers —
 * weekly on the phone's calendar, or once at a moment — and replacing clears the reminders first, so a slot that left
 * the plan (a training day dropped) leaves the phone too. Only the reminders: the rest timer's notification (K-411) stays.
 */
import * as Notifications from 'expo-notifications';

import { deviceAlerts, deviceNotifications, handleInFront, presentInFront } from '@/notifications/deviceNotifications';
import type { Reminder } from '@/notifications/plan';

jest.mock('expo-notifications', () => ({
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissNotificationAsync: jest.fn(async () => undefined),
  setNotificationHandler: jest.fn(),
}));
const scheduledIds = (...ids: string[]) => ids.map((identifier) => ({ identifier, content: {}, trigger: null })) as never;
const N = jest.mocked(Notifications);

const at = new Date(2026, 9, 9, 12, 0);
const plan: Reminder[] = [
  { id: 'training-MONDAY', kind: 'training', when: { weekday: 2, hour: 17, minute: 30 }, title: 'T', body: 'B' },
  { id: 'quiet', kind: 'quiet', when: { at }, title: 'Q', body: 'C' },
];

beforeEach(() => jest.clearAllMocks());

test('replacing clears the reminders scheduled before, then schedules each with its own trigger', async () => {
  const order: string[] = [];
  N.getAllScheduledNotificationsAsync.mockResolvedValue(scheduledIds('reminder:training-FRIDAY', 'rest-timer'));
  N.cancelScheduledNotificationAsync.mockImplementation(async (id) => void order.push(`cancel ${id}`));
  N.scheduleNotificationAsync.mockImplementation(async (request) => (order.push(request.identifier ?? ''), 'id'));
  await deviceNotifications().replace(plan);
  expect(order).toEqual(['cancel reminder:training-FRIDAY', 'reminder:training-MONDAY', 'reminder:quiet']);
  expect(N.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({
    identifier: 'reminder:training-MONDAY',
    content: { title: 'T', body: 'B' },
    trigger: { type: 'weekly', weekday: 2, hour: 17, minute: 30 },
  });
  expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({ identifier: 'reminder:quiet', content: { title: 'Q', body: 'C' }, trigger: { type: 'date', date: at } });
});

test("iOS's answer is passed on as allowed or not, and whether its sheet can show again", async () => {
  N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: 'undetermined', expires: 'never' } as never);
  expect(await deviceNotifications().permission()).toEqual({ granted: false, canAskAgain: true });
  N.requestPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: 'granted', expires: 'never' } as never);
  expect(await deviceNotifications().request()).toEqual({ granted: true, canAskAgain: true });
  // Alerts and sound; no badge (a red count is a nagging number, U7).
  expect(N.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
});

test('quiet delivery (provisional, ADR-120 #7): asked without a sheet; allowed, and said to be quiet', async () => {
  N.requestPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: 'undetermined', expires: 'never', ios: { status: 3 } } as never);
  expect(await deviceNotifications().request({ provisional: true })).toEqual({ granted: true, canAskAgain: true, provisional: true });
  expect(N.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true, allowBadge: false, allowProvisional: true } });
  N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false, status: 'granted', expires: 'never', ios: { status: 2 } } as never);
  expect(await deviceNotifications().permission()).toEqual({ granted: true, canAskAgain: false });
});

test("clearing removes the reminders and nothing else (the rest timer's stays, K-411)", async () => {
  N.getAllScheduledNotificationsAsync.mockResolvedValue(scheduledIds('reminder:check-in', 'rest-timer', 'reminder:quiet'));
  await deviceNotifications().clear();
  expect(N.cancelScheduledNotificationAsync.mock.calls).toEqual([['reminder:check-in'], ['reminder:quiet']]);
  expect(N.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
});

describe('one alert at a moment, under its own id (the rest timer, K-411)', () => {
  test('set once at the moment, under the id as given — not a reminder id — and cancelled by it', async () => {
    const at = new Date(2026, 9, 2, 18, 2);
    await deviceAlerts().alertAt('rest', at, 'R', 'B');
    expect(N.scheduleNotificationAsync).toHaveBeenCalledWith({ identifier: 'rest', content: { title: 'R', body: 'B' }, trigger: { type: 'date', date: at } });
    await deviceAlerts().cancel('rest');
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('rest');
  });

  test("its permission is iOS's answer, as the reminders read it", async () => {
    N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false, status: 'granted', expires: 'never' } as never);
    expect(await deviceAlerts().permission()).toEqual({ granted: true, canAskAgain: false });
  });
});

// K-1371 (ADR-170 #2): in front, only the rest's two, only with the sound on, and only as sound; their tones are bundled files.
describe("the rest's notifications (K-1371)", () => {
  test('in front: the rest and its warning play their tone with the sound on, and show nothing', () => {
    for (const id of ['rest', 'rest-soon']) {
      expect(presentInFront(id, true)).toEqual({ shouldPlaySound: true, shouldShowBanner: false, shouldShowList: false, shouldSetBadge: false });
      expect(presentInFront(id, false).shouldPlaySound).toBe(false);
    }
  });

  test('in front: every other notification is not shown, as with no handler', () => {
    expect(presentInFront('reminder:training-MONDAY', true)).toEqual({ shouldPlaySound: false, shouldShowBanner: false, shouldShowList: false, shouldSetBadge: false });
  });

  test('the handler reads the switch when each notification comes', async () => {
    let on = false;
    handleInFront(() => on);
    const handler = N.setNotificationHandler.mock.calls.at(-1)?.[0];
    const rest = { request: { identifier: 'rest' } } as never;
    expect((await handler?.handleNotification(rest))?.shouldPlaySound).toBe(false);
    on = true;
    expect((await handler?.handleNotification(rest))?.shouldPlaySound).toBe(true);
  });

  test("a tone is the file's name in the content; none given, no sound field (the system's)", async () => {
    await deviceAlerts().alertAt('rest', at, 'T', 'B', 'rest-end.wav');
    expect(N.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({ content: { title: 'T', body: 'B', sound: 'rest-end.wav' } }));
    await deviceAlerts().alertAt('rest', at, 'T', 'B');
    expect(N.scheduleNotificationAsync).toHaveBeenLastCalledWith(expect.objectContaining({ content: { title: 'T', body: 'B' } }));
  });

  test("cancelled, a rest's notification already shown leaves the list; another kind's does not", async () => {
    await deviceAlerts().cancel('rest-soon');
    expect(N.dismissNotificationAsync).toHaveBeenCalledWith('rest-soon');
    N.dismissNotificationAsync.mockClear();
    await deviceAlerts().cancel('trial');
    expect(N.dismissNotificationAsync).not.toHaveBeenCalled();
    expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('trial');
  });
});
