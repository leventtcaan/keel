/**
 * The call screen (K-978, ADR-077 #3, prototype #call): one layer. Its label, its one line, the plan's state ("In this
 * week's plan"), two reasons each with its kind of source (U14), the confidence and the next call's date (U3's parts), Got
 * it, and the one second way: "Keep last week's plan" where the server allows it (never on a safety call, U13), "Use this
 * call" back. A past call opens on the same screen, read only. After a change the screen reads the call again: it shows
 * what changed, not a toast.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import CallScreen from '@/app/call';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';
import { WithSaved, banner, undoButton } from './support/saved';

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
  // The screen coming back into focus (from the plans): the test calls the last effect handed over.
  // The screen coming back into focus (from the plans): the test runs every effect handed over in the last render.
  useFocusEffect: (effect: () => void) => {
    mockFocus.push(effect);
  },
}));
let mockFocus: (() => void)[] = [];
const refocus = () => [...new Set(mockFocus)].forEach((effect) => effect());
const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
// The projection is off (its default, ADR-050): the call screen asks nothing of it.
const mockServices = { api: { GET: mockGET, POST: mockPOST }, report: jest.fn(), projectionSwitch: { on: () => false } };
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
        <CallScreen />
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
  test('its label, its one line, the plan\'s state, two reasons with their kind of source, confidence and the next call', async () => {
    await show();
    expect(screen.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('callScreen.inPlan'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.rule.plateau'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.rule.toward_goal'))).toBeOnTheScreen();
    expect(screen.queryByText(t('decision.rule.energy_floor'))).toBeNull(); // two, no more
    expect(screen.getByLabelText(t('today.call.source.EXPERIENCE'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('today.call.source.LITERATURE'))).toBeOnTheScreen();
    // The kind of source is a symbol with its full words for VoiceOver, not a line of text (U14, the word budget)
    expect(screen.queryByText(t('today.call.source.EXPERIENCE'))).toBeNull();
    expect(screen.queryByText(t('today.call.source.LITERATURE'))).toBeNull();
    expect(screen.getByText(t('callScreen.confidence', { level: t('callScreen.level.MEDIUM') }))).toBeOnTheScreen();
    expect(screen.getByText(t('callScreen.nextCall', { date: 'Mon, Jan 4' }))).toBeOnTheScreen();
    expect(screen.getByText('Mon, Dec 28')).toBeOnTheScreen(); // the day it was made
  });

  test('the call lines up with its sections, and a hairline sits over the buttons (ADR-260 #2)', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await show();
    // K1 (K-1511): was call-block with paddingHorizontal 0 (flush). The call is This week's hero now: a card with its own ground and
    // padding, as every section under it is a card (Panel).
    expect(screen.getByTestId('call-block')).toHaveStyle({ padding: tokens.space.lg, backgroundColor: palettes.light.accentSoft });
    expect(screen.getByTestId('call-dock')).toHaveStyle({ borderTopWidth: tokens.border.hairline });
  });

  test('"Got it" goes back to the week', async () => {
    await show();
    await press(t('callScreen.gotIt'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('"Keep last week\'s plan": the call stays on record, not applied; the screen says so, and "Use this call" brings it back', async () => {
    await show();
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, declinable: false }));
    await press(t('callScreen.keep'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/decline', { params: { path: { id: 'd1' } } });
    expect(screen.getByText(t('callScreen.notApplied'))).toBeOnTheScreen();
    expect(screen.queryByText(t('callScreen.inPlan'))).toBeNull();
    // The call itself does not change (U2): its label and line stay.
    expect(screen.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();

    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('callScreen.use'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/apply', { params: { path: { id: 'd1' } } });
    expect(screen.getByText(t('callScreen.inPlan'))).toBeOnTheScreen();
  });

  test('"Use this call" is not silent: the banner says the call is applied and what moved, and Undo takes the call back', async () => {
    await show();
    mockAnswers['/v1/decisions/current'] = ok(
      decision({ application: { state: 'DECLINED' }, declinable: false, changes: [{ what: 'CALORIES', before: { targetKcal: 2100 }, after: { targetKcal: 1850 }, inForce: { targetKcal: 2100 } }] }),
    );
    await press(t('callScreen.keep'));
    expect(banner()).toBeNull();
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('callScreen.use'));
    expect(screen.getByText(t('today.call.appliedLead'))).toBeOnTheScreen();
    expect(screen.getByText(t('callScreen.changes.spoken', { what: t('callScreen.changes.label.CALORIES'), from: t('callScreen.changes.kcal', { kcal: '2,100' }), to: t('callScreen.changes.kcal', { kcal: '1,850' }) }))).toBeOnTheScreen();
    await act(async () => fireEvent.press(undoButton()));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/undo', { params: { path: { id: 'd1' } } });
  });

  test('a call not applied yet (pending): "Use this call" is the one primary action, "Got it" only leaves (user test 10 Oct)', async () => {
    const p = palettes.light;
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' }, declinable: false }));
    await show();
    // ADR-070 Ek 2 #1: the primary button is the cta (black on light), no longer the turquoise accent.
    expect(screen.getByRole('button', { name: t('callScreen.use') })).toHaveStyle({ backgroundColor: p.cta });
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).not.toHaveStyle({ backgroundColor: p.cta });
  });

  test('a call the user kept off the plan (declined) is not pressed on them (U2): "Use this call" stays the second way, "Got it" the primary', async () => {
    const p = palettes.light;
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, declinable: false }));
    await show();
    expect(screen.getByRole('button', { name: t('callScreen.use') })).not.toHaveStyle({ backgroundColor: p.cta });
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).toHaveStyle({ backgroundColor: p.cta });
  });

  test('a call in the plan keeps "Got it" as its primary action', async () => {
    await show();
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).toHaveStyle({ backgroundColor: palettes.light.cta });
  });

  test('pending says it is not applied yet, in the foot where "In this week\'s plan" would be; it is not read as in the plan', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' }, declinable: true }));
    await show();
    expect(screen.getByText(t('callScreen.notAppliedYet'))).toBeOnTheScreen();
    expect(screen.queryByText(t('callScreen.inPlan'))).toBeNull();
  });

  test('a call resting on the safety net: no second way, and none of its reasons said (ADR-028 #24)', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        copyKey: 'decision.change_phase.low_energy_safety',
        action: { type: 'CHANGE_PHASE', to: 'BULK' } as Schemas['Decision']['action'],
        safety: true,
        declinable: false,
        reasons: [{ rule: 'low_energy_safety', source: { tag: 'LITERATURE' } }],
      }),
    );
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.keep') })).toBeNull();
    expect(screen.queryByText(t('decision.rule.low_energy_safety'))).toBeNull();
    expect(screen.getByText(t('today.call.source.LITERATURE'))).toBeOnTheScreen(); // no sentence: the kind of source in words
    // The mark beside it would say the same words again: VoiceOver reads them once, from the line.
    expect(screen.queryByLabelText(t('today.call.source.LITERATURE'))).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/hard.?stop|cycle|period|menstrua|amenorr/i);
  });

  test('not yet: no confidence to give', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({ copyKey: 'decision.no_decision_yet.window_not_full', action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'], declinable: false, application: { state: 'NOT_NEEDED' } }),
    );
    await show();
    expect(screen.queryByText(/^Confidence/)).toBeNull();
    expect(screen.queryByText(t('callScreen.inPlan'))).toBeNull();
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
    expect(screen.getByText(t('callScreen.nextCall', { date: 'Mon, Jan 4' }))).toBeOnTheScreen();
    expect(screen.queryByText(/^Confidence/)).toBeNull();
    // Nothing on it says a question or a log is awaited: the check-in is done, the next one is dated.
    const words = [t('decision.no_decision_yet.no_training_this_week.title'), t('decision.no_decision_yet.no_training_this_week.body')].join(' ');
    expect(words).not.toMatch(/answer|question|log |and the call follows/i);
  });

  test('not kept (no connection): said so, the button stays', async () => {
    await show();
    mockPost = 'offline';
    await press(t('callScreen.keep'));
    expect(screen.getByText(t('callScreen.keepFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('callScreen.keep') })).toBeOnTheScreen();
  });

  test('refused (409: the call past changing): the call read again, then said so on it as it now is, no dead button', async () => {
    await show();
    mockPost = refused(409, 'CONFLICT');
    // A newer state on the server: the call no longer declinable.
    mockAnswers['/v1/decisions/current'] = ok(decision({ declinable: false }));
    const reads = mockGET.mock.calls.length;
    await press(t('callScreen.keep'));
    expect(mockGET.mock.calls.length).toBe(reads + 1);
    expect(screen.queryByRole('button', { name: t('callScreen.keep') })).toBeNull();
    expect(screen.getByText(t('callScreen.keepRefused'))).toBeOnTheScreen();
  });

  test('kept, or used again: the new state is said aloud too (VoiceOver, K-815)', async () => {
    await show();
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' }, declinable: false }));
    await press(t('callScreen.keep'));
    expect(said).toHaveBeenCalledWith(t('callScreen.notApplied'));
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('callScreen.use'));
    expect(said).toHaveBeenCalledWith(t('callScreen.inPlan'));
  });

  test('without the health data consent: said as the consent, with the way to Settings', async () => {
    mockAnswers['/v1/decisions/current'] = refused(403, 'CONSENT_REQUIRED');
    await show();
    expect(screen.getByText(t('today.consent.body'))).toBeOnTheScreen();
    await press(t('today.consent.open'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'consent' } });
    expect(screen.queryByText(t('callScreen.failed'))).toBeNull();
  });

  test('without a subscription: the way to the plans', async () => {
    mockAnswers['/v1/decisions/current'] = refused(403, 'ENTITLEMENT_REQUIRED');
    await show();
    expect(screen.getByText(t('callScreen.subscription'))).toBeOnTheScreen();
    await press(t('subscription.seePlans'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  describe('a call not unlocked (ADR-091 Ek 1, K-1202)', () => {
    const LOCKED: Schemas['LockedDecision'] = { id: 'd9', madeOn: '2026-12-28', weekOf: '2026-12-28', nextCallOn: '2027-01-04', locked: true };

    test('the call is ready, for which week; one button to the plans, and the free ledger; nothing of what it says', async () => {
      mockAnswers['/v1/decisions/current'] = ok(LOCKED);
      await show();
      expect(screen.getByText(t('lockedCall.title'))).toBeOnTheScreen();
      expect(screen.getByText(t('lockedCall.line', { date: 'Mon, Dec 28' }))).toBeOnTheScreen();
      // K1 (K-1458, ADR-251): the call ledger is one tap away here too; the plans stay the one primary.
      expect(screen.getAllByRole('button')).toHaveLength(2);
      await press(t('progress.calls.ledgerOpen'));
      expect(mockPush).toHaveBeenCalledWith('/ledger');
      expect(screen.queryByText(t('callScreen.gotIt'))).toBeNull();
      expect(screen.queryByText(t('callScreen.keep'))).toBeNull();
      expect(screen.queryByText(/Confidence/)).toBeNull();
      await press(t('subscription.seePlans'));
      // The plans open on this call's week: the paywall's hero is the person's own call (ADR-094 Ek 8 #2).
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { week: LOCKED.weekOf } });
    });

    test('back from the plans, a locked call is read again: bought, it is the call (ADR-091 Ek 7 #4)', async () => {
      mockAnswers['/v1/decisions/current'] = ok(LOCKED);
      await show();
      expect(screen.getByText(t('lockedCall.title'))).toBeOnTheScreen();
      const reads = mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length;
      mockAnswers['/v1/decisions/current'] = ok(decision({ id: 'd9' }));
      await act(async () => refocus());
      expect(mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length).toBe(reads + 1);
      expect(screen.queryByText(t('lockedCall.title'))).toBeNull();
    });

    test('a call that is not locked is not read again on focus', async () => {
      mockAnswers['/v1/decisions/current'] = ok(decision());
      await show();
      const reads = mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length;
      await act(async () => refocus());
      expect(mockGET.mock.calls.filter(([path]) => path === '/v1/decisions/current').length).toBe(reads);
    });

    test('a past locked call opened from Progress says the same', async () => {
      mockParams = { id: 'd9', from: 'progress' };
      mockAnswers['/v1/decisions/{id}'] = ok(LOCKED);
      await show();
      expect(screen.getByText(t('lockedCall.title'))).toBeOnTheScreen();
      expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}', { params: { path: { id: 'd9' } } });
    });

    test('opened from the ledger, no way back to it but the header (K-1458)', async () => {
      mockParams = { id: 'd9', from: 'ledger' };
      mockAnswers['/v1/decisions/{id}'] = ok(LOCKED);
      await show();
      expect(screen.getByText(t('lockedCall.title'))).toBeOnTheScreen();
      expect(screen.queryByText(t('progress.calls.ledgerOpen'))).toBeNull();
    });
  });

  test('no call yet (404): its own line, not a fault', async () => {
    mockAnswers['/v1/decisions/current'] = refused(404, 'NOT_FOUND');
    await show();
    expect(screen.getByText(t('callScreen.none'))).toBeOnTheScreen();
    expect(screen.queryByText(t('callScreen.failed'))).toBeNull();
  });

  test('two taps at once send once', async () => {
    let answer: (value: Answer) => void = () => {};
    mockPOST.mockImplementationOnce(() => new Promise<Answer>((resolve) => (answer = resolve)));
    await show();
    const button = screen.getByRole('button', { name: t('callScreen.keep') });
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await act(async () => answer(ok({})));
    expect(mockPOST).toHaveBeenCalledTimes(1);
  });

  test('could not be read: said so, and trying again reads again', async () => {
    mockAnswers['/v1/decisions/current'] = 'offline';
    await show();
    expect(screen.getByText(t('callScreen.failed'))).toBeOnTheScreen();
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('callScreen.retry'));
    expect(screen.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();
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

  test("kept off the plan: the target in force is what shows; the call's own number is not", async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      calories({
        application: { state: 'DECLINED' },
        declinable: false,
        changes: [{ what: 'CALORIES', before: { targetKcal: 2100 }, after: { targetKcal: 1850 }, inForce: { targetKcal: 2100 } }],
      }),
    );
    await show();
    expect(screen.getByText('Calories, in force')).toBeOnTheScreen();
    expect(screen.getByText('2,100 kcal')).toBeOnTheScreen();
    expect(screen.queryByText('1,850 kcal')).toBeNull();
  });

  test('not applied yet (pending) or a call that moves no target: no changes section', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories({ application: { state: 'PENDING' }, changes: [] }));
    await show();
    expect(screen.queryByText('Calories')).toBeNull();
    expect(screen.getByRole('button', { name: t('callScreen.use') })).toBeOnTheScreen();
  });

  test("the two reasons in a line each, with the server's numbers, and their kind of source", async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    // K1 (K-1511): was "... not toward your goal.". The rule also covers a flat trend, so "not enough"; K-1589: two plain sentences.
    expect(screen.getByText('Your weight moved -0.1 kg a week over 3 weeks. That is not enough for your goal.')).toBeOnTheScreen();
    expect(screen.getByText('250 kcal a day less.')).toBeOnTheScreen();
    expect(screen.queryByText(t('decision.ruleShort.energy_floor'))).toBeNull(); // two, no more
    expect(screen.getByLabelText(t('today.call.source.EXPERIENCE'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('today.call.source.LITERATURE'))).toBeOnTheScreen();
    expect(screen.queryByText(t('today.call.source.EXPERIENCE'))).toBeNull();
  });

  test("the pace in the user's units: pounds on a pound screen, never a kilogram", async () => {
    mockUnits = 'IMPERIAL';
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    // K1 (K-1511): was "... not toward your goal.". The rule also covers a flat trend, so "not enough"; K-1589: two plain sentences.
    expect(screen.getByText('Your weight moved -0.2 lb a week over 3 weeks. That is not enough for your goal.')).toBeOnTheScreen();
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

    test('"Keep last week\'s plan": the target in force after it, the held one gone', async () => {
      mockAnswers['/v1/decisions/current'] = ok(decision({ changes: [bench()] }));
      await show();
      mockAnswers['/v1/decisions/current'] = ok(
        decision({ application: { state: 'DECLINED' }, declinable: false, changes: [bench({ inForce: { target: { loadKg: 72.5, reps: 9 } } })] }),
      );
      await press(t('callScreen.keep'));
      expect(screen.getByText('Bench press, in force')).toBeOnTheScreen();
      expect(screen.getByText('72.5 kg × 9')).toBeOnTheScreen();
      expect(screen.queryByText(/load held/)).toBeNull();
      expect(screen.queryByText('72.5 kg × 8')).toBeNull();
    });
  });

  test('a call without observationDays says nothing of waiting', async () => {
    mockAnswers['/v1/decisions/current'] = ok(calories());
    await show();
    expect(screen.queryByText(/Calories hold until day/)).toBeNull();
  });

  test("the safety call: its phase change shown, and no way to keep last week's plan", async () => {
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
    expect(screen.queryByRole('button', { name: t('callScreen.keep') })).toBeNull();
    expect(screen.queryByText(/250/)).toBeNull(); // no reason said, so none of its numbers
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).toBeOnTheScreen();
  });

  test('a past call shows the same changes, read only', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(calories({ id: 'd0' }));
    await show();
    expect(screen.getByText('1,850 kcal')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('callScreen.keep') })).toBeNull();
  });
});

describe('a past call (Progress › Calls)', () => {
  test('an applied one says it was applied, not that it is in this week\'s plan; the way back is the system header\'s, none of its own', async () => {
    mockParams = { id: 'd0', from: 'progress' };
    mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd0' }));
    await show();
    expect(screen.getByText(t('callScreen.applied'))).toBeOnTheScreen();
    expect(screen.queryByText(t('callScreen.inPlan'))).toBeNull();
    expect(screen.queryByRole('button', { name: /^(‹ )?(Back|This week|Progress)$/ })).toBeNull();
  });

  test('the same screen, read only: where it stands, and nothing to tap but the way back', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd0', application: { state: 'DECLINED' }, declinable: false }));
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}', { params: { path: { id: 'd0' } } });
    expect(screen.getByText(t('callScreen.notApplied'))).toBeOnTheScreen();
    for (const name of ['callScreen.gotIt', 'callScreen.keep', 'callScreen.use']) expect(screen.queryByRole('button', { name: t(name) })).toBeNull();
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
    expect(screen.getByText(t('weighIn.trendCount', { count: 2, min: 7 }))).toBeOnTheScreen();
    expect(screen.getAllByTestId('trend-segment-filled')).toHaveLength(2);
    expect(screen.getAllByTestId('trend-segment-empty')).toHaveLength(5);
  });

  test('one left is said in the singular', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = ok(summary(6));
    await show();
    expect(screen.getByText(t('callScreen.weighInsLeft.one'))).toBeOnTheScreen();
  });

  test('"Weigh in" is the one primary button and opens the weigh-in; "Got it" only leaves', async () => {
    await show();
    const p = palettes.light;
    expect(screen.getByRole('button', { name: t('callScreen.weighIn') })).toHaveStyle({ backgroundColor: p.cta });
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).not.toHaveStyle({ backgroundColor: p.cta });
    await press(t('callScreen.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
    await press(t('callScreen.gotIt'));
    expect(mockBack).toHaveBeenCalled();
  });

  test('the count cannot be read (offline, no consent): no number is made up, and Weigh in is still the way', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = 'offline';
    await show();
    expect(screen.queryByText(/more weigh-in/)).toBeNull();
    expect(screen.queryByTestId('trend-segment-empty')).toBeNull();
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
    expect(screen.queryByText(/^Confidence/)).toBeNull();
    expect(screen.getByText(t('callScreen.nextCall', { date: 'Mon, Jan 4' }))).toBeOnTheScreen();
  });

  test('another reason to wait does not send the user to the scale', async () => {
    mockAnswers['/v1/decisions/current'] = ok(wait({ copyKey: 'decision.no_decision_yet.window_not_full' }));
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.weighIn') })).toBeNull();
    expect(mockGET).not.toHaveBeenCalledWith('/v1/weigh-ins/summary');
    expect(screen.getByRole('button', { name: t('callScreen.gotIt') })).toHaveStyle({ backgroundColor: palettes.light.cta });
  });

  test('a past call, read only, offers nothing and asks nothing: it is not the user\'s count now', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(wait({ id: 'd0' }));
    await show();
    expect(screen.queryByRole('button', { name: t('callScreen.weighIn') })).toBeNull();
    expect(mockGET).not.toHaveBeenCalledWith('/v1/weigh-ins/summary');
  });
});

describe('the way to the coach (ADR-092 #7)', () => {
  test('one button asks about this call; the starter questions are in the coach', async () => {
    await show();
    expect(screen.getByRole('button', { name: t('coach.askAbout') })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('coach.starter.why') })).toBeNull();
  });

  test('it opens the coach about this call', async () => {
    await show();
    await press(t('coach.askAbout'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/coach', params: { decisionId: 'd1' } });
  });

  test('a call that is only waiting for data has none: there is nothing to ask about yet', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'] }));
    await show();
    expect(screen.queryByRole('button', { name: t('coach.askAbout') })).toBeNull();
  });

  test('a call that could not be read has none either', async () => {
    mockAnswers['/v1/decisions/current'] = 'offline';
    await show();
    expect(screen.queryByRole('button', { name: t('coach.askAbout') })).toBeNull();
  });
});

// K-1217 (#725): under the call, "Go to" (was "In practice", ADR-260 #9): up to three ways to the daily places the call changed (calories to the food
// page, load and volume to Train, steps to the walk on Home). Only the call's own changes and action decide; the phone chooses nothing.
describe('this week in practice (K-1217)', () => {
  const calories = { what: 'CALORIES', before: { targetKcal: 2100 }, after: { targetKcal: 1850 } } as Schemas['DecisionChange'];
  const steps = { what: 'STEPS', before: { stepsPerDay: 7000 }, after: { stepsPerDay: 8000 } } as Schemas['DecisionChange'];
  const adjust = (extra: Partial<Schemas['Decision']> = {}) =>
    decision({ action: { type: 'ADJUST_CALORIES', kcalPerDay: 1850 } as Schemas['Decision']['action'], copyKey: 'decision.adjust_calories.not_toward_goal', changes: [calories], ...extra });
  const link = (label: string) => screen.getByRole('button', { name: label });
  const none = () => {
    expect(screen.queryByText(t('callScreen.practice.title'))).toBeNull();
    for (const key of ['food', 'train', 'walk']) expect(screen.queryByRole('button', { name: t(`callScreen.practice.${key}Label`) })).toBeNull();
  };

  test('a calorie change: the title and one link, to the food page', async () => {
    mockAnswers['/v1/decisions/current'] = ok(adjust());
    await show();
    expect(screen.getByText('Go to')).toBeOnTheScreen();
    expect(screen.getByText(t('callScreen.practice.food'))).toBeOnTheScreen();
    expect(screen.queryByText(t('callScreen.practice.train'))).toBeNull();
    await fireEvent.press(link(t('callScreen.practice.foodLabel')));
    expect(mockDismiss).toHaveBeenCalledWith('/food'); // K1 (K-1273, ADR-098 #1): the Food tab, as Train and the walk are
    expect(mockPush).not.toHaveBeenCalledWith('/food');
  });

  test('a hold of the load on a move (the default call): a link to Train', async () => {
    await show();
    expect(screen.getByText(t('callScreen.practice.title'))).toBeOnTheScreen();
    await fireEvent.press(link(t('callScreen.practice.trainLabel')));
    expect(mockDismiss).toHaveBeenCalledWith('/train');
  });

  test.each([{ type: 'DELOAD', setsFactor: 0.6 }, { type: 'FULL_REST_WEEK' }])('a deload and a week of rest are about Train too (%j)', async (action) => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ action: action as Schemas['Decision']['action'], copyKey: 'decision.deload.fatigue', changes: [] }));
    await show();
    expect(link(t('callScreen.practice.trainLabel'))).toBeOnTheScreen();
  });

  test('a step target: a link to Today, where the steps are', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ action: { type: 'CONTINUE' } as Schemas['Decision']['action'], copyKey: 'decision.continue.on_track', changes: [steps] }));
    await show();
    await fireEvent.press(link(t('callScreen.practice.walkLabel')));
    expect(mockDismiss).toHaveBeenCalledWith('/'); // K1 (K-1591): was the walk page, gone (ADR-286 #4)
  });

  // K-1511 (O21): the movement change is the daily step goal, not training: a steps-only call shows the walk only.
  test('a movement change (the step goal): the walk only, not Train', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ action: { type: 'CHANGE_MOVEMENT' } as Schemas['Decision']['action'], copyKey: 'decision.change_movement.bmr_floor', changes: [steps] }));
    await show();
    expect(link(t('callScreen.practice.walkLabel'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('callScreen.practice.trainLabel') })).toBeNull();
  });

  test('calories and steps together: two links, food first, in a fixed order', async () => {
    mockAnswers['/v1/decisions/current'] = ok(adjust({ changes: [steps, calories] }));
    await show();
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel ?? '').filter((l: string) => l.length > 0);
    expect(names.indexOf(t('callScreen.practice.foodLabel'))).toBeGreaterThanOrEqual(0);
    expect(names.indexOf(t('callScreen.practice.foodLabel'))).toBeLessThan(names.indexOf(t('callScreen.practice.walkLabel')));
  });

  test('never more than three, each place once', async () => {
    mockAnswers['/v1/decisions/current'] = ok(adjust({ changes: [calories, steps, { what: 'MOVE', exerciseId: 'squat', before: {}, after: {} } as Schemas['DecisionChange']] }));
    await show();
    expect(screen.getAllByTestId('practice-link').length).toBeLessThanOrEqual(3);
    expect(screen.getAllByTestId('practice-link')).toHaveLength(3);
  });

  test('a call that changes nothing in the daily places (continue, advice, waiting): no row', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ action: { type: 'CONTINUE' } as Schemas['Decision']['action'], copyKey: 'decision.continue.on_track', changes: [] }));
    await show();
    none();
  });

  test.each(['DECLINED', 'UNDONE', 'PENDING'] as const)('a call that is %s is not in the plan: nothing to point to', async (state) => {
    mockAnswers['/v1/decisions/current'] = ok(adjust({ application: { state }, declinable: false }));
    await show();
    none();
  });

  test('a past call opened read only: no row (it is not this week)', async () => {
    mockParams = { id: 'd0' };
    mockAnswers['/v1/decisions/{id}'] = ok(adjust({ id: 'd0' }));
    await show();
    none();
  });

  test('a call not unlocked (ADR-091): nothing extra', async () => {
    mockAnswers['/v1/decisions/current'] = ok({ id: 'd9', madeOn: '2026-12-28', weekOf: '2026-12-28', nextCallOn: '2027-01-04', locked: true });
    await show();
    none();
  });

  test('the safety call points nowhere: it says the plan changed, the rest stays with the user', async () => {
    mockAnswers['/v1/decisions/current'] = ok(
      decision({
        action: { type: 'CHANGE_PHASE', to: 'BULK' } as Schemas['Decision']['action'],
        copyKey: 'decision.change_phase.low_energy_safety',
        safety: true,
        declinable: false,
        changes: [{ what: 'PHASE', before: { phase: 'CUT' }, after: { phase: 'BULK' } } as Schemas['DecisionChange']],
      }),
    );
    await show();
    none();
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
    mockAnswers['/v1/decisions/d9'] = ok(needsWaist({ id: 'd9' }));
    await show();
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
    expect(screen.getByTestId('call-evidence')).toHaveTextContent('8/8 sessions, 9 weigh-ins, -0.3 kg a week');
  });

  test('a call the server kept no numbers for has no line', async () => {
    mockAnswers['/v1/decisions/current'] = ok(keeps());
    await show();
    expect(screen.queryByTestId('call-evidence')).toBeNull();
  });

  test('a call that changes the plan has none: it says what changes and why', async () => {
    mockAnswers['/v1/decisions/current'] = ok(keeps({ action: { type: 'ADJUST_CALORIES' } as Schemas['Decision']['action'], evidence: { sessionsDone: 8, sessionsPlanned: 8, weighIns: 9 } }));
    await show();
    expect(screen.queryByTestId('call-evidence')).toBeNull();
  });
});
