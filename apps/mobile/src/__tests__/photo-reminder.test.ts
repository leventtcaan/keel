/**
 * The photo morning (ADR-220 #3): one reminder, the morning the next photo window opens (the person's gap after the last photo),
 * at the weigh-in's time (H1: the photo on the same morning as the scale), in the guide's words, opening Progress. Never for the
 * starting photo (the card offers it), never again once that morning has passed (U7), quiet inside a declared state, off with the
 * rest and off on its own. The gap and the switch are kept on the phone and forgotten with the account.
 */
import { t } from '@/copy';
import { opensOf } from '@/notifications/openOnTap';
import { notificationParams as P } from '@/notifications/params';
import { type PlanInput, type Reminder, planReminders } from '@/notifications/plan';
import { type NotificationAccess, createReminders } from '@/notifications/reminders';

const now = new Date(2026, 10, 30, 12, 0); // Monday 30 Nov 2026, noon, local
const base: PlanInput = { schedule: null, cue: null, lastOpened: null, now, muted: false, mutedUntil: null, restUntil: null, firstCall: 'weekly' };
const photos = (extra: Partial<PlanInput>) => planReminders({ ...base, ...extra }).filter((r) => r.kind === 'photo');

describe('the plan', () => {
  test('the morning the window opens, at the usual weigh-in time, in the guide words, opening Progress', () => {
    expect(P.weighInReminderTime).toBe('08:00');
    expect(photos({ photo: { lastOn: '2026-11-16', weeks: 4 } })).toEqual([
      {
        id: 'photo-2026-12-14',
        kind: 'photo',
        when: { at: new Date(2026, 11, 14, 8, 0) },
        title: t('reminders.photo.title'),
        body: t('reminders.photo.body'),
        opens: { pathname: '/progress' },
      },
    ]);
  });

  test("the person's gap: two weeks after the last photo", () => {
    expect(photos({ photo: { lastOn: '2026-11-23', weeks: 2 } }).map((r) => r.when)).toEqual([{ at: new Date(2026, 11, 7, 8, 0) }]);
  });

  test('a learned weigh-in time is the photo morning too (the same morning, before food and training)', () => {
    const learned = photos({ photo: { lastOn: '2026-11-16', weeks: 4 }, weighIns: { day: '2026-11-30', weighedToday: false, minute: 7 * 60 + 15, logs: 9 } });
    expect(learned.map((r) => r.when)).toEqual([{ at: new Date(2026, 11, 14, 7, 15) }]);
  });

  test('no photo yet: no reminder, the starting photo is offered on Progress (ADR-220 #1)', () => {
    expect(photos({ photo: null })).toEqual([]);
    expect(photos({})).toEqual([]);
  });

  test('once that morning has passed it is not planned again: the window stays open on the card, never chased (U7)', () => {
    // The window opened this morning at 08:00; it is noon.
    expect(photos({ photo: { lastOn: '2026-11-02', weeks: 4 } })).toEqual([]);
    // Opened weeks ago and still no photo: nothing.
    expect(photos({ photo: { lastOn: '2026-08-01', weeks: 4 } })).toEqual([]);
  });

  test('off on its own: nothing', () => {
    expect(photos({ photo: { lastOn: '2026-11-16', weeks: 4 }, photosOff: true })).toEqual([]);
  });

  test('inside a declared state still on: quiet; the morning after it ends rings', () => {
    expect(photos({ photo: { lastOn: '2026-11-16', weeks: 4 }, muted: true, mutedUntil: '2026-12-20' })).toEqual([]);
    expect(photos({ photo: { lastOn: '2026-11-16', weeks: 4 }, muted: true, mutedUntil: '2026-12-10' })).toHaveLength(1);
    expect(photos({ photo: { lastOn: '2026-11-16', weeks: 4 }, muted: true, mutedUntil: null })).toEqual([]);
  });

  test('a tap opens Progress: a place of ours', () => {
    expect(opensOf({ opens: { pathname: '/progress' } })).toEqual({ pathname: '/progress' });
  });
});

describe('on the phone', () => {
  function memoryKv() {
    const items = new Map<string, string>();
    return {
      items,
      getItemAsync: async (key: string) => items.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void items.set(key, value),
      removeItemAsync: async (key: string) => items.delete(key),
    };
  }
  function phone(granted = true) {
    const device = { scheduled: [] as Reminder[], permission: { granted, canAskAgain: true } };
    const access: NotificationAccess = {
      permission: async () => device.permission,
      request: async () => device.permission,
      replace: async (reminders) => {
        device.scheduled = reminders;
      },
      clear: async () => {
        device.scheduled = [];
      },
    };
    return { device, access };
  }
  const photo = (r: Reminder[]) => r.filter((x) => x.kind === 'photo').map((x) => x.id);

  test('the last photo day kept, reminders on: the morning its window opens is scheduled; a new photo moves it', async () => {
    const { device, access } = phone();
    const reminders = await createReminders({ kv: memoryKv(), access, now: () => now, report: jest.fn() });
    await reminders.keepPhotoLast('2026-11-16');
    expect(device.scheduled).toEqual([]); // off until reminders are on

    await reminders.turnOn();
    expect(photo(device.scheduled)).toEqual(['photo-2026-12-14']);

    await reminders.keepPhotoLast('2026-11-30');
    expect(photo(device.scheduled)).toEqual(['photo-2026-12-28']);

    await reminders.keepPhotoLast(null);
    expect(photo(device.scheduled)).toEqual([]);
  });

  test('the gap: 2, 3 or 4 weeks kept and planned at once; anything else refused and nothing changes', async () => {
    const kv = memoryKv();
    const { device, access } = phone();
    const reminders = await createReminders({ kv, access, now: () => now, report: jest.fn() });
    await reminders.turnOn();
    await reminders.keepPhotoLast('2026-11-23');
    expect(reminders.current().photoWeeks).toBeUndefined();

    await reminders.setPhotoWeeks(2);
    expect(reminders.current().photoWeeks).toBe(2);
    expect(photo(device.scheduled)).toEqual(['photo-2026-12-07']);

    await expect(reminders.setPhotoWeeks(1)).rejects.toThrow();
    expect(reminders.current().photoWeeks).toBe(2);

    // Kept across a restart of the app.
    const again = await createReminders({ kv, access, now: () => now, report: jest.fn() });
    expect(again.current().photoWeeks).toBe(2);
  });

  test('a gap kept by hand that is not a choice reads as none', async () => {
    const kv = memoryKv();
    kv.items.set('reminders.photoWeeks', '7');
    const reminders = await createReminders({ kv, access: phone().access, now: () => now, report: jest.fn() });
    expect(reminders.current().photoWeeks).toBeUndefined();
  });

  test('its own switch: off, the other kinds stay; on again, it comes back', async () => {
    const { device, access } = phone();
    const reminders = await createReminders({ kv: memoryKv(), access, now: () => now, report: jest.fn() });
    await reminders.keepSchedule({ trainingDays: ['MONDAY'], usualTrainingTime: '18:00', checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' });
    await reminders.keepPhotoLast('2026-11-16');
    await reminders.turnOn();

    await reminders.setPhotos(false);
    expect(reminders.current().photosOff).toBe(true);
    expect(photo(device.scheduled)).toEqual([]);
    expect(device.scheduled.map((r) => r.kind)).toContain('training');

    await reminders.setPhotos(true);
    expect(reminders.current().photosOff).toBeUndefined();
    expect(photo(device.scheduled)).toEqual(['photo-2026-12-14']);
  });

  test('the check-in morning alone, or no iOS permission: no photo reminder', async () => {
    const alone = phone();
    const only = await createReminders({ kv: memoryKv(), access: alone.access, now: () => now, report: jest.fn() });
    await only.keepPhotoLast('2026-11-16');
    await only.turnOn({ only: 'check_in' });
    expect(photo(alone.device.scheduled)).toEqual([]);

    const refused = phone(false);
    const silent = await createReminders({ kv: memoryKv(), access: refused.access, now: () => now, report: jest.fn() });
    await silent.keepPhotoLast('2026-11-16');
    await silent.turnOn();
    expect(refused.device.scheduled).toEqual([]);
  });

  test('forgotten with the account: the day, the gap and the switch go too', async () => {
    const kv = memoryKv();
    const reminders = await createReminders({ kv, access: phone().access, now: () => now, report: jest.fn() });
    await reminders.keepPhotoLast('2026-11-16');
    await reminders.setPhotoWeeks(3);
    await reminders.setPhotos(false);

    await reminders.forget();

    expect([...kv.items.keys()]).toEqual([]);
    expect(reminders.current()).toEqual({ enabled: false, cue: '' });
  });

  test('once a window: rung at 08:00, a weigh-in time learned at 08:30 does not plan it again at 09:00', async () => {
    const kv = memoryKv();
    const { device, access } = phone();
    let clock = new Date(2026, 11, 14, 7, 0); // the morning the window opens, before the reminder
    const reminders = await createReminders({ kv, access, now: () => clock, report: jest.fn() });
    await reminders.keepPhotoLast('2026-11-16');
    await reminders.turnOn();
    expect(photo(device.scheduled)).toEqual(['photo-2026-12-14']);

    clock = new Date(2026, 11, 14, 8, 30); // it rang at 08:00
    await reminders.keepWeighInRhythm({ day: '2026-12-14', weighedToday: true, minute: 9 * 60, logs: 9 });
    expect(photo(device.scheduled)).toEqual([]);
  });

  test('a time moved before it rings moves the one reminder, not a second', async () => {
    const kv = memoryKv();
    const { device, access } = phone();
    const clock = new Date(2026, 11, 13, 20, 0); // the evening before
    const reminders = await createReminders({ kv, access, now: () => clock, report: jest.fn() });
    await reminders.keepPhotoLast('2026-11-16');
    await reminders.turnOn();
    await reminders.keepWeighInRhythm({ day: '2026-12-13', weighedToday: true, minute: 9 * 60, logs: 9 });
    expect(device.scheduled.filter((r) => r.kind === 'photo').map((r) => r.when)).toEqual([{ at: new Date(2026, 11, 14, 9, 0) }]);
  });

  test('a choice still being kept when the account signs out does not come back for the next account', async () => {
    const kv = memoryKv();
    let release: () => void = () => {};
    const slow = { ...kv, setItemAsync: (key: string, value: string) => new Promise<void>((resolve) => (release = () => resolve(void kv.items.set(key, value)))) };
    const reminders = await createReminders({ kv: slow, access: phone().access, now: () => now, report: jest.fn() });
    const choosing = reminders.setPhotoWeeks(2);
    await Promise.resolve();
    const leaving = reminders.forget();
    release();
    await choosing;
    await leaving;
    expect(reminders.current()).toEqual({ enabled: false, cue: '' });
    expect(kv.items.has('reminders.photoWeeks')).toBe(false);
  });

  test('a photo day read before a sign-out lands on nothing after it', async () => {
    const kv = memoryKv();
    const reminders = await createReminders({ kv, access: phone().access, now: () => now, report: jest.fn() });
    await reminders.forget();
    await reminders.keepPhotoLast('2026-11-16', -1);
    expect(kv.items.has('reminders.photoLast')).toBe(false);
  });
});
