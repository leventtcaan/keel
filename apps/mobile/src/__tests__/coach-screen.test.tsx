/**
 * The coach (K-509, prototype 2.1, ADR-043 #76): chips from the day's data, answered on the phone; a message sent to the
 * server, answered in the app's copy — a topic, the call's rule, that the call stands — with the call's card; the
 * engine's own words marked as such; the plan never changed from here (applying a call is Today's).
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import CoachScreen from '@/app/coach';
import { MEAL_CHIP } from '@/coach/conversation';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { handedFrom, takeMeal } from '@/food/handoff';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const DECISION: Schemas['Decision'] = {
  id: 'd1',
  madeOn: '2026-09-28',
  action: { type: 'ADJUST_CALORIES', kcalPerDay: -250 } as Schemas['Decision']['action'],
  reasons: [
    { rule: 'not_toward_goal', source: { tag: 'EXPERIENCE' } },
    { rule: 'cut_step', source: { tag: 'LITERATURE' } },
  ],
  confidence: 'MEDIUM',
  nextReview: '2026-10-05',
  nextCallOn: '2026-10-12', // not nextReview: the coach says the day the next call opens (U1)
  copyKey: 'decision.adjust_calories.not_toward_goal',
  application: { state: 'PENDING' },
  declinable: false,
  changes: [],
};
const CALL = { decisionId: 'd1', copyKey: 'decision.adjust_calories.not_toward_goal', nextReview: '2026-10-05', nextCallOn: '2026-10-12' };
// Tuesday: a session today.
// K1 (K-1274): today's session is the one the server's week puts on today's date (Program.week), not the one on today's weekday: the fixture gains its week.
const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  source: 'GENERATED',
  days: [{ id: 'a', nameKey: 'programDays.upper_a.name', weekday: 'TUESDAY', exercises: [] }],
  week: [{ programDayId: 'a', date: '2026-09-29', exerciseIds: [] }],
};

const OFFER: Schemas['AiConsentOffer'] = { provider: 'OpenAI', dataTypes: ['COACH_QUESTION'] };
const PAID: Schemas['Subscription'] = { appUserId: '6f1c2a4e-0d9b-4a7e-9c3f-2b8e5d1a7c40', active: true, status: 'ACTIVE' };

let mockAnswers: Record<string, Answer | 'offline'> = {};
let mockSent: Answer | 'offline' = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.call', call: CALL });
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockParsed: Answer | 'offline' = ok({ mode: 'DETERMINISTIC', items: [] });
let mockRemembered: Answer | 'offline' = ok({ id: 'm1', text: 'x', createdAt: '2026-09-29T09:00:00Z' });
const mockPOST = jest.fn(async (path: string, _init?: unknown) => {
  const answer = path === '/v1/meals/parse' ? mockParsed : path === '/v1/coach/memory' ? mockRemembered : mockSent;
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockPush = jest.fn();
let mockParams: { chip?: string; decisionId?: string; write?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => {} },
  useLocalSearchParams: () => mockParams,
}));
const mockServices = { api: { GET: mockGET, POST: mockPOST }, report: () => {}, units: { current: () => 'METRIC' } };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

beforeAll(() => {
  // Tuesday 29 Sep 2026 on the phone's calendar; only the date is fake.
  jest.useFakeTimers({
    now: new Date(2026, 8, 29, 9, 0),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback',
      'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  // The model is there and paid for (ADR-092 Ek 2 #3): the server has a provider (its AI offer) and the subscription is active.
  mockAnswers = {
    '/v1/decisions/current': ok(DECISION),
    '/v1/program': ok(PROGRAM),
    '/v1/weigh-ins': ok([]),
    '/v1/consents/ai-offer': ok(OFFER),
    '/v1/subscription': ok(PAID),
  };
  mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.call', call: CALL });
  mockParsed = ok({ mode: 'DETERMINISTIC', items: [] });
  mockRemembered = ok({ id: 'm1', text: 'x', createdAt: '2026-09-29T09:00:00Z' });
  takeMeal();
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <CoachScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}

/** How many times words are on screen: the week's note says the call first (K-517), so an answer adds one more. */
const count = (words: string) => screen.queryAllByText(words).length;

/** The buttons' names, the sheet's Close aside (K1, tour O31: the coach sheet has its Close now). */
const readyNames = () => screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string).filter((name) => name !== t('modal.close'));

async function press(name: string) {
  await act(async () => fireEvent.press(screen.getByRole('button', { name })));
}

/** The ready questions show only while the box is in use (Levent, 27 Nov): a tap in the box first. */
async function inBox() {
  await act(async () => fireEvent(screen.getByLabelText(t('coach.input')), 'focus'));
}

async function send(text: string) {
  await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), text));
  await press(t('coach.send'));
}

// K1 (Levent, 27 Nov): the coach opens calm; its ready questions are questions the day gives a reason for, shown in the box's use.
test('on opening no ready questions; in the box, the questions the day gives (no weigh-in today), no command, no feature', async () => {
  await show();
  expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
  await inBox();
  const names = readyNames();
  expect(names.slice(0, 3)).toEqual([t('today.chips.why'), t('coach.starter.week'), t('coach.starter.whatif')]);
  for (const gone of ['today.chips.swap', 'coach.meal.chip', 'coach.starter.why']) expect(screen.queryByRole('button', { name: t(gone) })).toBeNull();
  expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins', { params: { query: { from: '2026-09-29', to: '2026-09-29' } } });
});

// K-1282 (Levent): while the server has no model the free-text box is not there; the engine's questions stand in its place.
describe('no model on the server (K-1282): no box to write in', () => {
  test.each([
    ['its AI offer is 404', refused(404, 'NOT_FOUND')],
    ['its AI offer could not be read', 'offline' as const],
  ])("%s: no free-text box, no send; the engine's own questions are there at once", async (_, offer) => {
    mockAnswers = { ...mockAnswers, '/v1/consents/ai-offer': offer };
    await show();
    expect(screen.queryByLabelText(t('coach.input'))).toBeNull();
    expect(screen.queryByLabelText(t('coach.meal.input'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('coach.send') })).toBeNull();
    const names = readyNames();
    expect(names.slice(0, 3)).toEqual([t('today.chips.why'), t('today.chips.weighIn'), t('today.chips.start')]);
    for (const gone of ['today.chips.swap', 'coach.meal.chip', 'coach.starter.why', 'coach.starter.week']) expect(screen.queryByRole('button', { name: t(gone) })).toBeNull();
    expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins', { params: { query: { from: '2026-09-29', to: '2026-09-29' } } });
  });

  test('a ready question still answers on the phone', async () => {
    mockAnswers = { ...mockAnswers, '/v1/consents/ai-offer': refused(404, 'NOT_FOUND') };
    await show();
    await press(t('today.chips.why'));
    expect(mockPOST).not.toHaveBeenCalled();
    expect(count(t('today.chips.why'))).toBeGreaterThan(0);
  });

  test('the link for a meal in words offers no meal mode', async () => {
    mockAnswers = { ...mockAnswers, '/v1/consents/ai-offer': refused(404, 'NOT_FOUND') };
    mockParams = { chip: 'coach.meal.chip' };
    await show();
    expect(screen.queryByText(t('coach.meal.prompt'))).toBeNull();
    expect(screen.queryByLabelText(t('coach.meal.input'))).toBeNull();
  });

  test('with the model on the box is there, and the link for a meal in words opens its mode', async () => {
    mockParams = { chip: 'coach.meal.chip' };
    await show();
    expect(screen.getByLabelText(t('coach.meal.input'))).toBeOnTheScreen();
  });
});

test('the questions step aside while words are written, and when the box is left', async () => {
  await show();
  await inBox();
  expect(screen.getByRole('button', { name: t('today.chips.why') })).toBeOnTheScreen();
  await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), 'Why'));
  expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
  await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), ''));
  await act(async () => fireEvent(screen.getByLabelText(t('coach.input')), 'blur'));
  expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
});

test("the week's note opens the conversation: the call, its leading rule, the one focus with the call's own number (K-517)", async () => {
  await show();
  expect(screen.getByText(t('coach.note.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.rule.not_toward_goal'))).toBeOnTheScreen();
  expect(screen.getByText(t('coach.note.focus.adjust_calories.less', { kcal: '250' }))).toBeOnTheScreen();
  expect(mockPOST).not.toHaveBeenCalled();
});

test('no call yet: no note', async () => {
  mockAnswers['/v1/decisions/current'] = refused(404, 'NOT_FOUND');
  await show();
  expect(screen.queryByText(t('coach.note.title'))).toBeNull();
});

test("'Why this call?' is answered on the phone: every rule's sentence, the call stands, its card — nothing sent", async () => {
  await show();
  const [rules, cards] = [count(t('decision.rule.not_toward_goal')), count(t('decision.adjust_calories.not_toward_goal.title'))];
  await inBox();
  await press(t('today.chips.why'));
  expect(count(t('decision.rule.not_toward_goal'))).toBe(rules + 1);
  expect(screen.getByText(t('decision.rule.cut_step'))).toBeOnTheScreen();
  expect(screen.getByText(t('coach.answer.stands', { date: 'Mon, Oct 12' }))).toBeOnTheScreen();
  expect(count(t('decision.adjust_calories.not_toward_goal.title'))).toBe(cards + 1);
  expect(mockPOST).not.toHaveBeenCalled();
});

test("the call's card leads to the decision screen — and never applies the call: the plan changes from Today", async () => {
  await show();
  await inBox();
  await press(t('today.chips.why'));
  await press(t('today.call.data'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/weekly-update', params: { id: 'd1' } });
  expect(screen.queryByRole('button', { name: t('today.call.apply') })).toBeNull();
});

test('a chip Today opened the coach with is answered at once', async () => {
  mockParams = { chip: 'today.chips.weighIn' };
  await show();
  expect(screen.getByText(t('coach.chip.weighIn'))).toBeOnTheScreen();
});

test("'Why this call?' from Today waits for the call: its rules and card, nothing sent", async () => {
  mockParams = { chip: 'today.chips.why' };
  await show();
  // The week's note and the chip's answer: each says the leading rule and shows the card.
  expect(count(t('decision.rule.not_toward_goal'))).toBe(2);
  expect(count(t('decision.adjust_calories.not_toward_goal.title'))).toBe(2);
  expect(mockPOST).not.toHaveBeenCalled();
});

test("'Why this call?' from Today while the call can't be read: says so — never that there is none", async () => {
  mockParams = { chip: 'today.chips.why' };
  mockAnswers['/v1/decisions/current'] = 'offline';
  await show();
  expect(screen.getByText(t('coach.chip.unread'))).toBeOnTheScreen();
  expect(screen.queryByText(t('coach.answer.no_call'))).toBeNull();
});

test('the swap leads on to today\'s session (opened by a link: it is no longer a ready question)', async () => {
  mockParams = { chip: 'today.chips.swap' };
  await show();
  expect(screen.getByText(t('coach.chip.swap'))).toBeOnTheScreen();
  await press(t('coach.chip.openWorkout'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout', params: { day: 'a' } });
});

test('a chip from a link that is not one of ours is not answered', async () => {
  mockParams = { chip: 'settings.title' };
  await show();
  expect(screen.queryByText(t('settings.title'))).toBeNull();
});

test("a message: sent as written; the answer is the topic's sentence, the rule's, that the call stands — and the call", async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'HUNGER', rule: 'cut_step', call: CALL });
  await show();
  const cards = count(t('decision.adjust_calories.not_toward_goal.title'));
  await send('I am starving');
  expect(mockPOST).toHaveBeenCalledWith('/v1/coach/messages', { body: { text: 'I am starving' } });
  expect(screen.getByText('I am starving')).toBeOnTheScreen();
  expect(screen.getByText(t('coach.topic.hunger'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.rule.cut_step'))).toBeOnTheScreen();
  expect(screen.getByText(t('coach.answer.stands', { date: 'Mon, Oct 12' }))).toBeOnTheScreen();
  expect(count(t('decision.adjust_calories.not_toward_goal.title'))).toBe(cards + 1);
  expect(screen.queryByText(t('coach.standard'))).toBeNull();
  expect(screen.getByLabelText(t('coach.input')).props.value).toBe('');
});

test('a call the server gave no next-call day for: the coach says the call stands, with no date (U1)', async () => {
  const { nextCallOn: _none, ...bare } = CALL;
  mockSent = ok({ mode: 'MODEL', topic: 'HUNGER', rule: 'cut_step', call: bare });
  await show();
  await send('I am starving');
  expect(screen.getByText(t('coach.answer.standsNoDate'))).toBeOnTheScreen();
  expect(screen.queryByText(t('coach.answer.stands', { date: 'Mon, Oct 5' }))).toBeNull();
});

test('a doctor brought up: the coach says only that the doctor comes first — not that the call stands (U6)', async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'HEALTH', call: CALL });
  await show();
  const cards = count(t('decision.adjust_calories.not_toward_goal.title'));
  await send('I started new medication');
  expect(screen.getByText(t('coach.topic.health'))).toBeOnTheScreen();
  expect(screen.queryByText(t('coach.answer.stands', { date: 'Mon, Oct 12' }))).toBeNull();
  // Nor the call's card: the answer adds none — nothing says the call stands after the doctor (U6).
  expect(count(t('decision.adjust_calories.not_toward_goal.title'))).toBe(cards);
});

test("the engine's own words are marked as such — past the day's limit too", async () => {
  mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.daily_limit', call: CALL });
  await show();
  await send('Why?');
  expect(screen.getByText(t('coach.answer.daily_limit'))).toBeOnTheScreen();
  expect(screen.getByText(t('coach.standard'))).toBeOnTheScreen();
});

test('without the AI consent: one line and the way to Settings', async () => {
  mockSent = refused(403, 'CONSENT_REQUIRED');
  await show();
  await send('Why?');
  expect(screen.getByText(t('coach.consent'))).toBeOnTheScreen();
  await press(t('today.consent.open'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'coach' } }); // K1 (tour O34): the coach's own Settings page
});

test('without a subscription (K-703): one line and the way to the plans — never opened by itself', async () => {
  mockSent = refused(403, 'ENTITLEMENT_REQUIRED');
  await show();
  await send('Why?');
  expect(screen.getByText(t('coach.subscription'))).toBeOnTheScreen();
  expect(mockPush).not.toHaveBeenCalled();
  await press(t('subscription.seePlans'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { from: 'coach' } }); // K1 (ADR-279 #9): the plans know it was the coach
});

test('no answer: says so, and the same message is sent again on retry', async () => {
  mockSent = 'offline';
  await show();
  await send('Why?');
  expect(screen.getByText(t('coach.failed'))).toBeOnTheScreen();
  mockSent = ok({ mode: 'MODEL', topic: 'WHY', rule: 'cut_step', call: CALL });
  await press(t('coach.retry'));
  expect(mockPOST).toHaveBeenLastCalledWith('/v1/coach/messages', { body: { text: 'Why?' } });
  expect(screen.getByText(t('coach.topic.why'))).toBeOnTheScreen();
  expect(screen.queryByText(t('coach.failed'))).toBeNull();
  expect(screen.getAllByText('Why?')).toHaveLength(1);
});

test('a blank message is not sent; nothing is sent twice while one waits', async () => {
  let release: (answer: Answer) => void = () => {};
  mockPOST.mockImplementationOnce(() => new Promise<Answer>((resolve) => (release = resolve)));
  await show();
  await send('   ');
  expect(mockPOST).not.toHaveBeenCalled();
  await send('Why?');
  await send('And more?');
  expect(mockPOST).toHaveBeenCalledTimes(1);
  await act(async () => release(ok({ mode: 'MODEL', topic: 'WHY', rule: 'cut_step', call: CALL })));
  expect(screen.getByText(t('coach.topic.why'))).toBeOnTheScreen();
});

test('a retry pressed while another message waits sends nothing more', async () => {
  mockSent = 'offline';
  await show();
  await send('Why?');
  let release: (answer: Answer) => void = () => {};
  mockPOST.mockImplementationOnce(() => new Promise<Answer>((resolve) => (release = resolve)));
  await send('And this?');
  await press(t('coach.retry'));
  expect(mockPOST).toHaveBeenCalledTimes(2);
  await act(async () => release(ok({ mode: 'MODEL', topic: 'WHY', rule: 'cut_step', call: CALL })));
});

describe('a meal in words (K-504 draft)', () => {
  // No call this week: no note above, so nothing but the draft is on screen to read (its 'no calorie' too). A link opens it (the
  // meal in words is a feature, not a ready question: Levent, 27 Nov).
  beforeEach(() => {
    mockAnswers['/v1/decisions/current'] = refused(404, 'NOT_FOUND');
    mockParams = { chip: MEAL_CHIP };
  });

  const EGGS = { food: 'eggs', amount: { quantity: 2, unit: 'piece' }, confident: true, candidates: [{ id: 'fdc-1', name: 'Egg, whole' }, { id: 'fdc-2', name: 'Egg white' }] };
  const TOAST = { food: 'toast', amount: { quantity: 1, unit: 'slice' }, confident: false, candidates: [{ id: 'fdc-7', name: 'Bread, white, toasted' }, { id: 'fdc-8', name: 'Bread, whole wheat, toasted' }] };

  async function tellMeal(text: string) {
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.meal.input')), text));
    await press(t('coach.send'));
  }

  test('the link asks for the meal; the words go to the meal reader, not to the coach', async () => {
    mockParsed = ok({ mode: 'MODEL', items: [EGGS] });
    await show();
    expect(screen.getByText(t('coach.meal.prompt'))).toBeOnTheScreen();
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.meal.input')), 'two eggs'));
    await press(t('coach.send'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/meals/parse', { body: { text: 'two eggs' } });
    expect(mockPOST).not.toHaveBeenCalledWith('/v1/coach/messages', expect.anything());
    // Then the box is the coach's again.
    expect(screen.getByLabelText(t('coach.input'))).toBeOnTheScreen();
  });

  test("the draft: each food in the user's words and measure; a sure match picked, an unsure one asks — no calorie here (U1)", async () => {
    mockParsed = ok({ mode: 'MODEL', items: [EGGS, TOAST] });
    await show();
    await tellMeal('two eggs and toast');
    expect(screen.getByText(t('coach.meal.item', { food: 'eggs', quantity: '2', unit: 'piece' }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Egg, whole' })).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
    expect(screen.getByText(t('coach.meal.pick'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('coach.meal.log') })).toBeDisabled();
    expect(allText()).not.toMatch(/kcal/i);
  });

  test('a serving named with its count is not run together with the quantity ("1 medium", not "1 1 medium", K-1029)', async () => {
    mockParsed = ok({ mode: 'MODEL', items: [{ ...EGGS, food: 'potato', amount: { quantity: 1, unit: '1 medium' } }] });
    await show();
    await tellMeal('a baked potato');
    expect(screen.getByText('potato · 1 medium')).toBeOnTheScreen();
  });

  test('one tap each: the picks go to the meal screen in memory, not in the link', async () => {
    mockParsed = ok({ mode: 'MODEL', items: [EGGS, TOAST] });
    await show();
    await tellMeal('two eggs and toast');
    await press('Bread, whole wheat, toasted');
    await press(t('coach.meal.log'));
    expect(mockPush).toHaveBeenCalledWith('/meal');
    expect(handedFrom()).toBe('coach'); // a meal in words never gives the photo's reason
    expect(takeMeal()).toEqual([
      { foodId: 'fdc-1', name: 'Egg, whole', quantity: 2, unit: 'piece' },
      { foodId: 'fdc-8', name: 'Bread, whole wheat, toasted', quantity: 1, unit: 'slice' },
    ]);
  });

  test("a meal the reader couldn't read — or past the day's limit — says so, and the meal screen is a tap away", async () => {
    mockParsed = ok({ mode: 'DETERMINISTIC', items: [] });
    await show();
    await tellMeal('mmm');
    expect(screen.getByText(t('coach.meal.unread'))).toBeOnTheScreen();
    await press(t('coach.meal.byName'));
    expect(mockPush).toHaveBeenCalledWith('/meal');
    expect(takeMeal()).toBeNull();
  });

  test('a food the database has nothing for is left to the meal screen; the rest go over', async () => {
    const STEW = { food: 'stew', amount: { quantity: 1, unit: 'bowl' }, confident: false, candidates: [] };
    mockParsed = ok({ mode: 'MODEL', items: [EGGS, STEW] });
    await show();
    await tellMeal('eggs and stew');
    expect(screen.getByText(t('coach.meal.noMatch', { food: 'stew' }))).toBeOnTheScreen();
    await press(t('coach.meal.log'));
    expect(takeMeal()).toEqual([{ foodId: 'fdc-1', name: 'Egg, whole', quantity: 2, unit: 'piece' }]);
  });

  test('nothing the database has: nothing to hand over, the meal screen by name', async () => {
    mockParsed = ok({ mode: 'MODEL', items: [{ ...TOAST, candidates: [] }] });
    await show();
    await tellMeal('mystery stew');
    expect(screen.getByRole('button', { name: t('coach.meal.log') })).toBeDisabled();
    await press(t('coach.meal.byName'));
    expect(mockPush).toHaveBeenCalledWith('/meal');
  });

  // K1 (27 Nov): the meal is reached once, by the link, so the failed message comes after the draft (the picks must still hold).
  test("a retry beside a draft keeps the draft's picks", async () => {
    mockSent = 'offline';
    await show();
    mockParsed = ok({ mode: 'MODEL', items: [TOAST] });
    await tellMeal('toast');
    await press('Bread, whole wheat, toasted');
    await send('Why?');
    mockSent = ok({ mode: 'MODEL', topic: 'WHY', rule: 'cut_step', call: CALL });
    await press(t('coach.retry'));
    expect(screen.getByRole('button', { name: 'Bread, whole wheat, toasted' })).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
    await press(t('coach.meal.log'));
    expect(takeMeal()).toEqual([{ foodId: 'fdc-8', name: 'Bread, whole wheat, toasted', quantity: 1, unit: 'slice' }]);
  });

  test('a meal in words without a subscription: its own line (logging by name still works) and the way to the plans', async () => {
    mockParsed = refused(403, 'ENTITLEMENT_REQUIRED');
    await show();
    await tellMeal('two eggs');
    expect(screen.getByText(t('coach.mealSubscription'))).toBeOnTheScreen();
    expect(screen.queryByText(t('coach.subscription'))).toBeNull();
    await press(t('subscription.seePlans'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { from: 'coach' } }); // K1 (ADR-279 #9): the plans know it was the coach
  });

  // K1 (27 Nov): one meal per opening (the link), so the two cases are two tests.
  test('without the consents: the consent line', async () => {
    mockParsed = refused(403, 'CONSENT_REQUIRED');
    await show();
    await tellMeal('two eggs');
    expect(screen.getByText(t('coach.consent'))).toBeOnTheScreen();
  });

  test('no answer: retry reads the meal again', async () => {
    mockParsed = 'offline';
    await show();
    await tellMeal('two eggs');
    mockParsed = ok({ mode: 'MODEL', items: [EGGS] });
    await press(t('coach.retry'));
    expect(mockPOST).toHaveBeenLastCalledWith('/v1/meals/parse', { body: { text: 'two eggs' } });
    expect(screen.getByRole('button', { name: t('coach.meal.log') })).toBeEnabled();
  });
});

function allText(): string {
  return screen.toJSON() === null ? '' : JSON.stringify(screen.toJSON());
}

// K-815: VoiceOver hears only what it is on; the wait, the answer and a failure appear below it, so they are announced.
const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});

test('VoiceOver hears the wait, then the answer in its own words (K-815)', async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'HUNGER', rule: 'cut_step', call: CALL });
  await show();
  announced.mockClear();
  await send('I am starving');
  const words = announced.mock.calls.map(([line]) => line);
  expect(words[0]).toBe(t('coach.thinking'));
  expect(words[1]).toContain(t('coach.topic.hunger'));
  expect(words[1]).toContain(t('decision.rule.cut_step'));
  expect(words).toHaveLength(2);
});

test('VoiceOver hears an answer that did not come, and a missing consent (K-815)', async () => {
  mockSent = 'offline';
  await show();
  announced.mockClear();
  await send('Why?');
  expect(announced).toHaveBeenLastCalledWith(t('coach.failed'));
  mockSent = refused(403, 'CONSENT_REQUIRED');
  await press(t('coach.retry'));
  expect(announced).toHaveBeenLastCalledWith(t('coach.consent'));
});

test("VoiceOver hears a chip's answer, and the engine's mark on it (K-815)", async () => {
  mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.daily_limit', call: CALL });
  await show();
  announced.mockClear();
  await inBox();
  await press(t('today.chips.why'));
  expect(announced).toHaveBeenCalledTimes(1);
  expect(announced.mock.calls[0][0]).toContain(t('decision.rule.cut_step'));
  await send('Why?');
  expect(announced.mock.calls.at(-1)?.[0]).toContain(t('coach.standard'));
});

// ── ADR-092: the model's checked words, the conversation, "Remember this", the starters, dictation ─────────────────────────

const WORDS = 'The call stands: the weight is not moving toward your goal, so the cut is 250 kcal a day.';

test("the model's checked words are shown as they came, then that the call stands, and the call's card", async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'WHY', rule: 'not_toward_goal', reply: WORDS, call: CALL });
  await show();
  const cards = count(t('decision.adjust_calories.not_toward_goal.title'));
  await send('Why less food?');
  expect(screen.getByText(WORDS)).toBeOnTheScreen();
  // The words say the topic and the rule themselves: the app's sentences for them are not said twice.
  expect(screen.queryByText(t('coach.topic.why'))).toBeNull();
  expect(screen.getByText(t('coach.answer.stands', { date: 'Mon, Oct 12' }))).toBeOnTheScreen();
  expect(count(t('decision.adjust_calories.not_toward_goal.title'))).toBe(cards + 1);
  expect(screen.queryByText(t('coach.standard'))).toBeNull();
});

test('a topic that is not about the call shows its own sentence and no model words, and nothing of the call standing (U6)', async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'HEALTH', call: CALL });
  await show();
  await send('My doctor changed my medication');
  expect(screen.getByText(t('coach.topic.health'))).toBeOnTheScreen();
  expect(screen.queryByText(t('coach.answer.stands', { date: 'Mon, Oct 12' }))).toBeNull();
});

test('the conversation so far is read back after the note: the user\'s words, the coach\'s checked words, the engine\'s own sentence marked', async () => {
  mockAnswers['/v1/coach/history'] = ok({
    messages: [
      { id: 'h1', role: 'USER', text: 'Why less food?', createdAt: '2026-09-28T09:00:00Z' },
      { id: 'h2', role: 'COACH', text: WORDS, topic: 'WHY', createdAt: '2026-09-28T09:00:01Z' },
      { id: 'h3', role: 'USER', text: 'And now?', createdAt: '2026-09-28T09:01:00Z' },
      { id: 'h4', role: 'COACH', copyKey: 'coach.answer.call', createdAt: '2026-09-28T09:01:01Z' },
    ],
  });
  await show();
  expect(mockGET).toHaveBeenCalledWith('/v1/coach/history');
  for (const words of ['Why less food?', WORDS, 'And now?', t('coach.answer.call'), t('coach.standard')]) expect(screen.getByText(words)).toBeOnTheScreen();
  expect(screen.getByText(t('coach.note.title'))).toBeOnTheScreen();
});

test('a history that cannot be read is no reason to stop the coach', async () => {
  mockAnswers['/v1/coach/history'] = 'offline';
  await show();
  await send('Why?');
  expect(mockPOST).toHaveBeenCalledWith('/v1/coach/messages', { body: { text: 'Why?' } });
});

test('"Remember this" keeps the user\'s own sentence, only when they press it, and says so', async () => {
  await show();
  await send('I train early in the morning');
  expect(mockPOST).not.toHaveBeenCalledWith('/v1/coach/memory', expect.anything());
  await press(t('coach.remember'));
  expect(mockPOST).toHaveBeenCalledWith('/v1/coach/memory', { body: { text: 'I train early in the morning' } });
  expect(screen.getByText(t('coach.remembered'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
});

test.each([
  [409, 'coach.rememberFull'],
  [400, 'coach.rememberRefused'],
  [500, 'coach.rememberFailed'],
])('"Remember this" refused with %i says why (%s) and can be pressed again', async (status, words) => {
  mockRemembered = refused(status, status === 400 ? 'VALIDATION_FAILED' : 'X');
  await show();
  await send('I train early in the morning');
  await press(t('coach.remember'));
  expect(screen.getByText(t(words))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('coach.remember') })).toBeOnTheScreen();
});

test('a chip\'s words are the app\'s, not the user\'s: nothing to remember', async () => {
  await show();
  await inBox();
  await press(t('today.chips.why'));
  expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
});

// K1 (Levent, 27 Nov): with the model on and paid for, the questions it answers; "Explain this call" is gone ("Why this call?" asks it).
test('with the model on and paid for: why this call, this week, what if', async () => {
  await show();
  await inBox();
  const names = readyNames();
  expect(names.slice(0, 3)).toEqual([t('today.chips.why'), t('coach.starter.week'), t('coach.starter.whatif')]);
  expect(screen.queryByRole('button', { name: t('coach.starter.why') })).toBeNull();
});

// ADR-092 Ek 2 #3: the model's questions only when the server has a provider and the subscription pays for it; unread is not open.
describe("the model's questions only with the model on and paid for", () => {
  const NO_PROVIDER = refused(404, 'NOT_FOUND');
  test.each([
    ['the server has no provider (its AI offer is 404)', { '/v1/consents/ai-offer': NO_PROVIDER }],
    // K1 (ADR-279): without a subscription the coach is the rule-based one, tested below ("without a subscription …").
    ['the subscription could not be read', { '/v1/subscription': 'offline' as const }],
    ['the AI offer could not be read', { '/v1/consents/ai-offer': 'offline' as const }],
  ])('not offered when %s; "Why this call?" stays', async (_, answers) => {
    mockAnswers = { ...mockAnswers, ...answers };
    await show();
    // Without the offer there is no box to use; the questions show at once (K-1282).
    if (screen.queryByLabelText(t('coach.input')) !== null) await inBox();
    for (const key of ['coach.starter.week', 'coach.starter.whatif']) expect(screen.queryByRole('button', { name: t(key) })).toBeNull();
    expect(screen.getByRole('button', { name: t('today.chips.why') })).toBeOnTheScreen();
  });

  test('until both are answered no question is shown: none jumps in front of another under a finger', async () => {
    let answer: (value: Answer) => void = () => {};
    const held = new Promise<Answer>((resolve) => (answer = resolve));
    const real = mockGET.getMockImplementation()!;
    mockGET.mockImplementation(async (path: string, init?: unknown) => (path === '/v1/subscription' ? held : real(path, init)));
    try {
      await show();
      await inBox();
      expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
      await act(async () => answer(ok(PAID)));
      const names = readyNames();
      expect(names.slice(0, 3)).toEqual([t('today.chips.why'), t('coach.starter.week'), t('coach.starter.whatif')]);
    } finally {
      mockGET.mockImplementation(real);
    }
  });

  test('both are read from the server', async () => {
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/consents/ai-offer');
    expect(mockGET).toHaveBeenCalledWith('/v1/subscription');
  });
});

test('the starter coach.starter.week sends its question about the call the coach was opened on', async () => {
  const key = 'coach.starter.week';
  mockParams = { decisionId: 'd1' };
  mockSent = ok({ mode: 'MODEL', topic: 'WHY', rule: 'not_toward_goal', reply: WORDS, call: CALL });
  await show();
  expect(mockPOST).not.toHaveBeenCalled();
  await inBox();
  await press(t(key));
  expect(mockPOST).toHaveBeenCalledTimes(1);
  expect(mockPOST).toHaveBeenCalledWith('/v1/coach/messages', { body: { text: t(key), decisionId: 'd1' } });
  expect(screen.getByText(WORDS)).toBeOnTheScreen();
});

test('"What if…" puts the start of the user\'s own question in the box and sends nothing', async () => {
  await show();
  await inBox();
  await press(t('coach.starter.whatif'));
  expect(screen.getByLabelText(t('coach.input')).props.value).toBe(t('coach.starter.whatifStart'));
  expect(mockPOST).not.toHaveBeenCalled();
});

test('without a subscription the free questions end at the paywall: a note and the way to the plans (ADR-091 b)', async () => {
  mockSent = refused(403, 'ENTITLEMENT_REQUIRED');
  await show();
  await send('Why?');
  expect(screen.getByText(t('coach.subscription'))).toBeOnTheScreen();
  await press(t('subscription.seePlans'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { from: 'coach' } }); // K1 (ADR-279 #9): the plans know it was the coach
});

// ADR-092 Ek 2 #1: This week's line looks like the coach's box, so the coach it opens is ready to be written in; opened any other way
// (a chip, the call's button) the keyboard stays down and the conversation is in view.
// ADR-092 Ek 2 #4: the title is set apart by a quiet line once the conversation is scrolled under it, and only then.
test('the head gets its line once the conversation is scrolled under it', async () => {
  await show();
  const head = () => StyleSheet.flatten(screen.getByTestId('coach-head').props.style);
  const list = screen.getByTestId('coach-list');
  expect(head().borderBottomColor).toBe('transparent');
  await act(async () => fireEvent.scroll(list, { nativeEvent: { contentOffset: { y: 5 } } }));
  expect(head().borderBottomColor).toBe(palettes.light.line);
  await act(async () => fireEvent.scroll(list, { nativeEvent: { contentOffset: { y: 0 } } }));
  expect(head().borderBottomColor).toBe('transparent');
});

test('opened from This week\'s line, the box has the keyboard; otherwise not', async () => {
  mockParams = { decisionId: 'd1', write: '1' };
  await show();
  expect(screen.getByLabelText(t('coach.input')).props.autoFocus).toBe(true);
  await screen.unmount();
  mockParams = { decisionId: 'd1' };
  await show();
  expect(screen.getByLabelText(t('coach.input')).props.autoFocus).toBe(false);
});

// K1 (9c-6a, Levent 26 Nov): the box is one line as in y5-e3; the dictation hint is the field's VoiceOver hint, not printed under it.
test('dictation is the keyboard\'s own microphone: the box tells VoiceOver so, takes several lines and nothing hides what is said', async () => {
  await show();
  const box = screen.getByLabelText(t('coach.input'));
  expect(box.props.accessibilityHint).toBe(t('coach.dictate'));
  expect(box.props.multiline).toBe(true);
  expect(box.props.secureTextEntry).toBeFalsy();
});

// ADR-279 (Levent, 11 Dec): without a subscription the coach is rule-based. It answers from the data, on the server, never the model.
describe('without a subscription: the rule-based coach', () => {
  const FREE: Schemas['Subscription'] = { appUserId: PAID.appUserId, active: false };
  const chipNames = ['WHY_CALL', 'THIS_WEEK', 'PROTEIN', 'STEPS', 'TRAINING', 'WEIGHT', 'FOOD_LOGGING', 'WHAT_IF'].map((topic) =>
    t(`coach.free.chip.${topic.toLowerCase()}`),
  );

  test.each([
    ['the server has a model', ok(OFFER)],
    ['the server has none', refused(404, 'NOT_FOUND')],
  ])('%s: the box, and the topics in sight from the start, aside while words are written', async (_, offer) => {
    mockAnswers = { ...mockAnswers, '/v1/subscription': ok(FREE), '/v1/consents/ai-offer': offer };
    await show();
    expect(screen.getByLabelText(t('coach.input'))).toBeOnTheScreen();
    expect(readyNames().slice(0, chipNames.length)).toEqual(chipNames);
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), 'Why'));
    expect(screen.queryByRole('button', { name: chipNames[2] })).toBeNull();
  });

  test("a topic is sent with its own name, and its answer is the app's sentences with the server's numbers, a weight in the person's unit", async () => {
    mockAnswers = { ...mockAnswers, '/v1/subscription': ok(FREE) };
    mockSent = ok({
      mode: 'DETERMINISTIC',
      copyKey: 'coach.free.weight.trend',
      free: {
        topic: 'WEIGHT',
        lines: [
          { key: 'coach.free.weight.trend', weights: { kg: 82.4 } },
          { key: 'coach.free.week.weighIns', numbers: { done: 4, planned: 7 } },
          { key: 'coach.free.not.a.key' },
        ],
      },
    });
    await show();
    await press(t('coach.free.chip.weight'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/coach/messages', { body: { text: t('coach.free.chip.weight'), topic: 'WEIGHT' } });
    expect(screen.getByText(t('coach.free.weight.trend', { kg: t('units.kg', { value: '82.4' }) }))).toBeOnTheScreen();
    expect(screen.getByText(t('coach.free.week.weighIns', { done: 4, planned: 7 }))).toBeOnTheScreen();
    expect(screen.queryByText(/not\.a\.key/)).toBeNull();
    // Nothing to remember without the model, and the engine's mark is not put on every ready answer.
    expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
    expect(screen.queryByText(t('coach.standard'))).toBeNull();
  });

  test("where the rule-based coach stops, the server's card says what the subscription adds; its plans open only on a tap, as the coach's", async () => {
    mockAnswers = { ...mockAnswers, '/v1/subscription': ok(FREE) };
    mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.free.log', free: { topic: 'LOG', lines: [{ key: 'coach.free.log' }], offer: { reason: 'LOG' } } });
    await show();
    await send('had 2 eggs');
    expect(screen.getByText(t('coach.free.log'))).toBeOnTheScreen();
    expect(screen.getByText(t('coach.free.offer.log.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('coach.free.offer.log.body'))).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalled();
    await press(t('coach.free.offer.see'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { from: 'coach' } });
    expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
  });

  test('an answer without a card shows none', async () => {
    mockAnswers = { ...mockAnswers, '/v1/subscription': ok(FREE) };
    mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.free.protein.target', free: { topic: 'PROTEIN', lines: [{ key: 'coach.free.protein.target', numbers: { grams: 150 } }] } });
    await show();
    await press(t('coach.free.chip.protein'));
    expect(screen.getByText(t('coach.free.protein.target', { grams: 150 }))).toBeOnTheScreen();
    expect(screen.queryByTestId('coach-offer')).toBeNull();
  });
});

test("a doctor's matter leads on to saying life got in the way, and the question is nothing to remember (tour O36, O37)", async () => {
  mockSent = ok({ mode: 'MODEL', topic: 'HEALTH', call: CALL });
  await show();
  await send('My knee hurts');
  expect(screen.getByText(t('coach.topic.health'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
  await press(t('today.state.declare'));
  expect(mockPush).toHaveBeenCalledWith('/state');
});

test('words said before are not offered to remember again (tour O43)', async () => {
  mockAnswers = { ...mockAnswers, '/v1/coach/history': ok({ messages: [{ id: 'h1', role: 'USER', text: 'I train early', createdAt: '2026-09-28T08:00:00Z' }] }) };
  await show();
  expect(screen.getByText('I train early')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('coach.remember') })).toBeNull();
});

test('the sheet has its Close (tour O31)', async () => {
  await show();
  expect(within(screen.getByTestId('coach-head')).getByRole('button', { name: t('modal.close') })).toBeOnTheScreen();
});
