/**
 * The rules the old call card was tested for, on the screen that took its place (K-1591, ADR-286): a call on the safety net gives no
 * reason away, only a change can be used, and what did not go through says so and can be tried again. The screen itself:
 * weekly-update-screen.test.tsx.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const CALORIES: Schemas['DecisionChange'] = { what: 'CALORIES', before: { targetKcal: 2050 }, after: { targetKcal: 1900 } };
const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-28',
  action: { type: 'ADJUST_CALORIES' } as Schemas['Decision']['action'],
  reasons: [
    { rule: 'not_toward_goal', source: { tag: 'LITERATURE' }, facts: { kgPerWeek: -0.1, weeks: 3 } },
    { rule: 'cut_step', source: { tag: 'EXPERIENCE' }, facts: { kcal: 150 } },
  ],
  confidence: 'HIGH',
  nextReview: '2027-01-11',
  nextCallOn: '2027-01-04',
  copyKey: 'decision.adjust_calories.not_toward_goal',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [CALORIES],
  ...extra,
});
const week = (extra: Partial<Schemas['CheckIn']> = {}): Schemas['CheckIn'] => ({ weekOf: '2026-12-28', questions: [], answered: true, ...extra });
const BASIS = {
  phase: 'CUT',
  answers: {},
  weeks: [
    { ends: '2026-12-13', kg: 84.2 },
    { ends: '2026-12-20', kg: 84.1 },
    { ends: '2026-12-27', kg: 84.0 },
  ],
};

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockPosts: Record<string, Answer | 'offline'> = {};
const mockPOST = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockPosts[path] ?? ok({});
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockBack = jest.fn();
const mockPush = jest.fn();
let mockParams: { id?: string } = {};
let mockFocus: (() => void)[] = [];
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (to: unknown) => mockPush(to) },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => void mockFocus.push(effect),
}));
jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
const mockQueue = { record: jest.fn(async (_item: unknown) => {}), drain: jest.fn(async () => {}) };
const mockServices = {
  api: { GET: mockGET, POST: mockPOST },
  report: jest.fn(),
  queue: mockQueue,
  syncHealth: jest.fn(async () => ({ weighIns: 0, stepsToday: null })),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
let mockTrial: { count: number; unit: 'week' } | null = null;
jest.mock('@/subscription/paywall', () => ({ trialOnOffer: async () => mockTrial }));

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus = [];
  mockParams = {};
  mockTrial = null;
  mockPosts = {};
  mockAnswers = { '/v1/check-ins/current': ok(week()), '/v1/decisions/current': ok(decision()), '/v1/decisions/{id}/basis': ok(BASIS) };
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <WeeklyUpdateScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
// The screen's first render loads and compiles what it draws. Paid once here, under its own budget, as today-screen.test.tsx does.
beforeAll(async () => {
  mockAnswers = { '/v1/check-ins/current': ok(week()), '/v1/decisions/current': ok(decision()), '/v1/decisions/{id}/basis': ok(BASIS) };
  await show();
  await screen.unmount();
}, 30_000);
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const button = (name: string) => screen.queryByRole('button', { name });

/** Everything drawn, words and labels, for what must never be there. */
const allText = () => JSON.stringify(screen.toJSON());
const use = () => button(t('weeklyUpdate.use'));

describe('a call on the safety net says nothing of why (ADR-028 #24, U13)', () => {
  test.each(['PENDING', 'APPLIED'] as const)('%s: no word of a hard stop or a cycle, on the screen or to a screen reader', async (state) => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        action: { type: 'CHANGE_PHASE' } as Schemas['Decision']['action'],
        copyKey: 'decision.change_phase.low_energy_safety',
        reasons: [{ rule: 'low_energy_safety', source: { tag: 'LITERATURE' } }],
        safety: true,
        declinable: false,
        application: { state },
      }),
    );
    await show();
    expect(allText()).not.toMatch(/hard.?stop|cycle|period|menstrua|amenorr/i);
    // Used like any change while it is not in the plan.
    if (state === 'PENDING') expect(use()).toBeOnTheScreen();
  });
});

describe('what each kind of call can be pressed for', () => {
  test.each([
    ['decision.stop_load_increase.plateau', 'STOP_LOAD_INCREASE'],
    ['decision.deload.long_stagnation', 'DELOAD'],
    ['decision.mini_cut.appetite_gone', 'MINI_CUT'],
  ])('a training or phase call not in the plan yet (%s) is a change too: used from here', async (copyKey, type) => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ copyKey, action: { type } as Schemas['Decision']['action'], application: { state: 'PENDING' }, changes: [] }));
    await show();
    expect(screen.getByRole('header', { name: t(`${copyKey}.title`) })).toBeOnTheScreen();
    expect(use()).toBeOnTheScreen();
  });

  test('advice that changes nothing says its own words, with nothing to use or to turn down', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        action: { type: 'FIX_ADHERENCE' } as Schemas['Decision']['action'],
        copyKey: 'decision.fix_adherence.adherence_low',
        reasons: [],
        application: { state: 'NOT_NEEDED' },
        declinable: false,
        changes: [],
      }),
    );
    await show();
    expect(screen.getByRole('header', { name: t('decision.fix_adherence.adherence_low.title') })).toBeOnTheScreen();
    expect(use()).toBeNull();
    expect(button(t('weeklyUpdate.keep'))).toBeNull();
  });

  test("the engine's \"not yet\" is said in its own words, the cycle check's too, with nothing to use (U3)", async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'],
        copyKey: 'decision.no_decision_yet.cycle_check_needed',
        reasons: [],
        application: { state: 'NOT_NEEDED' },
        declinable: false,
        changes: [],
      }),
    );
    await show();
    expect(screen.getByRole('header', { name: t('decision.no_decision_yet.cycle_check_needed.title') })).toBeOnTheScreen();
    expect(use()).toBeNull();
  });

  test('undone: the plan is back as it was, and nothing to use again', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'UNDONE' }, declinable: false }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.undone'))).toBeOnTheScreen();
    expect(use()).toBeNull();
  });
});

describe('"Use new plan" that did not go through', () => {
  beforeEach(() => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
  });

  test.each([500, 503, 403])('refused for another reason (%i): something went wrong on our side, not "past"; the button stays', async (status) => {
    mockPosts['/v1/decisions/{id}/apply'] = refused(status, status === 403 ? 'CONSENT_REQUIRED' : 'INTERNAL');
    await show();
    await press(t('weeklyUpdate.use'));
    expect(screen.getByText(t('weeklyUpdate.problem.failed'))).toBeOnTheScreen();
    expect(use()).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  test('no connection: said, nothing is closed, and the next try goes through', async () => {
    mockPosts['/v1/decisions/{id}/apply'] = 'offline';
    await show();
    await press(t('weeklyUpdate.use'));
    expect(screen.getByText(t('weeklyUpdate.problem.offline'))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
    mockPosts = {};
    await press(t('weeklyUpdate.use'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('two taps at once use it once', async () => {
    await show();
    const once = screen.getByRole('button', { name: t('weeklyUpdate.use') });
    await act(async () => {
      void fireEvent.press(once);
      void fireEvent.press(once);
    });
    expect(mockPOST).toHaveBeenCalledTimes(1);
  });
});
