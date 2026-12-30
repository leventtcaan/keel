/**
 * The health data consent withdrawn in the app (K-1591): the server deletes the height, the sex, the birth year and the activity in
 * the same go and keeps the basics, so `GET /v1/profile` is a 404 from then on (ADR-287). The real services run here over a server
 * that keeps that rule. Without a restart, no screen may say something broke, nobody is sent back to the first question, and what
 * the basics hold (the units, the weekly update's day, the choice of program) is still read and changed. Given again, the four
 * questions are asked again.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CheckInDaySheet from '@/app/check-in-day';
import TodayScreen from '@/app/(tabs)/index';
import TrainScreen from '@/app/(tabs)/train';
import WeighInsScreen from '@/app/weigh-ins';
import type { components } from '@/api/schema';
import { createApiClient } from '@/api/client';
import { t } from '@/copy';
import { type AppServices, createAppServices } from '@/services/appServices';
import { SettingsContents } from '@/settings/SettingsContents';
import { WeekSection } from '@/settings/WeekSection';
import { YouSection } from '@/settings/YouSection';
import { ThemeProvider } from '@/theme/theme';
import { loadTodayParts } from '@/today/todayWorkout';

import { nodeSqlite } from './support/nodeSqlite';
import { BASE, memoryKv } from './support/profileServer';
import { WithSaved } from './support/saved';

type Schemas = components['schemas'];

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
const mockBack = jest.fn();
let mockFocus: (() => void)[] = [];
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), back: () => mockBack() },
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockFocus.push(effect);
      effect();
    }, [effect]);
  },
}));
let mockServices: AppServices & Record<string, unknown>;
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => mockServices.units.current(),
  useAppearance: () => 'system',
  useLanguage: () => 'system',
  useRestChoice: () => mockServices.restPreference.current(),
}));
jest.mock('@/widgets/homeWidgets', () => ({ homeWidgets: { show: () => {}, clear: () => {} } }));

const BASICS: Schemas['ProfileBasics'] = {
  goal: 'LOSE_FAT',
  experience: 'Y1_3',
  programChoice: 'BRING_MY_OWN',
  schedule: { trainingDays: ['MONDAY', 'THURSDAY'], checkInDay: 'THURSDAY', timeZone: 'Europe/Istanbul' },
  units: 'METRIC',
};
const BODY = { sex: 'FEMALE', heightCm: 168, birthYear: 1994, activityLevel: 'LOW_ACTIVE' } as const;
const PROGRAM = { id: 'p1', source: 'GENERATED', days: [{ id: 'a', nameKey: 'programDays.upper_a.name', weekday: 'MONDAY', exercises: [] }], week: [] };

/** The server's rules on the consent and the profile (ProfileController, ConsentGate, DecisionService). */
function accountServer() {
  let basics = BASICS;
  let body: typeof BODY | null = BODY;
  let granted = true;
  const wrote: { path: string; body: unknown }[] = [];
  const json = (status: number, value?: unknown) =>
    new Response(value === undefined ? null : JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
  const no = (status: number, code: string) => json(status, { code, message: 'x' });
  const fetch = async (request: Request): Promise<Response> => {
    const path = new URL(request.url).pathname;
    if (request.method === 'DELETE' && path === '/v1/consents/HEALTH_DATA') {
      granted = false;
      body = null;
      return json(200, { kind: 'HEALTH_DATA', status: 'WITHDRAWN' });
    }
    if (request.method === 'PUT') {
      const sent = (await request.json()) as typeof BASICS & typeof BODY;
      wrote.push({ path, body: sent });
      const { sex, heightCm, birthYear, activityLevel, ...rest } = sent;
      if (path === '/v1/profile') {
        if (sex === undefined || heightCm === undefined || birthYear === undefined) return no(400, 'VALIDATION_FAILED');
        body = { sex, heightCm, birthYear, activityLevel };
        basics = rest;
        return json(200, { ...basics, ...body });
      }
      basics = rest;
      return json(200, basics);
    }
    if (path === '/v1/profile') return body === null ? no(404, 'NOT_FOUND') : json(200, { ...basics, ...body });
    if (path === '/v1/profile/basics') return json(200, basics);
    if (path === '/v1/program') return json(200, PROGRAM);
    if (path === '/v1/workouts' || path === '/v1/exercises' || path === '/v1/custom-exercises') return json(200, []);
    if (/^\/v1\/(consistency|decisions|check-ins|weigh-ins|targets|days|starting-target|meals)/.test(path)) {
      if (!granted) return no(403, 'CONSENT_REQUIRED');
      return body === null ? no(409, 'CONFLICT') : no(404, 'NOT_FOUND');
    }
    return no(404, 'NOT_FOUND');
  };
  return { fetch, wrote, grant: () => (granted = true) };
}

let server: ReturnType<typeof accountServer>;
let kv: ReturnType<typeof memoryKv>;
/** Signed in with a whole profile, everything read once, as the app stands before the withdrawal. */
beforeEach(async () => {
  mockFocus = [];
  mockBack.mockClear();
  server = accountServer();
  kv = memoryKv();
  let session: unknown = null;
  const services = await createAppServices({
    baseUrl: BASE,
    storage: { load: async () => session as never, save: async (s) => void (session = s), clear: async () => void (session = null) },
    db: nodeSqlite(),
    fetch: server.fetch,
    report: () => {},
    kv,
    locale: 'en-GB',
  });
  mockServices = Object.assign(services, { syncHealth: async () => ({ weighIns: 0, stepsToday: null }) }) as typeof mockServices;
  await services.session.signIn({ accessToken: 'a', refreshToken: 'r', accessTokenExpiresAt: '2099-01-01T00:00:00Z' });
  await services.profile.refresh();
  await services.consents.remember('HEALTH_DATA', 'GRANTED');
});

async function show(page: React.ReactNode) {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>{page}</WithSaved>
    </ThemeProvider>,
  );
  await settled();
}
const settled = () => act(async () => new Promise((resolve) => setTimeout(resolve, 30)));
const withdraw = async () => {
  await act(async () => mockServices.withdrawHealthData());
  await act(async () => mockFocus.forEach((run) => run())); // each screen comes into view again
  await settled();
};
const BROKEN = ['today.failed', 'settings.training.unread', 'settings.training.none', 'settings.profile.unread', 'weighIns.unread'];
const saysNothingBroke = () => {
  for (const key of BROKEN) expect([key, screen.queryAllByText(new RegExp(`^${t(key).replace(/[.?]/g, '\\$&')}`)).length]).toEqual([key, 0]);
};
const row = () => screen.queryByRole('button', { name: t('finishProfile.row') });

describe('right after the withdrawal, the app still open', () => {
  test('nobody is sent back to the first question, now or at the next start', async () => {
    expect(mockServices.profile.current()).toBe('done');
    await withdraw();
    await mockServices.profile.refresh();
    expect(mockServices.profile.current()).toBe('done');
  });

  test('Today shows nothing broken and asks nothing about the body', async () => {
    await show(<TodayScreen />);
    await withdraw();
    saysNothingBroke();
    expect(row()).toBeNull();
    expect(screen.getByRole('button', { name: t('thisWeek.settings') })).toBeOnTheScreen(); // the way to the export and the account
  });

  test('the Workout tab shows the program, nothing broken', async () => {
    await show(<TrainScreen />);
    await withdraw();
    saysNothingBroke();
    expect(screen.getAllByText(/^Upper \/ Lower/).length).toBeGreaterThan(0);
  });

  test('Your weigh-ins say they need the consent, not that they could not be read', async () => {
    await show(<WeighInsScreen />);
    await withdraw();
    saysNothingBroke();
  });

  test("Settings: its chapters and Your week still name the update's day, and You has nothing broken", async () => {
    await show(
      <>
        <SettingsContents />
        <WeekSection />
        <YouSection granted={false} />
      </>,
    );
    await withdraw();
    saysNothingBroke();
    expect(screen.getByText(new RegExp(t('settings.section.checkIn', { day: 'Thursday' })))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /Weekly update day, Thursday/ })).toBeOnTheScreen();
  });

  test("the sex kept for the muscle map's figure goes from the phone too", async () => {
    expect(kv.items.get('profile.figure')).toBe('female');
    await withdraw();
    expect(kv.items.has('profile.figure')).toBe(false);
    expect(await mockServices.bodyFigure()).toBe('male'); // the default one, as for an account that never said
  });

  test('withdrawn on another phone: the sex goes at the next read of the profile', async () => {
    await createApiClient({ baseUrl: BASE, accessToken: async () => 'a', fetch: server.fetch }).DELETE('/v1/consents/{kind}', {
      params: { path: { kind: 'HEALTH_DATA' }, query: { confirmDataDeletion: true } },
    });
    await mockServices.profile.refresh();
    await settled();
    expect(kv.items.has('profile.figure')).toBe(false);
  });
});

describe('what the basics hold is still changed', () => {
  test('the units are kept with the account, not on this phone alone', async () => {
    await withdraw();
    expect(await mockServices.units.set('IMPERIAL')).toBe('profile');
    expect(server.wrote).toEqual([{ path: '/v1/profile/basics', body: { ...BASICS, units: 'IMPERIAL' } }]);
    expect(mockServices.units.current()).toBe('IMPERIAL');
  });

  test('and read from there', async () => {
    await withdraw();
    await mockServices.units.set('IMPERIAL');
    await mockServices.units.keepOnPhone('METRIC'); // what an older phone still thinks
    await mockServices.units.refresh();
    expect(mockServices.units.current()).toBe('IMPERIAL');
  });

  test("the weekly update's day: the page opens on it, saves it and closes", async () => {
    await withdraw();
    await show(<CheckInDaySheet />);
    saysNothingBroke();
    await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.SUNDAY') }));
    await fireEvent.press(screen.getByRole('button', { name: t('settings.profile.save') }));
    await settled();
    expect(server.wrote).toEqual([{ path: '/v1/profile/basics', body: { ...BASICS, schedule: { ...BASICS.schedule, checkInDay: 'SUNDAY' } } }]);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('a whole profile is still written whole: nothing about the body is lost to a change of day', async () => {
    await show(<CheckInDaySheet />);
    await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.SUNDAY') }));
    await fireEvent.press(screen.getByRole('button', { name: t('settings.profile.save') }));
    await settled();
    expect(server.wrote).toEqual([{ path: '/v1/profile', body: { ...BASICS, ...BODY, schedule: { ...BASICS.schedule, checkInDay: 'SUNDAY' } } }]);
  });

  test("Today's card still knows the update's day and that this person only logs", async () => {
    await withdraw();
    expect(await loadTodayParts(mockServices.api, { done: null, withMoves: false, skipped: true, noProgram: true })).toMatchObject({ checkInDay: 'THURSDAY', logsOnly: true });
  });
});

test('the consent given again: the questions are asked again, on Today and in Settings › You', async () => {
  await show(<TodayScreen />);
  await withdraw();
  server.grant();
  await mockServices.consents.remember('HEALTH_DATA', 'GRANTED');
  await act(async () => mockFocus.forEach((run) => run()));
  await settled();
  expect(row()).toBeOnTheScreen();
  saysNothingBroke();
  await screen.unmount();
  await show(<YouSection granted />);
  expect(row()).toBeOnTheScreen();
});
