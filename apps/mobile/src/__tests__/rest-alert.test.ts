/**
 * The rest timer in the background (K-411): when a rest starts, the phone is told to say "rest's up" once the band's
 * lower end has passed (G1 K-49) — so the user who locked the phone still hears it. Only where iOS allows notifications
 * (it is never asked for mid-set); a new set moves it, the end of the session takes it away.
 */
import { t } from '@/copy';
import { type AlertAccess, REST_ID, REST_SOON_ID, REST_SOUNDS, createRestAlert } from '@/train/restAlert';
import { workoutParams } from '@/train/params';
import { restText } from '@/train/session';

function phone(granted = true) {
  const alerts = new Map<string, { at: Date; title: string; body: string; sound?: string }>();
  const access: AlertAccess = {
    permission: async () => ({ granted, canAskAgain: !granted }),
    alertAt: async (id, at, title, body, sound) => void alerts.set(id, { at, title, body, ...(sound === undefined ? {} : { sound }) }),
    cancel: async (id) => void alerts.delete(id),
  };
  return { access, alerts };
}

const since = new Date(2026, 9, 2, 18, 0, 0).getTime();

test("a rest that starts: one alert at the band's lower end, in the copy's words", async () => {
  const { access, alerts } = phone();
  await createRestAlert({ access, report: jest.fn() }).start(since);
  expect([...alerts.values()]).toEqual([
    {
      at: new Date(since + workoutParams.restSecondsMin * 1000),
      title: t('workout.rest.alert.title'),
      body: t('workout.rest.alert.body', { min: restText(workoutParams.restSecondsMin) }),
    },
  ]);
});

test('a new rest moves it: still one alert, at the new time', async () => {
  const { access, alerts } = phone();
  const rest = createRestAlert({ access, report: jest.fn() });
  await rest.start(since);
  await rest.start(since + 90_000);
  expect([...alerts.values()].map((a) => a.at)).toEqual([new Date(since + 90_000 + workoutParams.restSecondsMin * 1000)]);
});

test('stopping takes it away', async () => {
  const { access, alerts } = phone();
  const rest = createRestAlert({ access, report: jest.fn() });
  await rest.start(since);
  await rest.stop();
  expect(alerts.size).toBe(0);
});

test('iOS has not allowed notifications: nothing is set (and AlertAccess has no way to ask mid-set)', async () => {
  const { access, alerts } = phone(false);
  await createRestAlert({ access, report: jest.fn() }).start(since);
  expect(alerts.size).toBe(0);
});

test('a phone that fails is reported by name; the set is not held up', async () => {
  const { access } = phone();
  access.alertAt = async () => {
    throw Object.assign(new Error('no'), { name: 'AlertFailed' });
  };
  const report = jest.fn();
  await expect(createRestAlert({ access, report }).start(since)).resolves.toBeUndefined();
  expect(report).toHaveBeenCalledWith({ name: 'AlertFailed' });
});

test('its id is not a reminder\'s: rebuilding the reminders never takes the rest alert away (ADR-036)', async () => {
  const { access, alerts } = phone();
  await createRestAlert({ access, report: jest.fn() }).start(since);
  expect([...alerts.keys()].every((id) => !id.startsWith('reminder:'))).toBe(true);
});

test('stopped while a start is still asking iOS: the late start sets nothing', async () => {
  const { access, alerts } = phone();
  let answer = () => {};
  access.permission = () => new Promise((resolve) => (answer = () => resolve({ granted: true, canAskAgain: false })));
  const rest = createRestAlert({ access, report: jest.fn() });
  const starting = rest.start(since);
  await rest.stop();
  answer();
  await starting;
  expect(alerts.size).toBe(0);
});

// K-1371 (ADR-170 #2): the rest's sound on, two notifications with tones of their own; off, the one at the end as before.
describe("the rest's sound (K-1371)", () => {
  const low = workoutParams.restSecondsMin;
  const warn = workoutParams.restWarnSeconds;

  test('on: a tone rest_warn_seconds before the end and another at the end, each its own file', async () => {
    const { access, alerts } = phone();
    await createRestAlert({ access, report: jest.fn(), sound: () => true, now: () => since }).start(since);
    expect(alerts.get(REST_SOON_ID)).toEqual({
      at: new Date(since + (low - warn) * 1000),
      title: t('workout.rest.alert.soonTitle', { seconds: warn }),
      body: t('workout.rest.alert.soonBody'),
      sound: REST_SOUNDS.soon,
    });
    expect(alerts.get(REST_ID)).toMatchObject({ at: new Date(since + low * 1000), sound: REST_SOUNDS.end });
  });

  test('off: only the one at the end, with the system sound (as before)', async () => {
    const { access, alerts } = phone();
    await createRestAlert({ access, report: jest.fn(), sound: () => false, now: () => since }).start(since);
    expect([...alerts.keys()]).toEqual([REST_ID]);
    expect(alerts.get(REST_ID)?.sound).toBeUndefined();
  });

  test('a rest no longer than the warning has no warning, only the end', async () => {
    const { access, alerts } = phone();
    await createRestAlert({ access, report: jest.fn(), sound: () => true, now: () => since }).start(since, warn);
    expect([...alerts.keys()]).toEqual([REST_ID]);
  });

  test('turned off between two rests: the next rest leaves no warning behind', async () => {
    const { access, alerts } = phone();
    let on = true;
    const rest = createRestAlert({ access, report: jest.fn(), sound: () => on, now: () => since });
    await rest.start(since);
    on = false;
    await rest.start(since + 200_000);
    expect([...alerts.keys()]).toEqual([REST_ID]);
  });

  test('stopping takes both away', async () => {
    const { access, alerts } = phone();
    const rest = createRestAlert({ access, report: jest.fn(), sound: () => true, now: () => since });
    await rest.start(since);
    await rest.stop();
    expect(alerts.size).toBe(0);
  });

  // Review of K-1371: the rest made shorter late, its warning already past; and a warning that fails.
  test('a warning already past is not set; the end is', async () => {
    const { access, alerts } = phone();
    const late = since + (low - warn + 5) * 1000;
    await createRestAlert({ access, report: jest.fn(), sound: () => true, now: () => late }).start(since);
    expect([...alerts.keys()]).toEqual([REST_ID]);
  });

  test('a warning the phone refuses does not cost the rest its end', async () => {
    const { access, alerts } = phone();
    const set = access.alertAt;
    access.alertAt = async (id, ...rest) => {
      if (id === REST_SOON_ID) throw Object.assign(new Error('no'), { name: 'PastTrigger' });
      return set(id, ...rest);
    };
    const report = jest.fn();
    await createRestAlert({ access, report, sound: () => true, now: () => since }).start(since);
    expect(alerts.get(REST_ID)).toBeDefined();
    expect(report).toHaveBeenCalledWith({ name: 'PastTrigger' });
  });

  test('stopped while the end is being set: nothing of that rest stays', async () => {
    const { access, alerts } = phone();
    const set = access.alertAt;
    let release = () => {};
    access.alertAt = async (...args) => {
      await new Promise<void>((resolve) => (release = resolve));
      return set(...args);
    };
    const rest = createRestAlert({ access, report: jest.fn(), sound: () => true, now: () => since });
    const starting = rest.start(since);
    await new Promise((resolve) => setImmediate(resolve));
    const stopping = rest.stop();
    release();
    await starting;
    await stopping;
    expect(alerts.size).toBe(0);
  });
});
