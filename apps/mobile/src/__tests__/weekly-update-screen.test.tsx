/**
 * The weekly update (K-1589, ADR-286): one screen for what was two, the week's questions and its answer. The old number, the new
 * one and why, together; "Keep my current plan" puts the plan back and can itself be taken back. The engine decides and the server
 * says every number (U1); the screen writes them.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

import { WithSaved, banner, undoButton } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const CALORIES: Schemas['DecisionChange'] = { what: 'CALORIES', before: { targetKcal: 2050 }, after: { targetKcal: 1900 } };
const KEPT: Schemas['DecisionChange'] = { ...CALORIES, inForce: { targetKcal: 2050 } };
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
const steady = decision({
  action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
  copyKey: 'decision.continue.toward_goal',
  reasons: [{ rule: 'toward_goal', source: { tag: 'LITERATURE' }, facts: { kgPerWeek: -0.4, weeks: 3 } }],
  application: { state: 'NOT_NEEDED' },
  declinable: false,
  changes: [],
});
const TRAINING: Schemas['Question'] = {
  kind: 'TRAINING',
  format: 'CHOICE',
  choices: ['IMPROVING', 'STABLE'],
  copyKey: 'checkIn.question.training',
  reasonCopyKey: 'checkIn.reason.training',
} as Schemas['Question'];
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
const refocus = () => act(async () => [...new Set(mockFocus)].forEach((effect) => effect()));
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
const number = () => screen.getByTestId('update-number');
const spoken = () =>
  t('callScreen.changes.spoken', { what: t('callScreen.changes.label.CALORIES'), from: t('callScreen.changes.kcal', { kcal: '2,050' }), to: t('callScreen.changes.kcal', { kcal: '1,900' }) });

describe('the number, and why', () => {
  test('a plan that was kept: the new number is a suggestion, never "now", and gives the weight to the number in force', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({ application: { state: 'DECLINED' }, changes: [{ what: 'CALORIES', before: { targetKcal: 2050 }, after: { targetKcal: 1900 }, inForce: { targetKcal: 2050 } }] }),
    );
    await show();
    const label = number().props.accessibilityLabel as string;
    expect(label).toBe(t('weeklyUpdate.suggested', { what: t('callScreen.changes.label.CALORIES'), value: t('callScreen.changes.kcal', { kcal: '1,900' }) }));
    const ink = (text: string) => (StyleSheet.flatten(screen.getByText(text).props.style) as { color: string }).color;
    expect(ink('2,050')).toBe(palettes.light.text);
    expect(ink('1,900 kcal')).toBe(palettes.light.muted);
  });

  test('the old number, the new one and one reason are on the one screen, with the weight they rest on', async () => {
    await show();
    expect(within(number()).getByText('2,050')).toBeOnTheScreen();
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
    expect(number().props.accessibilityLabel).toBe(spoken());
    expect(screen.getByRole('header', { name: t('weeklyUpdate.why') })).toBeOnTheScreen();
    expect(screen.getByText(t('decision.ruleShort.not_toward_goal', { kgPerWeek: '-0.1 kg', weeks: 3 }))).toBeOnTheScreen();
    expect(screen.queryByText(t('decision.ruleShort.cut_step', { kcal: '150' }))).toBeNull(); // one sentence
    expect(screen.getByTestId('update-weeks').props.accessibilityLabel).toBe(t('weeklyUpdate.weeksSpoken', { first: '84.2 kg', firstDate: 'Dec 13', latest: '84.0 kg', latestDate: 'Dec 27' }));
    expect(screen.getByText(t('weeklyUpdate.foot', { level: t('callScreen.level.HIGH'), date: 'Mon, Jan 4' }))).toBeOnTheScreen();
  });

  test('what else moved is under the number, not beside it', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ changes: [{ what: 'STEPS', before: { stepsPerDay: 7000 }, after: { stepsPerDay: 8000 } }, CALORIES] }));
    await show();
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
    const also = within(screen.getByTestId('update-also'));
    expect(also.getByText(t('callScreen.changes.steps', { steps: '8,000' }))).toBeOnTheScreen();
    expect(also.queryByText('1,900 kcal')).toBeNull();
  });

  test('a first target has no old number, and none is made up', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ changes: [{ ...CALORIES, before: {} }] }));
    await show();
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
    expect(screen.queryByTestId('update-old')).toBeNull();
  });

  test('nothing to change: the plan stays, with what was read, and only one way on', async () => {
    mockAnswers['/v1/decisions/current'] = ok(steady);
    await show();
    expect(screen.getByRole('header', { name: t('weeklyUpdate.keepPlan') })).toBeOnTheScreen();
    expect(screen.queryByTestId('update-number')).toBeNull();
    expect(screen.getByText(t('decision.ruleShort.toward_goal', { kgPerWeek: '-0.4 kg', weeks: 3 }))).toBeOnTheScreen();
    expect(button(t('weeklyUpdate.keep'))).toBeNull();
    await press(t('weeklyUpdate.done'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('a call on the safety net says no reason and cannot be turned down (U13)', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ safety: true, declinable: false }));
    await show();
    expect(screen.queryByText(/a week over/)).toBeNull();
    expect(button(t('weeklyUpdate.keep'))).toBeNull();
    expect(button(t('weeklyUpdate.done'))).toBeOnTheScreen();
  });

  test('not enough weigh-ins: how many are left, and the way to the scale', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'],
        copyKey: 'decision.no_decision_yet.data_insufficient',
        reasons: [{ rule: 'data_insufficient', source: { tag: 'EXPERIENCE' } }],
        application: { state: 'NOT_NEEDED' },
        declinable: false,
        changes: [],
      }),
    );
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 5, trendMinWeighIns: 7, trendReady: false });
    await show();
    expect(screen.getByRole('header', { name: t('decision.no_decision_yet.data_insufficient.title') })).toBeOnTheScreen();
    expect(screen.getByText(tp('callScreen.weighInsLeft', 2))).toBeOnTheScreen();
    expect(screen.getByText(t('weeklyUpdate.footWaiting', { date: 'Mon, Jan 4' }))).toBeOnTheScreen(); // no confidence in no answer
    await press(t('callScreen.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });
});

describe('turning it down, and taking that back', () => {
  test('"Keep my current plan" puts the plan back and says the number in force; "Use new plan" brings the new one', async () => {
    await show();
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, changes: [KEPT] }));
    await press(t('weeklyUpdate.keep'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/decline', { params: { path: { id: 'd1' } } });
    expect(mockBack).not.toHaveBeenCalled();
    expect(screen.getByText(t('weeklyUpdate.standing.keptAt', { value: '2,050 kcal' }))).toBeOnTheScreen();
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen(); // the update itself does not change (U2)
    expect(screen.getByText(t('weeklyUpdate.until', { date: 'Mon, Jan 4' }))).toBeOnTheScreen();

    await press(t('weeklyUpdate.use'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/apply', { params: { path: { id: 'd1' } } });
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('the banner after "Use new plan" can be undone, by keeping the current plan: that can be taken back too', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, changes: [KEPT] }));
    await show();
    await press(t('weeklyUpdate.use'));
    expect(screen.getByText(t('weeklyUpdate.inUse'))).toBeOnTheScreen();
    expect(screen.getByText(spoken())).toBeOnTheScreen();
    mockPOST.mockClear();
    await act(async () => fireEvent.press(undoButton()));
    expect(mockPOST.mock.calls.map(([path]) => path)).toEqual(['/v1/decisions/{id}/decline']); // never /undo: that one is for good
  });

  test('one already in the plan is only closed: nothing is sent', async () => {
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.inPlan'))).toBeOnTheScreen();
    await press(t('weeklyUpdate.done'));
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('one the plan has not taken yet: "Use new plan" applies it', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.pending'))).toBeOnTheScreen();
    await press(t('weeklyUpdate.use'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/apply', { params: { path: { id: 'd1' } } });
  });

  test('no connection: said, the plan stays as it was, and the button works again', async () => {
    mockPosts['/v1/decisions/{id}/decline'] = 'offline';
    await show();
    await press(t('weeklyUpdate.keep'));
    expect(screen.getByText(t('weeklyUpdate.problem.offline'))).toBeOnTheScreen();
    expect(screen.getByText(t('weeklyUpdate.standing.inPlan'))).toBeOnTheScreen();
    mockPosts = {};
    await press(t('weeklyUpdate.keep'));
    expect(screen.queryByText(t('weeklyUpdate.problem.offline'))).toBeNull();
  });

  test('past changing (409): it is read again and says so', async () => {
    mockPosts['/v1/decisions/{id}/decline'] = refused(409, 'CONFLICT');
    await show();
    mockAnswers['/v1/decisions/current'] = ok(decision({ declinable: false }));
    await press(t('weeklyUpdate.keep'));
    expect(screen.getByText(t('weeklyUpdate.problem.past'))).toBeOnTheScreen();
    expect(button(t('weeklyUpdate.keep'))).toBeNull();
  });

  test('two quick taps send once', async () => {
    await show();
    const keep = screen.getByRole('button', { name: t('weeklyUpdate.keep') });
    await act(async () => {
      void fireEvent.press(keep);
      void fireEvent.press(keep);
    });
    expect(mockPOST).toHaveBeenCalledTimes(1);
  });
});

describe('the questions, on the same screen', () => {
  const asking = () => {
    mockAnswers['/v1/check-ins/current'] = ok(week({ answered: false, questions: [TRAINING] }));
    mockAnswers['/v1/decisions/current'] = refused(404, 'NOT_FOUND');
  };
  const answered = () => {
    mockAnswers['/v1/check-ins/current'] = ok(week());
    mockAnswers['/v1/decisions/current'] = ok(decision());
  };

  test('answered, the same screen shows the number; it is in the plan already, so "Done" closes it and nothing more is sent', async () => {
    asking();
    await show();
    expect(screen.getByText(t('checkIn.question.training'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.see') })).toBeDisabled();
    await press(t('checkIn.choice.training.stable'));
    answered();
    await press(t('weeklyUpdate.see'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/check-ins/current/answers', { body: expect.objectContaining({ weekOf: '2026-12-28', answers: [{ kind: 'TRAINING', choice: 'STABLE' }] }) });
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
    mockPOST.mockClear();
    // K1 (K-1589): was "Use new plan". The server put it in the plan with the answers (ADR-077 #3), and the screen says so.
    expect(screen.getByText(t('weeklyUpdate.standing.inPlan'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('weeklyUpdate.use') })).toBeNull();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.keep') })).toBeOnTheScreen();
    await press(t('weeklyUpdate.done'));
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('no question needed: one tap, and the waist stays optional', async () => {
    asking();
    mockAnswers['/v1/check-ins/current'] = ok(week({ answered: false }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.nothingToAsk'))).toBeOnTheScreen();
    answered();
    await press(t('weeklyUpdate.see'));
    expect(mockQueue.record).not.toHaveBeenCalled();
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
  });

  test('a waist typed is on the server before the answers', async () => {
    asking();
    mockAnswers['/v1/check-ins/current'] = ok(week({ answered: false }));
    await show();
    await fireEvent.changeText(screen.getByLabelText(t('checkIn.screen.waist.centimetres')), '84');
    const order: string[] = [];
    mockQueue.drain.mockImplementationOnce(async () => void order.push('waist'));
    mockPOST.mockImplementationOnce(async () => (order.push('answers'), ok(decision())));
    await press(t('weeklyUpdate.see'));
    expect(mockQueue.record).toHaveBeenCalledWith(expect.objectContaining({ kind: 'waist', body: expect.objectContaining({ cm: 84 }) }));
    expect(order).toEqual(['waist', 'answers']);
  });

  test('the week moved while it was open (409): the new questions, said so, with the old answers gone', async () => {
    asking();
    mockPosts['/v1/check-ins/current/answers'] = refused(409, 'CONFLICT');
    await show();
    await press(t('checkIn.choice.training.stable'));
    mockAnswers['/v1/check-ins/current'] = ok(week({ weekOf: '2027-01-04', answered: false, questions: [TRAINING] }));
    await press(t('weeklyUpdate.see'));
    expect(screen.getByText(t('weeklyUpdate.moved'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.see') })).toBeDisabled();
  });

  test('no connection keeps the answers for another try', async () => {
    asking();
    mockPosts['/v1/check-ins/current/answers'] = 'offline';
    await show();
    await press(t('checkIn.choice.training.stable'));
    await press(t('weeklyUpdate.see'));
    expect(screen.getByText(t('checkIn.screen.sendFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.see') })).toBeEnabled();
  });
});

describe('when there is no update to show', () => {
  test('before the first week has ended', async () => {
    mockAnswers = {};
    await show();
    expect(screen.getByText(t('weeklyUpdate.notYet'))).toBeOnTheScreen();
  });

  test('without the health data consent: said, with the way to it', async () => {
    mockAnswers = { '/v1/check-ins/current': refused(403, 'CONSENT_REQUIRED'), '/v1/decisions/current': refused(403, 'CONSENT_REQUIRED') };
    await show();
    expect(screen.getByText(t('today.consent.body'))).toBeOnTheScreen();
    expect(button(t('today.consent.open'))).toBeOnTheScreen();
  });

  test('offline: another try reads it', async () => {
    const was = mockAnswers;
    mockAnswers = { '/v1/check-ins/current': 'offline', '/v1/decisions/current': 'offline' };
    await show();
    mockAnswers = was;
    await press(t('weeklyUpdate.retry'));
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
  });
});

describe('without a subscription', () => {
  const LOCKED = { id: 'd1', madeOn: '2026-12-28', weekOf: '2026-12-28', nextCallOn: '2027-01-04', locked: true };
  beforeEach(() => void (mockAnswers['/v1/decisions/current'] = ok(LOCKED)));

  test('ready is all it says: no number, no reason, one way to the plans on this week', async () => {
    await show();
    expect(screen.getByRole('header', { name: t('weeklyUpdate.locked.title') })).toBeOnTheScreen();
    expect(screen.queryByTestId('update-number')).toBeNull();
    expect(screen.queryByText(t('weeklyUpdate.why'))).toBeNull();
    await press(t('subscription.seePlans'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { week: '2026-12-28' } });
  });

  test("the store's own trial is on the button", async () => {
    mockTrial = { count: 2, unit: 'week' };
    await show();
    await refocus();
    expect(button(t('lockedCall.tryFree', { trial: t('subscription.trialSpan.week', { count: 2 }) }))).toBeOnTheScreen();
  });

  test('back from the plans with a subscription, the number is there', async () => {
    await show();
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await refocus();
    await act(async () => {});
    expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
  });
});

test('a past update opens read only: its numbers, where it stands, and nothing to press', async () => {
  mockParams = { id: 'd0' };
  mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd0' }));
  await show();
  expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}', { params: { path: { id: 'd0' } } });
  expect(mockGET.mock.calls.map(([path]) => path)).not.toContain('/v1/check-ins/current');
  expect(within(number()).getByText('1,900 kcal')).toBeOnTheScreen();
  expect(screen.getByText(t('weeklyUpdate.standing.used'))).toBeOnTheScreen();
  for (const name of ['use', 'keep', 'done']) expect(button(t(`weeklyUpdate.${name}`))).toBeNull();
  expect(banner()).toBeNull();
});
