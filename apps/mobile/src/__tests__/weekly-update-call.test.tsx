/**
 * What the weekly update says of each kind of decision (K-978, K-1589): who may change it, what it moves, how many weigh-ins are still
 * needed, the waist it waits for, a past one. A decision that is not in the plan is never said to be, and what changes is said aloud too.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';
import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-28',
  action: { type: 'STOP_LOAD_INCREASE' } as Schemas['Decision']['action'],
  reasons: [
    { rule: 'plateau', source: { tag: 'EXPERIENCE' } },
    { rule: 'toward_goal', source: { tag: 'LITERATURE' } },
    { rule: 'energy_floor', source: { tag: 'PRODUCT' } },
  ],
  confidence: 'MEDIUM',
  nextReview: '2027-01-11',
  nextCallOn: '2027-01-04',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockPost: Answer | 'offline' = ok({});
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockPost === 'offline') throw new TypeError('Network request failed');
  return mockPost;
});
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockDismiss = jest.fn();
let mockParams: { id?: string; from?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (to: unknown) => mockPush(to), dismissTo: (to: string) => mockDismiss(to) },
  useLocalSearchParams: () => mockParams,
  // The screen coming back into focus (from the plans): the test runs every effect handed over in the last render.
  useFocusEffect: (effect: () => void) => {
    mockFocus.push(effect);
  },
}));
let mockFocus: (() => void)[] = [];
const refocus = () => [...new Set(mockFocus)].forEach((effect) => effect());
const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
const mockServices = { api: { GET: mockGET, POST: mockPOST }, report: jest.fn(), syncHealth: async () => ({ weighIns: 0, stepsToday: null }) };
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeEach(() => {
  mockFocus = [];
  jest.clearAllMocks();
  mockParams = {};
  mockUnits = 'METRIC';
  mockPost = ok({});
  mockAnswers = { '/v1/decisions/current': ok(decision()) };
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
beforeAll(async () => {
  mockAnswers = { '/v1/decisions/current': ok(decision()) };
  await show();
  await screen.unmount();
}, 30_000);
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};

describe("this week's call", () => {

  test('one the person kept off the plan is not pressed on them (U2): "Done" leads, "Use new plan" stays the second way', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, declinable: false }));
    await show();
    const p = palettes.light;
    expect(screen.getByRole('button', { name: t('weeklyUpdate.done') })).toHaveStyle({ backgroundColor: p.cta });
    expect(screen.getByRole('button', { name: t('weeklyUpdate.use') })).not.toHaveStyle({ backgroundColor: p.cta });
  });


  test('one not in the plan yet says so; it is never read as in the plan', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.pending'))).toBeOnTheScreen();
    expect(screen.queryByText(t('weeklyUpdate.standing.inPlan'))).toBeNull();
  });


  test('a week with no training (K-1031): no call this week, its reason, the next call dated by the server, and nothing that asks for an answer', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        copyKey: 'decision.no_decision_yet.no_training_this_week',
        action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'],
        reasons: [{ rule: 'no_training_this_week', source: { tag: 'EXPERIENCE' } }],
        declinable: false,
        application: { state: 'NOT_NEEDED' },
      }),
    );
    await show();
    expect(screen.getByText(t('decision.no_decision_yet.no_training_this_week.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.ruleShort.no_training_this_week'))).toBeOnTheScreen();
    expect(screen.getByText(t('weeklyUpdate.footWaiting', { date: 'Mon, Jan 4' }))).toBeOnTheScreen(); // dated, with no confidence
    // Nothing on it says a question or a log is awaited: the check-in is done, the next one is dated.
    const words = [t('decision.no_decision_yet.no_training_this_week.title'), t('decision.no_decision_yet.no_training_this_week.body')].join(' ');
    expect(words).not.toMatch(/answer|question|log |and the call follows/i);
  });

  test('the plan kept: where it stands now is said aloud too (VoiceOver, K-815), once, and not when the update opens', async () => {
    await show();
    expect(said).not.toHaveBeenCalled();
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, declinable: false }));
    await press(t('weeklyUpdate.keep'));
    expect(said.mock.calls).toEqual([[t('weeklyUpdate.standing.kept')]]);
  });


  test('without a subscription: the way to the plans', async () => {
    mockAnswers['/v1/decisions/current'] = refused(403, 'ENTITLEMENT_REQUIRED');
    await show();
    expect(screen.getByText(t('weeklyUpdate.locked.line'))).toBeOnTheScreen();
    await press(t('subscription.seePlans'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  describe('a call not unlocked (ADR-091 Ek 1, K-1202)', () => {
    const LOCKED: Schemas['LockedDecision'] = { id: 'd9', madeOn: '2026-12-28', weekOf: '2026-12-28', nextCallOn: '2027-01-04', locked: true };

    test('a call that is not locked is not read again on focus', async () => {
      mockAnswers['/v1/decisions/current'] = ok(decision());
      await show();
      const reads = mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length;
      await act(async () => refocus());
      expect(mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length).toBe(reads);
    });

    test('a past locked call opened from Progress says the same', async () => {
      mockParams = { id: 'd9' };
      mockAnswers['/v1/decisions/{id}'] = ok(LOCKED);
      await show();
      expect(screen.getByText(t('weeklyUpdate.locked.title'))).toBeOnTheScreen();
      expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}', { params: { path: { id: 'd9' } } });
    });

  });

});

describe('what the call changes, and why in a line (K-978 part 2)', () => {
  const calories = (extra: Partial<Schemas['Decision']> = {}) =>
    decision({
      copyKey: 'decision.adjust_calories.not_toward_goal',
      action: { type: 'ADJUST_CALORIES', kcalPerDay: -250 } as Schemas['Decision']['action'],
      reasons: [
        { rule: 'not_toward_goal', source: { tag: 'EXPERIENCE' }, facts: { kgPerWeek: -0.1, weeks: 3 } },
        { rule: 'cut_step', source: { tag: 'LITERATURE' }, facts: { kcal: 250 } },
        { rule: 'energy_floor', source: { tag: 'PRODUCT' } },
      ],
      changes: [{ what: 'CALORIES', before: { targetKcal: 2100 }, after: { targetKcal: 1850 } }],
      ...extra,
    });

  test('the changes, old to new, one line each; VoiceOver hears them as one sentence', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    expect(screen.getByText('Calories')).toBeOnTheScreen();
    expect(screen.getByText('2,100')).toBeOnTheScreen();
    expect(screen.getByText('1,850 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calories: was 2,100 kcal, now 1,850 kcal')).toBeOnTheScreen();
  });

  test('no target was in force: a new target, no number before it', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories({ changes: [{ what: 'CALORIES', before: {}, after: { targetKcal: 1850 } }] }));
    await show();
    expect(screen.getByText('Calories, new')).toBeOnTheScreen();
    expect(screen.getByText('1,850 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calories, new: 1,850 kcal')).toBeOnTheScreen();
  });

  test('not applied yet (pending) or a call that moves no target: no changes section', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories({ application: { state: 'PENDING' }, changes: [] }));
    await show();
    expect(screen.queryByTestId('update-number')).toBeNull();
    expect(screen.queryByTestId('update-also')).toBeNull();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.use') })).toBeOnTheScreen();
  });

  test("the pace in the user's units: pounds on a pound screen, never a kilogram", async () => {
    mockUnits = 'IMPERIAL';
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    // K1 (K-1511): was "... not toward your goal.". The rule also covers a flat trend, so "needs more"; K-1589: two plain sentences.
    expect(screen.getByText('Weight moved -0.2 lb a week over 3 weeks. Your goal needs more.')).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/ kg a week/);
  });

  test('a call kept before its numbers were: the longer sentence, no number made up', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories({ reasons: [{ rule: 'not_toward_goal', source: { tag: 'EXPERIENCE' } }] }));
    await show();
    expect(screen.getByText(t('decision.rule.not_toward_goal'))).toBeOnTheScreen();
  });

  test("the call that closes the first week: when food and weight start, in the second reason's place", async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        copyKey: 'decision.continue.first_week_on_track',
        action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
        reasons: [
          { rule: 'first_week_on_track', source: { tag: 'EXPERIENCE' }, facts: { done: 2, planned: 3 } },
          { rule: 'energy_floor', source: { tag: 'PRODUCT' } },
        ],
        application: { state: 'NOT_NEEDED' },
        declinable: false,
        observationDays: 14,
      }),
    );
    await show();
    expect(screen.getByText('2 of 3 sessions happened. The plan stays.')).toBeOnTheScreen();
    expect(screen.getByText('Calories hold until day 14 while your scale is read.')).toBeOnTheScreen();
    expect(screen.queryByText(t('decision.ruleShort.energy_floor'))).toBeNull();
  });

  describe('"Hold the weight" on a move (K-1009, user test 8 Oct)', () => {
    const bench = (extra: Partial<Schemas['DecisionChange']> = {}): Schemas['DecisionChange'] => ({
      what: 'MOVE',
      exerciseId: 'bench_press',
      held: true,
      before: { target: { loadKg: 72.5, reps: 9 } },
      after: { target: { loadKg: 72.5, reps: 8 } },
      ...extra,
    });

    test('the move and the target the load is held to; the old target is not struck through, so it does not read as a drop', async () => {
      mockAnswers['/v1/decisions/current'] = ok(decision({ changes: [bench()] }));
      await show();
      expect(screen.getByText('Bench press, load held')).toBeOnTheScreen();
      expect(screen.getByText('72.5 kg × 8')).toBeOnTheScreen();
      expect(screen.queryByText(/× 9/)).toBeNull();
      expect(screen.getByLabelText('Bench press, load held: 72.5 kg × 8')).toBeOnTheScreen();
    });

    test("the target in the user's units", async () => {
      mockUnits = 'IMPERIAL';
      mockAnswers['/v1/decisions/current'] = ok(decision({ changes: [bench()] }));
      await show();
      expect(screen.getByText(/lb × 8$/)).toBeOnTheScreen();
      expect(JSON.stringify(screen.toJSON())).not.toMatch(/72\.5 kg/);
    });

  });

  test('a call without observationDays says nothing of waiting', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    expect(screen.queryByText(/Calories hold until day/)).toBeNull();
  });

  test("the safety call: its phase change shown, and no way to keep the current plan", async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        copyKey: 'decision.change_phase.low_energy_safety',
        action: { type: 'CHANGE_PHASE', to: 'BULK' } as Schemas['Decision']['action'],
        safety: true,
        declinable: false,
        reasons: [{ rule: 'low_energy_safety', source: { tag: 'LITERATURE' }, facts: { kcal: 250 } }],
        changes: [{ what: 'PHASE', before: { phase: 'CUT' }, after: { phase: 'BULK' } }],
      }),
    );
    await show();
    expect(screen.getByText('Phase')).toBeOnTheScreen();
    expect(screen.getByText('Cutting')).toBeOnTheScreen();
    expect(screen.getByText('Building')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('weeklyUpdate.keep') })).toBeNull();
    expect(screen.queryByText(/250/)).toBeNull(); // no reason said, so none of its numbers
    expect(screen.getByRole('button', { name: t('weeklyUpdate.done') })).toBeOnTheScreen();
  });

  test('a past call shows the same changes, read only', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(calories({ id: 'd0' }));
    await show();
    expect(screen.getByText('1,850 kcal')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('weeklyUpdate.keep') })).toBeNull();
  });
});

describe('a past call (Progress › Calls)', () => {
  test('an applied one says it was applied, not that it is in this week\'s plan; the way back is the system header\'s, none of its own', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd0' }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.used'))).toBeOnTheScreen();
    expect(screen.queryByText(t('weeklyUpdate.standing.inPlan'))).toBeNull();
    expect(screen.queryByRole('button', { name: /^(‹ )?(Back|This week|Progress)$/ })).toBeNull();
  });

});

describe('Wait for more weigh-ins (K-1045, T-9)', () => {
  const wait = (extra: Partial<Schemas['Decision']> = {}) =>
    decision({
      copyKey: 'decision.no_decision_yet.data_insufficient',
      action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'],
      reasons: [{ rule: 'data_insufficient', source: { tag: 'EXPERIENCE' } }],
      declinable: false,
      application: { state: 'NOT_NEEDED' },
      ...extra,
    });
  const summary = (weighInCount: number, over: Partial<Schemas['WeighInSummary']> = {}) => ({ weighInCount, trendMinWeighIns: 7, trendReady: false, ...over });

  beforeEach(() => {
    mockAnswers['/v1/decisions/current'] = ok(wait());
    mockAnswers['/v1/weigh-ins/summary'] = ok(summary(2));
  });

  test('says how many weigh-ins are still needed, from the count Progress uses (weighInCount of trendMinWeighIns)', async () => {
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins/summary');
    expect(screen.getByText(t('callScreen.weighInsLeft.other', { count: 5 }))).toBeOnTheScreen();
  });

  test('one left is said in the singular', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = ok(summary(6));
    await show();
    expect(screen.getByText(t('callScreen.weighInsLeft.one'))).toBeOnTheScreen();
  });

  test('"Weigh in" is the one primary button and opens the weigh-in; "Done" only leaves', async () => {
    await show();
    const p = palettes.light;
    expect(screen.getByRole('button', { name: t('callScreen.weighIn') })).toHaveStyle({ backgroundColor: p.cta });
    expect(screen.getByRole('button', { name: t('weeklyUpdate.done') })).not.toHaveStyle({ backgroundColor: p.cta });
    await press(t('callScreen.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
    await press(t('weeklyUpdate.done'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('the count cannot be read (offline, no consent): no number is made up, and Weigh in is still the way', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = 'offline';
    await show();
    expect(screen.queryByText(/more weigh-in/)).toBeNull();
    expect(screen.getByRole('button', { name: t('callScreen.weighIn') })).toBeOnTheScreen();
  });

  test('the trend already ready (a call read a moment ago): no count left to say', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = ok(summary(9, { trendReady: true }));
    await show();
    expect(screen.queryByText(/more weigh-in/)).toBeNull();
  });

  test('the call keeps its U3 words: its label and line, no confidence, the next call dated', async () => {
    await show();
    expect(screen.getByText(t('decision.no_decision_yet.data_insufficient.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('weeklyUpdate.footWaiting', { date: 'Mon, Jan 4' }))).toBeOnTheScreen(); // dated, with no confidence
  });

  test('another reason to wait does not send the user to the scale', async () => {
    mockAnswers['/v1/decisions/current'] = ok(wait({ copyKey: 'decision.no_decision_yet.window_not_full' }));
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.weighIn') })).toBeNull();
    expect(mockGET).not.toHaveBeenCalledWith('/v1/weigh-ins/summary');
    expect(screen.getByRole('button', { name: t('weeklyUpdate.done') })).toHaveStyle({ backgroundColor: palettes.light.cta });
  });

  test('a past call, read only, offers nothing and asks nothing: it is not the user\'s count now', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(wait({ id: 'd0' }));
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.weighIn') })).toBeNull();
    expect(mockGET).not.toHaveBeenCalledWith('/v1/weigh-ins/summary');
  });
});

// K-1272 (ADR-098 #4): a woman in a fat-loss cut whose call waits for a body shape read is asked for her waist, the one way
// to give it; the call that waits for anything else asks nothing of the kind, and a past call opened read only offers nothing.
describe('the wait for a waist (K-1272)', () => {
  const needsWaist = (extra: Partial<Schemas['Decision']> = {}) =>
    decision({
      copyKey: 'decision.no_decision_yet.fat_estimate_needed',
      action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'],
      reasons: [{ rule: 'fat_estimate_needed', source: { tag: 'LITERATURE' } }],
      declinable: false,
      application: { state: 'NOT_NEEDED' },
      ...extra,
    });

  test('the wait says why and offers "Add your waist", which opens the waist screen', async () => {
    mockAnswers['/v1/decisions/current'] = ok(needsWaist());
    await show();
    expect(screen.getByText(t('decision.no_decision_yet.fat_estimate_needed.title'))).toBeOnTheScreen();
    await press(t('callScreen.addWaist'));
    expect(mockPush).toHaveBeenCalledWith('/waist');
  });

  test('no body fat figure is on the screen (U4)', async () => {
    mockAnswers['/v1/decisions/current'] = ok(needsWaist());
    await show();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/%|body fat|fat percent/i);
  });

  test('another wait does not ask for the waist', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      needsWaist({ copyKey: 'decision.no_decision_yet.window_not_full', reasons: [{ rule: 'window_not_full', source: { tag: 'EXPERIENCE' } }] }),
    );
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.addWaist') })).toBeNull();
  });

  test('a past call opened read only offers nothing', async () => {
    mockParams = { id: 'd9' };
    mockAnswers['/v1/decisions/{id}'] = ok(needsWaist({ id: 'd9' }));
    await show();
    expect(screen.getByText(t('decision.no_decision_yet.fat_estimate_needed.title'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('callScreen.addWaist') })).toBeNull();
  });
});

describe('what a call that changes nothing read (K-1278, ADR-098 #5)', () => {
  const keeps = (extra: Partial<Schemas['Decision']> = {}) =>
    decision({
      action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
      copyKey: 'decision.continue.toward_goal',
      reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' } }],
      changes: [],
      ...extra,
    });

  test("one line with the server's sessions, weigh-ins and pace", async () => {
    mockAnswers['/v1/decisions/current'] = ok(keeps({ evidence: { sessionsDone: 8, sessionsPlanned: 8, weighIns: 9, kgPerWeek: -0.3, weeks: 3 } }));
    await show();
    expect(screen.getByText('8/8 sessions, 9 weigh-ins, -0.3 kg a week')).toBeOnTheScreen();
  });

  test('a call the server kept no numbers for has no line', async () => {
    mockAnswers['/v1/decisions/current'] = ok(keeps());
    await show();
    expect(screen.queryByText(/ sessions, /)).toBeNull();
  });

  test('a call that changes the plan has none: it says what changes and why', async () => {
    mockAnswers['/v1/decisions/current'] = ok(keeps({ action: { type: 'ADJUST_CALORIES' } as Schemas['Decision']['action'], evidence: { sessionsDone: 8, sessionsPlanned: 8, weighIns: 9 } }));
    await show();
    expect(screen.queryByText(/ sessions, /)).toBeNull();
  });
});

describe('counted as seen (ADR-230 #3)', () => {
  const seen = () => mockTrack.mock.calls.filter(([name]) => name === 'CALL_VIEWED');

  test('one that moves the plan: once, with "changed"', async () => {
    await show();
    expect(seen()).toEqual([['CALL_VIEWED', { changed: true }]]);
  });

  test('one that changes nothing: with changed false', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({ action: { type: 'CONTINUE' } as Schemas['Decision']['action'], application: { state: 'NOT_NEEDED' }, declinable: false, copyKey: 'decision.continue.on_track', changes: [] }),
    );
    await show();
    expect(seen()).toEqual([['CALL_VIEWED', { changed: false }]]);
  });

  test('a past one, read only: not counted', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd0' }));
    await show();
    expect(screen.getByText(t('weeklyUpdate.standing.used'))).toBeOnTheScreen();
    expect(seen()).toEqual([]);
  });
});
