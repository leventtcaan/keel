/**
 * The health data consent given after onboarding went on without it (K-1591): the account holds the basics alone, so the server has no
 * height, birth year, sex or activity to count with. Today, Settings › You and the weekly update say what is missing and open the
 * questions onboarding asks; the answers go out as the whole profile. It is never worded as a connection that failed.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import TodayScreen from '@/app/(tabs)/index';
import FinishProfileScreen from '@/app/finish-profile';
import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { YouSection } from '@/settings/YouSection';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code }, response: new Response(null, { status }) });

const BASICS: Schemas['ProfileBasics'] = {
  goal: 'BUILD_MUSCLE',
  experience: 'Y1_3',
  programChoice: 'BUILD_ONE_FOR_ME',
  schedule: { trainingDays: ['MONDAY', 'THURSDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' },
  units: 'METRIC',
};
const FULL: Schemas['Profile'] = { ...BASICS, sex: 'FEMALE', heightCm: 168, birthYear: 1994, activityLevel: 'LOW_ACTIVE' };
/** What the server answers an account with the consent and the basics alone. */
const NO_PROFILE = refused(409, 'CONFLICT');

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockRedirect = jest.fn();
/** What the screen shown runs each time it is come back to. */
let mockFocus: (() => void)[] = [];
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to), navigate: (to: unknown) => mockPush(to), back: () => mockBack() },
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockFocus.push(effect);
      effect();
    }, [effect]);
  },
}));
let mockGranted = true;
const mockServices = {
  legalNotice: { waits: () => false, settle: async () => {}, forget: async () => {} }, // the texts' change (legal-notice.test.tsx)
  api: { GET: mockGET },
  syncHealth: jest.fn(async () => ({ weighIns: 0, stepsToday: null })),
  queue: { record: jest.fn(async (_item: unknown) => {}), drain: jest.fn(async () => {}) },
  report: jest.fn(),
  reminders: { keepRestUntil: async () => {}, keepFirstCall: async () => {}, keepWeighInWeek: async () => {}, era: () => 0 },
  state: { keep: async () => {} },
  opens: { previous: async () => null },
  workoutRecords: async () => [],
  training: { keptProgram: async () => null },
  consents: { granted: async () => mockGranted },
  profile: { save: jest.fn(async (_profile: unknown) => {}) },
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
jest.mock('@/widgets/homeWidgets', () => ({ homeWidgets: { show: () => {}, clear: () => {} } }));

beforeEach(() => {
  jest.clearAllMocks();
  mockServices.profile.save.mockImplementation(async () => {});
  mockGranted = true;
  mockFocus = [];
  mockAnswers = {
    '/v1/profile/basics': ok(BASICS),
    '/v1/consistency': NO_PROFILE,
    '/v1/days/{day}/budget': NO_PROFILE,
    '/v1/check-ins/current': NO_PROFILE,
    '/v1/weigh-ins/summary': ok({ weighInCount: 1, trendMinWeighIns: 4, trendReady: false }),
  };
});

async function show(page: React.ReactNode) {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>{page}</WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
const row = () => screen.queryByRole('button', { name: t('finishProfile.row') });
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};

describe('Today', () => {
  test('says what is missing and opens the questions; no word about the connection', async () => {
    await show(<TodayScreen />);
    await waitFor(() => expect(row()).toBeOnTheScreen());
    expect(screen.queryByText(t('today.failed'))).toBeNull();
    await press(t('finishProfile.row'));
    expect(mockPush).toHaveBeenCalledWith('/finish-profile');
  });

  test('without the consent nothing about the body is asked', async () => {
    const consent = refused(403, 'CONSENT_REQUIRED');
    mockAnswers = { ...mockAnswers, '/v1/consistency': consent, '/v1/days/{day}/budget': consent, '/v1/check-ins/current': consent };
    await show(<TodayScreen />);
    await waitFor(() => expect(screen.getByText(t('screens.today.title'))).toBeOnTheScreen());
    expect(row()).toBeNull();
  });

  test('a read that did fail still says so, beside the row', async () => {
    mockAnswers['/v1/program'] = 'offline';
    await show(<TodayScreen />);
    await waitFor(() => expect(row()).toBeOnTheScreen());
    expect(screen.getByText(t('today.failed'))).toBeOnTheScreen();
  });
});

describe('Settings › You', () => {
  test('the one row in place of five empty ones', async () => {
    await show(<YouSection granted />);
    expect(row()).toBeOnTheScreen();
    expect(screen.queryByText(t('settings.profile.unread'))).toBeNull();
    expect(screen.queryByText(t('settings.profile.height'))).toBeNull();
    await press(t('finishProfile.row'));
    expect(mockPush).toHaveBeenCalledWith('/finish-profile');
  });

  test('without the consent: no row, and nothing that says it could not load', async () => {
    await show(<YouSection granted={false} />);
    expect(row()).toBeNull();
    expect(screen.queryByText(t('settings.profile.unread'))).toBeNull();
    expect(screen.queryByText(t('settings.profile.height'))).toBeNull();
  });

  test('a whole profile: its five rows, as before', async () => {
    mockAnswers['/v1/profile'] = ok(FULL);
    await show(<YouSection granted />);
    expect(row()).toBeNull();
    for (const key of ['goal', 'height', 'activity', 'born', 'sex']) expect(screen.getByText(t(`settings.profile.${key}`))).toBeOnTheScreen();
  });
});

test('the weekly update says what it needs and opens the questions', async () => {
  await show(<WeeklyUpdateScreen />);
  expect(screen.getByText(t('finishProfile.update'))).toBeOnTheScreen();
  expect(screen.queryByText(t('weeklyUpdate.failed'))).toBeNull();
  await press(t('finishProfile.row'));
  expect(mockPush).toHaveBeenCalledWith('/finish-profile');
});

test('back from the questions, the weekly update is read again: it asks for nothing already given', async () => {
  await show(<WeeklyUpdateScreen />);
  expect(screen.getByText(t('finishProfile.update'))).toBeOnTheScreen();
  mockAnswers['/v1/check-ins/current'] = refused(404, 'NOT_FOUND');
  await act(async () => mockFocus.at(-1)!());
  expect(await screen.findByText(t('weeklyUpdate.notYet'))).toBeOnTheScreen();
  expect(row()).toBeNull();
});

describe('the questions', () => {
  /** A wheel turned one row, as VoiceOver turns it; what it stands on now. */
  const turn = async (label: string): Promise<number> => {
    const wheel = () => screen.getByLabelText(label);
    await act(async () => wheel().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    return Number.parseFloat(wheel().props.accessibilityValue.text);
  };
  /** Everything but the weight; the profile it makes. */
  const answerAll = async (): Promise<Schemas['Profile']> => {
    const heightCm = await turn(t('onboarding.about.height'));
    const birthYear = await turn(t('onboarding.about.born'));
    await fireEvent.press(screen.getByRole('button', { name: t('onboarding.about.female') }));
    await fireEvent.press(screen.getByRole('radio', { name: t('onboarding.activity.LOW_ACTIVE') }));
    return { ...FULL, heightCm, birthYear };
  };

  test('height, birth year, sex and activity; saved as the whole profile, the rest as the server holds it', async () => {
    await show(<FinishProfileScreen />);
    expect(screen.queryByText(t('onboarding.about.weight'))).toBeNull(); // a weigh-in is there already
    expect(screen.getByRole('button', { name: t('settings.profile.save') })).toBeDisabled();
    const whole = await answerAll();
    await press(t('settings.profile.save'));
    expect(mockServices.profile.save).toHaveBeenCalledWith(whole);
    expect(mockServices.queue.record).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('with no weigh-in yet the weight is asked too, and kept as the first one', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 0, trendMinWeighIns: 4, trendReady: false });
    await show(<FinishProfileScreen />);
    const whole = await answerAll();
    expect(screen.getByRole('button', { name: t('settings.profile.save') })).toBeDisabled();
    const kg = await turn(t('onboarding.about.weight'));
    await press(t('settings.profile.save'));
    expect(mockServices.profile.save).toHaveBeenCalledWith(whole);
    expect(mockServices.queue.record).toHaveBeenCalledWith({ kind: 'weighIn', body: expect.objectContaining({ kg, source: 'MANUAL' }) });
  }, 20_000); // the weight's wheel is a few hundred rows

  test('not saved: said on the page, the answers still there', async () => {
    mockServices.profile.save.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoConnection' }));
    await show(<FinishProfileScreen />);
    await answerAll();
    await press(t('settings.profile.save'));
    expect(screen.getByText(t('settings.profile.noConnection'))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('settings.profile.save') })).toBeEnabled();
  });

  test('a link there without the consent asks nothing', async () => {
    mockGranted = false;
    await show(<FinishProfileScreen />);
    expect(mockRedirect).toHaveBeenCalledWith('/settings');
    expect(screen.queryByText(t('onboarding.about.height'))).toBeNull();
  });

  test('nor with a whole profile', async () => {
    mockAnswers['/v1/profile'] = ok(FULL);
    await show(<FinishProfileScreen />);
    expect(mockRedirect).toHaveBeenCalledWith('/settings');
  });
});
