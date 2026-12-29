/**
 * ADR-120 #1-#3 (K-1320, K-1321): every reminder opens its own place; the training reminder learns the time from the sessions and does not
 * ring on a day a session is already done.
 */
import { notificationParams as P } from '@/notifications/params';
import { destinationOf, opensOf } from '@/notifications/openOnTap';
import { type PlanInput, type Schedule, planReminders } from '@/notifications/plan';
import { createReminders } from '@/notifications/reminders';
import { learnTraining, learnWeighIns } from '@/notifications/trainingRhythm';

const schedule: Schedule = { trainingDays: ['MONDAY', 'THURSDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' };
const monday = new Date(2026, 9, 5, 10, 0); // a Monday, local time
const base: PlanInput = { schedule, cue: null, lastOpened: monday, now: monday, muted: false, mutedUntil: null, restUntil: null, firstCall: 'weekly' };
const training = (input: PlanInput) => planReminders(input).filter((r) => r.kind === 'training');

describe('every reminder opens its own place (ADR-120 #1)', () => {
  test('training the Train tab, the check-in morning the check-in, the quiet week and the walk Today', () => {
    const plan = planReminders({ ...base, walkNudge: { day: '2026-10-05', remaining: 5000, body: 'Gym and back' } });
    const opens = (kind: string) => plan.filter((r) => r.kind === kind).map((r) => r.opens);
    expect(new Set(opens('training').map((o) => JSON.stringify(o)))).toEqual(new Set([JSON.stringify({ pathname: '/train' })]));
    expect(opens('check_in')).toEqual([{ pathname: '/check-in' }]);
    expect(opens('quiet')).toEqual([{ pathname: '/' }]);
    expect(opens('walk')).toEqual([{ pathname: '/' }]); // K1 (K-1591): was '/walk', the page is gone (ADR-286 #4)
  });

  test('a tap follows only a place of ours; a place without a slot goes there with no params', () => {
    for (const pathname of ['/train', '/check-in', '/', '/walk', '/weigh-in'] as const) {
      expect(opensOf({ opens: { pathname } })).toEqual({ pathname });
      // K1 (K-1589, ADR-286): the check-in's reminder went to /check-in; the questions and the answer are one screen now.
      expect(destinationOf({ pathname })).toEqual({ pathname: pathname === '/check-in' ? '/weekly-update' : pathname });
    }
    for (const data of [{ opens: { pathname: '/settings' } }, { opens: { pathname: '/train', slot: 'LUNCH' } }, { opens: { pathname: '/meal' } }]) expect(opensOf(data)).toBeNull();
  });
});

describe('a session done today: no training reminder today (ADR-120 #2)', () => {
  test('not trained yet: today by date, and the same weekday the weeks after by date, never as a weekly trigger', () => {
    const plan = training({ ...base, training: { day: '2026-10-05', trainedToday: false, minute: null, sessions: 0 } });
    const dated = plan.filter((r) => 'at' in r.when).map((r) => (r.when as { at: Date }).at);
    expect(dated[0]).toEqual(new Date(2026, 9, 5, 17, 30));
    expect(dated).toEqual(Array.from({ length: Math.floor(P.planDaysAhead / 7) + 1 }, (_, i) => new Date(2026, 9, 5 + 7 * i, 17, 30)));
    // Thursday stays weekly (1 = Sunday → 5 = Thursday); Monday is never a weekly trigger.
    expect(plan.filter((r) => !('at' in r.when)).map((r) => r.when)).toEqual([{ weekday: 5, hour: 17, minute: 30 }]);
  });

  test('trained today: nothing today, the weeks after as before', () => {
    const plan = training({ ...base, training: { day: '2026-10-05', trainedToday: true, minute: null, sessions: 1 } });
    const dated = plan.filter((r) => 'at' in r.when).map((r) => (r.when as { at: Date }).at);
    expect(dated.some((at) => at.getDate() === 5 && at.getMonth() === 9)).toBe(false);
    expect(dated[0]).toEqual(new Date(2026, 9, 12, 17, 30));
  });

  test('what was trained another day says nothing about today', () => {
    const plan = training({ ...base, training: { day: '2026-10-04', trainedToday: true, minute: null, sessions: 1 } });
    expect(plan.some((r) => 'at' in r.when && r.when.at.getTime() === new Date(2026, 9, 5, 17, 30).getTime())).toBe(true);
  });
});

describe('the training time is learned from the sessions (ADR-120 #3)', () => {
  const at = (daysAgo: number, hour: number, minute = 0) => new Date(2026, 9, 5 - daysAgo, hour, minute).toISOString();
  const workout = (startedAt: string, ended = true) => ({ startedAt, ...(ended ? { endedAt: startedAt } : {}) });

  test('the median start of the finished sessions in the window, once there are enough of them', () => {
    const rhythm = learnTraining([workout(at(1, 7, 0)), workout(at(3, 7, 10)), workout(at(5, 7, 40)), workout(at(6, 20, 0), false)], monday);
    expect(rhythm).toEqual({ day: '2026-10-05', trainedToday: false, minute: 7 * 60 + 10, sessions: 3 });
    expect(P.trainingRhythmMinSessions).toBe(3);
    const few = learnTraining([workout(at(1, 7, 0)), workout(at(3, 7, 10))], monday);
    expect(few.minute).toBeNull();
  });

  test('the learned time is said to the nearest few minutes, not to the minute (18:07 reads as 18:05)', () => {
    expect(P.rhythmRoundMinutes).toBe(5);
    expect(learnTraining([workout(at(1, 18, 7)), workout(at(2, 18, 6)), workout(at(3, 18, 8))], monday).minute).toBe(18 * 60 + 5);
    expect(learnWeighIns([{ measuredAt: at(1, 6, 58) }, { measuredAt: at(2, 6, 59) }, { measuredAt: at(3, 7, 1) }], monday).minute).toBe(7 * 60);
  });

  test('older than the window counts for nothing; a session today says trained today', () => {
    const old = [1, 2, 3].map((d) => workout(at(P.trainingRhythmWindowDays + d, 7)));
    expect(learnTraining(old, monday)).toEqual({ day: '2026-10-05', trainedToday: false, minute: null, sessions: 0 });
    expect(learnTraining([workout(at(0, 8))], monday).trainedToday).toBe(true);
  });

  test('a learned time moves the reminder; none learned, the profile time; neither, the default', () => {
    const learned = training({ ...base, training: { day: '2026-10-05', trainedToday: false, minute: 7 * 60 + 10, sessions: 3 } });
    expect(learned.find((r) => !('at' in r.when))?.when).toEqual({ weekday: 5, hour: 6, minute: 40 });
    const profile = training({ ...base, schedule: { ...schedule, usualTrainingTime: '12:00' }, training: { day: '2026-10-05', trainedToday: false, minute: null, sessions: 1 } });
    expect(profile.find((r) => !('at' in r.when))?.when).toEqual({ weekday: 5, hour: 11, minute: 30 });
    expect(training(base).find((r) => !('at' in r.when))?.when).toEqual({ weekday: 5, hour: 17, minute: 30 });
  });
});

describe('a session begun marks today trained at once, without waiting for Today to be read again (ADR-120 #2)', () => {
  test('the learned time stays; today\'s reminder leaves the phone', async () => {
    const items = new Map<string, string>();
    const kv = {
      getItemAsync: async (key: string) => items.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void items.set(key, value),
      removeItemAsync: async (key: string) => void items.delete(key),
    };
    let scheduled: { id: string; kind: string }[] = [];
    const reminders = await createReminders({
      kv,
      access: {
        permission: async () => ({ granted: true, canAskAgain: true }),
        request: async () => ({ granted: true, canAskAgain: true }),
        replace: async (plan) => void (scheduled = plan),
        clear: async () => void (scheduled = []),
      },
      now: () => monday,
      report: jest.fn(),
    });
    await reminders.keepSchedule(schedule);
    await reminders.turnOn();
    await reminders.keepTrainingRhythm({ day: '2026-10-05', trainedToday: false, minute: 19 * 60, sessions: 3 });
    expect(scheduled.map((r) => r.id)).toContain('training-2026-10-05');

    await reminders.sessionBegun();

    expect(scheduled.map((r) => r.id)).not.toContain('training-2026-10-05');
    expect(JSON.parse(items.get('reminders.training') ?? 'null')).toEqual({ day: '2026-10-05', trainedToday: true, minute: 19 * 60, sessions: 3 });
  });
});

describe('the weigh-in time is learned from the scale (ADR-120 #5)', () => {
  const at = (daysAgo: number, hour: number, minute = 0) => ({ measuredAt: new Date(2026, 9, 5 - daysAgo, hour, minute).toISOString() });

  test('the median time of the weigh-ins in the window, once there are enough; a weigh-in today says weighed today', () => {
    expect(learnWeighIns([at(1, 6, 40), at(2, 6, 50), at(4, 7, 30)], monday)).toEqual({ day: '2026-10-05', weighedToday: false, minute: 6 * 60 + 50, logs: 3 });
    expect(P.weighInRhythmMinLogs).toBe(3);
    expect(learnWeighIns([at(1, 6, 40), at(2, 6, 50)], monday).minute).toBeNull();
    expect(learnWeighIns([at(0, 7)], monday).weighedToday).toBe(true);
    expect(learnWeighIns([1, 2, 3].map((d) => at(P.weighInRhythmWindowDays + d, 7)), monday).logs).toBe(0);
  });
});
