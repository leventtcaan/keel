/**
 * The blocks that left Today with K-1586 (the call as a hero, the weigh-in counter, the coach's line and question, the food line, the
 * number tiles, the week strip with its record), on their own (support/OlderBlocks). The tests came here from this-week-screen.test.tsx as they
 * were written there: same answers of the server, same expectations. They hold until K-1591 takes the blocks out of the code.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';
import { weekRecordText } from '@/today/week';
import { progressParams } from '@/progress/params';

import { Saver, WithSaved, banner, publishSave, undoButton } from './support/saved';
import { OlderBlocks } from './support/OlderBlocks';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

// An ordinary week: week 13 of the record, Friday 25 Dec 2026; the week began Monday 21 Dec.
const CONSISTENCY: Schemas['Consistency'] = {
  weekOf: '2026-12-21',
  training: { planned: 3, done: 2 },
  protein: { planned: 4, done: 3 },
  steps: { planned: 5, done: 5 },
  weighIns: { planned: 7, done: 6 },
  planned: 19,
  done: 16,
  percent: 84,
  record: { onTrackWeeks: 11, countedWeeks: 12, currentRun: 4, forgivenWeeks: 1 },
  weeks: [],
};
const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-21',
  action: { type: 'STOP_LOAD_INCREASE' } as Schemas['Decision']['action'],
  reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' } }],
  confidence: 'HIGH',
  nextReview: '2027-01-04',
  nextCallOn: '2026-12-28',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});
const CALORIES_CHANGE: Schemas['DecisionChange'] = { what: 'CALORIES', before: { targetKcal: 2100 }, after: { targetKcal: 1850 } };
const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  today: '2026-12-25',
  weekOf: '2026-12-21',
  source: 'GENERATED',
  days: [
    { id: 'a', nameKey: 'programDays.full_body_a.name', weekday: 'MONDAY', exercises: [] },
    { id: 'b', nameKey: 'programDays.full_body_b.name', weekday: 'WEDNESDAY', exercises: [] },
    {
      id: 'c',
      nameKey: 'programDays.full_body_a.name',
      weekday: 'FRIDAY',
      exercises: [
        { exerciseId: 'squat', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 80, nextReps: 8 },
        { exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 72.5, nextReps: 9 },
        { exerciseId: 'lat_pulldown', baseSets: 3, sets: 3, reps: { min: 8, max: 12 }, targetRir: 1 },
        { exerciseId: 'plank', baseSets: 2, sets: 2, reps: { min: 30, max: 60 }, targetRir: 1 },
      ],
    },
  ],
  cardio: {
    source: 'GENERATED',
    minutes: 30,
    sessionsPerWeek: 3,
    sessions: [{ weekday: 'FRIDAY', place: 'AFTER_LIFT' }],
    doneThisWeek: 1,
    afterLiftOverLine: false,
  },
  week: [
    { programDayId: 'a', date: '2026-12-21', exerciseIds: [] },
    { programDayId: 'b', date: '2026-12-23', exerciseIds: [] },
    { programDayId: 'c', date: '2026-12-25', exerciseIds: ['squat', 'bench_press', 'lat_pulldown', 'plank'] },
  ],
};
const WORKOUTS: Schemas['Workout'][] = [
  { id: 'w1', clientId: 'c1', startedAt: '2026-12-21T12:00:00Z', endedAt: '2026-12-21T13:00:00Z', programDayId: 'a', sets: [] },
  { id: 'w2', clientId: 'c2', startedAt: '2026-12-23T12:00:00Z', endedAt: '2026-12-23T13:00:00Z', programDayId: 'b', sets: [] },
];
const WEIGH_INS = [{ id: 'x', clientId: 'cx', measuredAt: '2026-12-22T07:00:00Z', kg: 80.3, source: 'MANUAL' }];

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockPost: Answer = ok({});
let mockDeleteAnswer: Answer | 'offline' = { response: new Response(null, { status: 204 }) };
const mockDELETE = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockDeleteAnswer === 'offline') throw new TypeError('Network request failed');
  return mockDeleteAnswer;
});
const mockAdopt = jest.fn(async (_workout: Schemas['Workout']) => {});
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => mockPost);
const mockPush = jest.fn();
const mockNavigate = jest.fn();
// The screen read again on focus, as expo-router does each time it comes into view.
let mockRefocus: () => void = () => {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), navigate: (...args: unknown[]) => mockNavigate(...args) },
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockRefocus = effect;
      effect();
    }, [effect]);
  },
}));
const mockServices = {
  api: { GET: mockGET, POST: mockPOST, DELETE: mockDELETE },
  adoptWorkout: (workout: Schemas['Workout']) => mockAdopt(workout),
  syncHealth: jest.fn(async () => 0),
  queue: { drain: jest.fn(async () => {}) },
  report: () => {},
  reminders: { keepRestUntil: jest.fn(async () => {}), keepFirstCall: jest.fn(async () => {}), keepWeighInWeek: jest.fn(async () => {}), era: () => 0 },
  state: { keep: jest.fn(async () => {}), back: jest.fn(async () => {}) },
  opens: { previous: async () => null },
  // The phone's own records: a workout under way (K-405, K-961).
  workoutRecords: jest.fn(async (): Promise<unknown[]> => []),
  // The program the Train tab keeps for offline (K-405): none unless a test keeps one.
  training: { keptProgram: jest.fn(async (): Promise<Schemas['Program'] | null> => null) },
};
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => mockUnits,
}));
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
afterEach(() => {
  mockUnits = 'METRIC';
});

const REAL = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;
/** The phone's clock: only the date is fake, timers are real. */
const onPhone = (now: Date) => jest.useFakeTimers({ now, doNotFake: [...REAL] });
afterAll(() => jest.useRealTimers());

function ordinaryWeek() {
  onPhone(new Date(2026, 11, 25, 9, 0)); // Friday 25 Dec 2026, morning
  mockAnswers = {
    '/v1/consistency': ok(CONSISTENCY),
    '/v1/decisions/current': ok(decision()),
    '/v1/program': ok(PROGRAM),
    '/v1/workouts': ok(WORKOUTS),
    '/v1/weigh-ins': ok(WEIGH_INS),
    '/v1/first-weeks': refused(404, 'NOT_FOUND'),
  };
}
function firstWeek() {
  onPhone(new Date(2026, 9, 12, 9, 0)); // Monday 12 Oct 2026: onboarding finished today
  mockAnswers = {
    '/v1/consistency': refused(404, 'NOT_FOUND'),
    '/v1/decisions/current': refused(404, 'NOT_FOUND'),
    '/v1/program': ok({ ...PROGRAM, today: '2026-10-12', weekOf: '2026-10-12', week: [{ programDayId: 'b', date: '2026-10-14', exerciseIds: [] }, { programDayId: 'c', date: '2026-10-16', exerciseIds: [] }] }),
    '/v1/workouts': ok([]),
    '/v1/weigh-ins': ok([]),
    '/v1/first-weeks': ok({ week: 1, risk: [], readsRisk: false, training: true, firstCallOn: '2026-10-19' }),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockServices.training.keptProgram.mockImplementation(async () => null);
  mockPost = ok({});
  mockDeleteAnswer = { response: new Response(null, { status: 204 }) };
  ordinaryWeek();
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <OlderBlocks />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
// The first render compiles what it draws: paid once here, under its own budget (as today-screen.test.tsx).
beforeAll(async () => {
  ordinaryWeek();
  await show();
  await screen.unmount();
}, 30_000);
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const day = (date: string) => screen.getByTestId(`day-${date}`).props.accessibilityLabel as string;
// The hero as a screen reader meets it: the call's label and its line are what it reads, "Open the call" is its hint (user test 10 Oct review).
const heroSpoken = `${t('decision.stop_load_increase.label')}. ${t('decision.stop_load_increase.plateau.title')}`;
const hero = () => screen.getByRole('button', { name: heroSpoken });

describe('an ordinary week', () => {
  test("the strip: the server's week, Monday to Sunday; trained ✓, logged, planned; an empty day says nothing", async () => {
    await show();
    expect(screen.getByText(t('thisWeek.onTrack', { onTrack: 11, counted: 12 }))).toBeOnTheScreen();
    expect(day('2026-12-21')).toBe('Monday, trained');
    expect(day('2026-12-22')).toBe('Tuesday, logged');
    expect(day('2026-12-24')).toBe('Thursday');
    expect(day('2026-12-25')).toBe('Friday, planned, today');
    expect(day('2026-12-27')).toBe('Sunday');
    // The week the server counted: the workouts and weigh-ins from its Monday to today.
    expect(mockGET).toHaveBeenCalledWith('/v1/workouts', { params: { query: { from: '2026-12-21', to: '2026-12-25' } } });
    expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins', { params: { query: { from: '2026-12-21', to: '2026-12-25' } } });
  });

  test("the hero: the call's label and one line, the next call's day and the days to it, from the server's date", async () => {
    await show();
    expect(hero()).toBeOnTheScreen();
    expect(screen.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.nextCall', { day: 'Monday' }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.inDays', { count: 3 }))).toBeOnTheScreen();
  });

  // 9c-3 (ADR-094 §3): the call's foot is set apart by space, not by a ruled line.
  test("the next call's line sits under the call with no ruled line above it", async () => {
    await show();
    const foot = screen.getByText(t('thisWeek.hero.nextCall', { day: 'Monday' })).parent;
    expect(StyleSheet.flatten(foot?.props.style)?.borderTopWidth).toBeUndefined();
  });

  // K-1048: no empty band over the title. The arrow is the block's mark, not a control, so it is the height of its glyph, not of a
  // touch target; the prototype's "This week's call" label is left out to hold the home first view to 40 words (ADR-069 #4).
  test("the hero's top row is only as tall as the arrow: it reserves no touch target's height, and its label is beside it", async () => {
    await show();
    const hero = within(screen.getByTestId('hero'));
    const mark = hero.getByTestId('decision-mark');
    const style = StyleSheet.flatten(mark.props.style);
    expect(style.minHeight).toBeUndefined();
    expect(style.minWidth).toBeUndefined();
    // The row holds the arrow and a plain spacer, not an empty label.
    expect(StyleSheet.flatten(mark.parent?.props.style)).toMatchObject({ flexDirection: 'row' });
    // K1 (ADR-111 #1, Levent 30 Nov: the call is the screen's hero): "This week's call" is back over the call, beside the arrow.
    expect(hero.getByText(t('today.call.eyebrow'))).toBeOnTheScreen();
    expect(hero.queryByText('')).toBeNull();
    // The call's label is the block's title, directly under the row.
    expect(hero.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();
  });

  // ADR-111 #1 (Levent, 30 Nov: "This week's call" had no weight; the app is named after it): the call is the screen's hero, on a ground
  // of its own (the selection's soft petrol, never the primary button's solid fill), its label above it and its title in the large serif.
  test("the call is the screen's hero: its own ground, its label, the large serif", async () => {
    await show();
    const hero = screen.getByTestId('hero');
    expect(StyleSheet.flatten(hero.props.style)).toMatchObject({ backgroundColor: palettes.light.accentSoft, borderColor: palettes.light.accent });
    expect(within(hero).getByText(t('today.call.eyebrow'))).toBeOnTheScreen();
    expect(within(hero).getByText(t('decision.stop_load_increase.label'))).toHaveStyle({ fontSize: tokens.type.decisionHero });
  });

  test('the next call tomorrow and today are said so', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ nextCallOn: '2026-12-26' }));
    await show();
    expect(screen.getByText(t('thisWeek.hero.nextCall', { day: 'Saturday' }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.tomorrow'))).toBeOnTheScreen();
  });

  test('the call opens on its own screen (K-978), by navigating: a second tap goes to the same screen, not a second one', async () => {
    await show();
    const chevron = hero();
    await act(async () => {
      fireEvent.press(chevron);
      fireEvent.press(chevron);
    });
    expect(mockNavigate).toHaveBeenCalledWith('/call');
    expect(mockPush).not.toHaveBeenCalled(); // nothing retired opens, and no stack of calls
  });
});

// K-1276 (ADR-098 #4): the server's mid-week questions, one calm row low on the screen, off the first view; an answer never changes the call (U2).
describe("the coach's question row (K-1276)", () => {
  const source = { tag: 'EXPERIENCE' } as Schemas['Prompt']['source'];
  const STEPS: Schemas['Prompt'] = { rule: 'steps_dropped', key: '2026-12-21', copyKey: 'prompt.steps_dropped', choices: ['BUSY', 'LESS'], source };
  const MISSED: Schemas['Prompt'] = { rule: 'sessions_missed', key: '2026-12-21', copyKey: 'prompt.sessions_missed', choices: ['FIXED_TIME', 'LIFE', 'NOT_NOW'], source };
  const reads = (path: string) => mockGET.mock.calls.filter(([p]) => p === path).length;

  test('an answer is sent once and the call stays: no other write, the call is not read again, the hero is as it was (U2)', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    mockPost = ok({ replyCopyKey: 'prompt.steps_dropped.reply.less' });
    await show();
    const callReads = reads('/v1/decisions/current');
    await press(t('prompt.steps_dropped.choice.less'));
    expect(mockPOST).toHaveBeenCalledTimes(1);
    expect(mockPOST).toHaveBeenCalledWith('/v1/prompts/{rule}/answers', { params: { path: { rule: 'steps_dropped' } }, body: { key: '2026-12-21', choice: 'LESS' } });
    expect(mockDELETE).not.toHaveBeenCalled();
    expect(reads('/v1/decisions/current')).toBe(callReads);
    expect(screen.getByText(t('prompt.steps_dropped.reply.less'))).toBeOnTheScreen();
    expect(hero()).toBeOnTheScreen();
  });

  test('calm: the quiet surface, no red, no streak or count words', async () => {
    mockAnswers['/v1/prompts'] = ok([MISSED]);
    await show();
    const row = screen.getByTestId('coach-question');
    expect(StyleSheet.flatten(row.props.style)?.backgroundColor).toBe(palettes.light.surface);
    expect(JSON.stringify(screen.toJSON()).split('coach-question')[1]).not.toMatch(/streak|badge|in a row|\d+ missed/i);
  });
});

describe("the first week (ADR-077 #1, Ek 2)", () => {
  beforeEach(firstWeek);

  test('"Week 1 · Counted by week"; the week from the program\'s sessions; nothing done yet, nothing red', async () => {
    await show();
    expect(screen.getByText(t('thisWeek.week', { week: 1 }))).toBeOnTheScreen();
    // K1 (ADR-111 Ek 3 #5): no "Counted by week" line before a week is counted.
    expect(screen.queryByText(t('thisWeek.countedByWeek'))).toBeNull();
    expect(day('2026-10-12')).toBe('Monday, today');
    expect(day('2026-10-14')).toBe('Wednesday, planned');
    expect(mockGET).toHaveBeenCalledWith('/v1/workouts', { params: { query: { from: '2026-10-12', to: '2026-10-12' } } });
  });

  test('the hero: "First week · Weigh in most mornings · First call Monday, 7 days", the day the server named', async () => {
    await show();
    expect(screen.getByText(t('thisWeek.hero.start'))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.firstWeek'))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.weighIn'))).toBeOnTheScreen();
    // K1 (ADR-111 Ek 3 #4): a week away, the day's name alone reads as today (it is Monday): the date says which Monday.
    expect(screen.getByText(t('thisWeek.hero.firstCall', { day: 'Mon, Oct 19' }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.inDays', { count: 7 }))).toBeOnTheScreen();
  });

  // ADR-111 Ek 3 #1-#2: one door to the weigh-in and one place for its count, as in the call's state: the hero.
  test('the hero has the weigh-ins so far and Weigh in; the foot has only "Life got in the way?"; the food card no weigh-in tile', async () => {
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 1, trendMinWeighIns: 7, trendReady: false });
    await show();
    const block = within(screen.getByTestId('hero'));
    expect(block.getByText(t('thisWeek.hero.weighIns'))).toBeOnTheScreen();
    expect(block.getByText(t('progress.weight.count', { count: 1, min: 7 }))).toBeOnTheScreen();
    expect(block.getByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeOnTheScreen();
    expect(screen.getAllByText(t('progress.weight.count', { count: 1, min: 7 }))).toHaveLength(1);
    expect(screen.queryByTestId('number-weight')).toBeNull();
    expect(screen.queryByTestId('week-action-weigh-in')).toBeNull();
    expect(screen.getByTestId('week-action-life')).toBeOnTheScreen();
  });

  test('the hero\'s Weigh in opens the weigh-in', async () => {
    await show();
    await fireEvent.press(within(screen.getByTestId('hero')).getByRole('button', { name: t('thisWeek.counter.weighIn') }));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });
});

// ADR-092 Ek 2 #1 (Levent, 26 Nov; 9c-6b-1): the coach is reached from under the week's call by one line, no tab. Levent saw the
// row with two and with three of the day's questions and kept the line alone: the questions read unrelated to a user here.
describe("the coach's line under the call (ADR-092 Ek 2 #1)", () => {
  const line = () => screen.getByRole('button', { name: t('coach.input') });
  // The line is the coach's free-text box: only while the server has a model (K-1282); these tests are of a server that has one.
  beforeEach(() => {
    mockAnswers['/v1/consents/ai-offer'] = ok({ provider: 'OpenAI', dataTypes: ['COACH_QUESTION'] });
  });

  test.each([
    ['its AI offer is 404', refused(404, 'NOT_FOUND')],
    ['its AI offer could not be read', 'offline' as const],
  ])('no model (%s): no line under the call or the locked call (K-1282)', async (_, offer) => {
    mockAnswers['/v1/consents/ai-offer'] = offer;
    await show();
    expect(screen.getByRole('button', { name: heroSpoken })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('coach.input') })).toBeNull();
  });

  test('one line under the call, in the words of the coach\'s own box; no ready questions beside it', async () => {
    await show();
    expect(line()).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: t('coach.input') })).toHaveLength(1);
    for (const chip of ['today.chips.why', 'today.chips.swap', 'today.chips.weighIn', 'today.chips.start', 'coach.meal.chip']) {
      expect(screen.queryByText(t(chip))).toBeNull();
    }
  });

  test('opens the coach about this call, ready to write in; the plan is not touched from here', async () => {
    await show();
    await fireEvent.press(line());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/coach', params: { decisionId: decision().id, write: '1' } });
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockDELETE).not.toHaveBeenCalled();
  });

  test('a call not unlocked: the line opens the coach on no call (its words stay locked, ADR-091 Ek 1)', async () => {
    mockAnswers['/v1/decisions/current'] = ok(LOCKED);
    await show();
    await fireEvent.press(line());
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/coach', params: { write: '1' } });
  });
});

describe('Monday, the check-in open (#home-mon)', () => {
  beforeEach(() => {
    onPhone(new Date(2026, 11, 28, 8, 0)); // Monday 28 Dec 2026
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, weekOf: '2026-12-28' });
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'HUNGER' }], answered: false });
  });

  test('"Open your call": the call is ready, one question first; the tap opens the check-in', async () => {
    mockAnswers['/v1/first-weeks'] = ok({ week: 4, risk: [], readsRisk: false, training: true, contentKey: 'first_weeks.week4' });
    await show();
    expect(within(screen.getByTestId('hero')).getByText(t('thisWeek.hero.today'))).toBeOnTheScreen();
    expect(screen.getAllByText(t('thisWeek.week', { week: 4 })).length).toBeGreaterThan(0);
    expect(screen.getByText(`${t('thisWeek.hero.monday.ready', { week: 4 })} ${t('thisWeek.hero.monday.one')}`)).toBeOnTheScreen();
    await press(t('thisWeek.hero.monday.openLabel'));
    expect(mockPush).toHaveBeenCalledWith('/check-in');
    // Last week's call waits behind the check-in: one hero.
    expect(screen.queryByText(t('decision.stop_load_increase.label'))).toBeNull();
  });

  test('back after a gap: the check-in is open, so the hero says Today, never the earlier day the check-in week is named by (B15)', async () => {
    onPhone(new Date(2026, 11, 31, 8, 0)); // Thursday 31 Dec 2026, check-in day Monday
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'HUNGER' }], answered: false });
    await show();
    expect(within(screen.getByTestId('hero')).getByText(t('thisWeek.hero.today'))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.schedule.dayName.MONDAY'))).toBeNull();
  });

  test('two questions, said as two; past the first eight weeks, no week number', async () => {
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'HUNGER' }, { kind: 'SLEEP' }], answered: false });
    await show();
    expect(screen.getByText(`${t('thisWeek.hero.monday.readyNoWeek')} ${t('thisWeek.hero.monday.other', { count: 2 })}`)).toBeOnTheScreen();
  });

  test('answered: the new call is the hero again', async () => {
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [], answered: true });
    await show();
    expect(screen.queryByRole('button', { name: t('thisWeek.hero.monday.openLabel') })).toBeNull();
    expect(screen.getByText(t('decision.stop_load_increase.label'))).toBeOnTheScreen();
  });
});

describe('the hero is one tap (user test 10 Oct)', () => {
  test("the whole block opens the call: its label, its line and the next call's day, not only the arrow", async () => {
    await show();
    for (const text of [t('decision.stop_load_increase.label'), t('decision.stop_load_increase.plateau.title'), t('thisWeek.hero.nextCall', { day: 'Monday' })]) {
      mockNavigate.mockClear();
      await act(async () => {
        fireEvent.press(screen.getByText(text));
      });
      expect(mockNavigate).toHaveBeenCalledWith('/call');
    }
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('a screen reader reads the call, not only "Open the call": its label and its line are the name, the hint says what the tap does', async () => {
    await show();
    expect(screen.getByHintText(t('thisWeek.hero.openCall'))).toBe(hero());
    expect(screen.queryByRole('button', { name: t('thisWeek.hero.openCall') })).toBeNull();
  });

  test('a call not applied yet is read with its line too, and its action stays a button of its own', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    expect(hero()).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('thisWeek.hero.useCall') })).toBeOnTheScreen();
  });

  test('the block is one control to a screen reader (the arrow is its mark, not a second button)', async () => {
    await show();
    expect(screen.getAllByRole('button', { name: heroSpoken })).toHaveLength(1);
    expect(screen.getAllByHintText(t('thisWeek.hero.openCall'))).toHaveLength(1);
  });

  test('a call not applied yet (pending): it says so, with the one action that applies it; the whole block still opens the call', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    expect(screen.getByText(t('thisWeek.hero.pending'))).toBeOnTheScreen();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
    expect(screen.queryByText(t('thisWeek.hero.nextCall', { day: 'Monday' }))).toBeNull(); // one action in the foot, not two things to read
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('thisWeek.hero.useCall'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/apply', { params: { path: { id: 'd1' } } });
    expect(screen.queryByText(t('thisWeek.hero.pending'))).toBeNull();
    expect(screen.getByText(t('thisWeek.hero.nextCall', { day: 'Monday' }))).toBeOnTheScreen();
  });

  test('"Use this call" is not silent: the banner says the call is applied and what moved, and Undo takes the call back', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' }, changes: [CALORIES_CHANGE] }));
    await show();
    expect(banner()).toBeNull();
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('thisWeek.hero.useCall'));
    expect(screen.getByText(t('today.call.appliedLead'))).toBeOnTheScreen();
    expect(screen.getByText(t('callScreen.changes.spoken', { what: t('callScreen.changes.label.CALORIES'), from: t('callScreen.changes.kcal', { kcal: '2,100' }), to: t('callScreen.changes.kcal', { kcal: '1,850' }) }))).toBeOnTheScreen();
    await act(async () => fireEvent.press(undoButton()));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/undo', { params: { path: { id: 'd1' } } });
  });

  test('a call that did not apply (no connection) has no banner', async () => {
    mockPOST.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    await press(t('thisWeek.hero.useCall'));
    expect(banner()).toBeNull();
  });

  test('the action on a call not applied is its own control: pressing it does not open the call', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    await press(t('thisWeek.hero.useCall'));
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe("a call declined: last week's plan kept (K-963, user test 8 Oct)", () => {
  beforeEach(() => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' } }));
  });

  test('"Use this call" on a call the user kept off the plan is the quiet kind of button (U2), on a pending one the primary', async () => {
    const p = palettes.light;
    await show();
    expect(screen.getByRole('button', { name: t('thisWeek.hero.useCall') })).not.toHaveStyle({ backgroundColor: p.accentInk });
    await screen.unmount();
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    expect(screen.getByRole('button', { name: t('thisWeek.hero.useCall') })).toHaveStyle({ backgroundColor: p.accentInk });
  });

  test('"Not applied · Use this call": one tap uses the call after all, and the week reads again', async () => {
    await show();
    expect(screen.getByText(t('thisWeek.hero.notApplied'))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.notAppliedShort'))).toBeOnTheScreen();
    mockAnswers['/v1/decisions/current'] = ok(decision());
    await press(t('thisWeek.hero.useCall'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/decisions/{id}/apply', { params: { path: { id: 'd1' } } });
    expect(screen.queryByText(t('thisWeek.hero.notApplied'))).toBeNull();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
  });

  test('not used (no connection): said so, and the button stays', async () => {
    mockPOST.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await show();
    await press(t('thisWeek.hero.useCall'));
    expect(screen.getByText(t('today.call.applyFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('thisWeek.hero.useCall') })).toBeOnTheScreen();
  });

  test('not used is said for that read only: read again, the call is a new try', async () => {
    mockPOST.mockImplementationOnce(async () => {
      throw new TypeError('Network request failed');
    });
    await show();
    await press(t('thisWeek.hero.useCall'));
    expect(screen.getByText(t('today.call.applyFailed'))).toBeOnTheScreen();
    // Each read is parsed anew: the same call, a new object.
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'DECLINED' } }));
    await act(async () => mockRefocus());
    expect(screen.queryByText(t('today.call.applyFailed'))).toBeNull();
    expect(screen.getByRole('button', { name: t('thisWeek.hero.useCall') })).toBeOnTheScreen();
  });
});

const LOCKED: Schemas['LockedDecision'] = { id: 'd9', madeOn: '2026-12-21', weekOf: '2026-12-21', nextCallOn: '2026-12-28', locked: true };

describe('a call not unlocked (ADR-091 Ek 1, K-1202): ready, and nothing of what it says', () => {
  beforeEach(() => {
    mockAnswers['/v1/decisions/current'] = ok(LOCKED);
  });

  test('the hero says the call is ready, for which week, and has one button, to the plans', async () => {
    await show();
    const block = within(screen.getByTestId('hero'));
    expect(block.getByText(t('lockedCall.title'))).toBeOnTheScreen();
    expect(block.getByText(t('lockedCall.line', { date: 'Mon, Dec 21' }))).toBeOnTheScreen();
    expect(block.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(block.getByRole('button', { name: t('subscription.seePlans') }));
    // The plans open on this call's week: the paywall's hero is the person's own call (ADR-094 Ek 8 #2).
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { week: LOCKED.weekOf } });
  });

  test("the next call's standing under it (K-1458, ADR-252): what it waits on, never this call", async () => {
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, readiness: { callOn: '2026-12-28', ready: false, waitingOn: 'fat_estimate_needed', from: '2026-12-28' } });
    await show();
    expect(within(screen.getByTestId('hero')).getByTestId('readiness')).toHaveTextContent(t('thisWeek.readiness.waist', { day: 'Monday', date: 'Mon, Dec 28' }));
  });

  test('weigh-ins short, on a locked card with no counter: said without naming a week', async () => {
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, readiness: { callOn: '2026-12-28', ready: false, waitingOn: 'data_insufficient', from: '2027-01-04' } });
    await show();
    expect(within(screen.getByTestId('hero')).getByTestId('readiness')).toHaveTextContent(t('thisWeek.readiness.weighIns', { day: 'Monday' }));
  });

  // The next call can read a thinner week (the window flexes, K-1204) while this week's block still asks for mornings: "is in" would
  // contradict what the open call said a moment before ("2 more before Monday's call"), K-1496.
  const block = (weighedDays: string[]): Schemas['WeighInWeek'] => ({ from: '2026-12-22', to: '2026-12-28', weighedDays, needed: 4 });
  const ready = { callOn: '2026-12-28', ready: true };

  test('ready but the week\'s weigh-ins short: it says more weigh-ins are needed, not that everything is in (K-1496)', async () => {
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, readiness: ready, weighInWeek: block(['2026-12-22', '2026-12-24']) });
    await show();
    const line = within(screen.getByTestId('hero')).getByTestId('readiness');
    expect(line).toHaveTextContent(t('thisWeek.readiness.weighIns', { day: 'Monday' }));
    expect(screen.queryByText(t('thisWeek.readiness.ready', { day: 'Monday' }))).toBeNull();
  });

  test('ready and the week\'s weigh-ins in: everything is in', async () => {
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, readiness: ready, weighInWeek: block(['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']) });
    await show();
    expect(within(screen.getByTestId('hero')).getByTestId('readiness')).toHaveTextContent(t('thisWeek.readiness.ready', { day: 'Monday' }));
  });

  test('no action, no number, no reason, no way to use it, no next call day', async () => {
    await show();
    const block = within(screen.getByTestId('hero'));
    expect(block.queryByText(t('thisWeek.hero.useCall'))).toBeNull();
    expect(block.queryByText(t('decision.stop_load_increase.plateau.title'))).toBeNull();
    expect(block.queryByText(/kcal|kg|\d+ days|Next call/)).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/credit/i);
  });

  test('a hero that is not a call is not mistaken for one: Monday with the check-in open still comes first', async () => {
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-21', answered: false, questions: [{ kind: 'WEEK_FEEL' }] });
    await show();
    expect(screen.queryByText(t('lockedCall.title'))).toBeNull();
    expect(screen.getByText(t('thisWeek.hero.monday.open'))).toBeOnTheScreen();
  });
});

describe('without the health data consent (ADR-072 Ek 1: no consent, no line)', () => {
  beforeEach(() => {
    for (const path of ['/v1/consistency', '/v1/decisions/current', '/v1/first-weeks', '/v1/weigh-ins', '/v1/days/{day}/budget']) {
      mockAnswers[path] = refused(403, 'CONSENT_REQUIRED');
    }
  });

  test('the calls are off, with the way to Settings; no record, no "Counted by week"', async () => {
    await show();
    expect(screen.getByText(t('thisWeek.hero.callsOff'))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.hero.train'))).toBeOnTheScreen();
    expect(screen.queryByText(t('thisWeek.countedByWeek'))).toBeNull();
    expect(screen.queryByText(/weeks on track/)).toBeNull();
    await press(t('thisWeek.hero.settingsLabel'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'consent' } });
    // The training still shows on the strip: it is not health data.
    expect(day('2026-12-21')).toBe('Monday, trained');
  });
});

describe('a week paused (K-518): the state is the hero', () => {

  test('the check-in open in a paused week: "Open your call", one block; the check-in asks whether the state still holds', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-12-22' });
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'STATE_STILL' }], answered: false });
    await show();
    expect(screen.queryByRole('button', { name: t('today.state.back') })).toBeNull();
    await press(t('thisWeek.hero.monday.openLabel'));
    expect(mockPush).toHaveBeenCalledWith('/check-in');
  });
});

const BUDGET = (low: number, high: number): Schemas['DayBudget'] => ({
  day: '2026-12-25',
  targetKcal: 2300,
  targetProteinG: 140,
  eaten: { kcal: { low: 0, high: 0 }, proteinG: { low: 0, high: 0 }, carbsG: { low: 0, high: 0 }, fatG: { low: 0, high: 0 } },
  left: { kcal: { low, high }, proteinG: { low: 60, high: 80 } },
});

describe("today's workout (#home)", () => {

  test("one today on the whole screen: the hero's days to the next call and the week's logs read the server's day, not the phone's", async () => {
    onPhone(new Date(2026, 11, 26, 0, 30)); // Saturday 00:30 on the phone; the user's calendar is still Friday
    await show();
    expect(screen.getByText(t('thisWeek.hero.inDays', { count: 3 }))).toBeOnTheScreen(); // 28 Dec from Friday 25, not from Saturday
    expect(mockGET).toHaveBeenCalledWith('/v1/workouts', { params: { query: { from: '2026-12-21', to: '2026-12-25' } } });
    expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins', { params: { query: { from: '2026-12-21', to: '2026-12-25' } } });
  });
});

describe('the food line', () => {
  const range = (low: string | number, high: string | number) => `${t('format.range', { low, high })} ${t('food.budget.kcalUnit')}`;
  const single = (value: string) => t('food.budget.single', { value, unit: t('food.budget.kcalUnit') });

  test('"Food left" as ONE number (ADR-090 #5); the line opens the day\'s food, "Log" opens the meal (ADR-086)', async () => {
    mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(1240, 1480));
    await show();
    expect(screen.getByText(t('thisWeek.food.left'))).toBeOnTheScreen();
    expect(screen.getByText(single('1,360'))).toBeOnTheScreen();
    expect(screen.queryByText(range('1,240', '1,480'))).toBeNull();
    await press(t('thisWeek.food.lineLabel', { lead: t('thisWeek.food.left'), amount: single('1,360') }));
    expect(mockNavigate).toHaveBeenCalledWith('/food'); // K1 (K-1273): the Food tab, not a pushed page
    expect(mockPush).not.toHaveBeenCalledWith('/food');
    expect(mockPush).not.toHaveBeenCalledWith('/meal');
    mockPush.mockClear();
    mockNavigate.mockClear();
    await press(t('thisWeek.food.logLabel'));
    expect(mockPush).toHaveBeenCalledWith('/meal');
    expect(mockNavigate).not.toHaveBeenCalledWith('/food');
  });

  test("a meal logged, the number comes down with the server's range; the range itself is in a tap's detail", async () => {
    mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(610, 720));
    await show();
    expect(screen.getByText(single('665'))).toBeOnTheScreen();
    expect(screen.queryByText(t('thisWeek.food.range', { range: range(610, 720) }))).toBeNull();
    await press(t('thisWeek.food.showRange'));
    expect(screen.getByText(t('thisWeek.food.range', { range: range(610, 720) }))).toBeOnTheScreen();
    await press(t('thisWeek.food.hideRange'));
    expect(screen.queryByText(t('thisWeek.food.range', { range: range(610, 720) }))).toBeNull();
  });

  test('the starting target is exact: one number and no range to open', async () => {
    mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(2300, 2300));
    await show();
    expect(screen.getByText(single('2,300'))).toBeOnTheScreen();
    expect(screen.queryByTestId('food-line-detail')).toBeNull();
  });

  test('after the first call, nothing eaten: "Food left" too, as in the first week (one name for the number)', async () => {
    mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(2300, 2300));
    await show();
    expect(screen.getByText(t('thisWeek.food.left'))).toBeOnTheScreen();
  });

  describe('the first week (no call yet): the budget the server works out from the starting target (K-997)', () => {
    const FIRST_WEEK_BUDGET = (left: { low: number; high: number }, eaten: { low: number; high: number } = { low: 0, high: 0 }): Schemas['DayBudget'] => ({
      day: '2026-10-12',
      targetKcal: 2100,
      targetProteinG: 114,
      eaten: { kcal: eaten, proteinG: { low: 0, high: 0 }, carbsG: { low: 0, high: 0 }, fatG: { low: 0, high: 0 } },
      left: { kcal: left, proteinG: { low: 150, high: 150 } },
    });
    beforeEach(() => firstWeek());

    test('nothing eaten yet: "Food left" (the name does not flip at the first meal, K-1013) with the one number, from the budget route, and Log', async () => {
      mockAnswers['/v1/days/{day}/budget'] = ok(FIRST_WEEK_BUDGET({ low: 2100, high: 2100 }));
      await show();
      expect(screen.getByText(t('thisWeek.food.left'))).toBeOnTheScreen();
      expect(screen.getByText(t('food.budget.single', { value: '2,100', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
      expect(mockGET).toHaveBeenCalledWith('/v1/days/{day}/budget', { params: { path: { day: '2026-10-12' } } });
      await press(t('thisWeek.food.lineLabel', { lead: t('thisWeek.food.left'), amount: '2,100 kcal' }));
      expect(mockNavigate).toHaveBeenCalledWith('/food'); // K1 (K-1273)
    });

    test('a meal logged: "Food left" as the server\'s range, nothing taken off on the phone', async () => {
      mockAnswers['/v1/days/{day}/budget'] = ok(FIRST_WEEK_BUDGET({ low: 1480, high: 1620 }, { low: 480, high: 620 }));
      await show();
      expect(screen.getByText(t('thisWeek.food.left'))).toBeOnTheScreen();
      expect(screen.getByText(single('1,550'))).toBeOnTheScreen();
    });

    test('the food line is read from the budget route, not the starting route (which now gives only the steps target, K-1206)', async () => {
      mockAnswers['/v1/days/{day}/budget'] = ok(FIRST_WEEK_BUDGET({ low: 2100, high: 2100 }));
      mockAnswers['/v1/targets/starting'] = ok({ targetKcal: 1900, proteinG: 114, stepsPerDay: 7000 });
      await show();
      expect(screen.getByText(t('food.budget.single', { value: '2,100', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
      expect(screen.queryByText(t('food.budget.single', { value: '1,900', unit: t('food.budget.kcalUnit') }))).toBeNull();
    });

    test('no starting target (404: no profile, or no weigh-in): no line, and no complaint', async () => {
      await show();
      expect(screen.queryByTestId('food-line')).toBeNull();
      expect(screen.queryByTestId('food-locked')).toBeNull();
      expect(screen.queryByText(t('today.failed'))).toBeNull();
    });
  });

  test('no budget at all: no line', async () => {
    await show();
    expect(screen.queryByTestId('food-line')).toBeNull();
    expect(screen.queryByTestId('food-locked')).toBeNull();
  });
});

describe("today's numbers (K-1206): on the first screen, under the hero", () => {
  const HEALTH = { weighIns: 0, stepsToday: 6240 } as never;
  const trendAnswers = () => {
    mockAnswers['/v1/days/{day}/budget'] = ok({ ...BUDGET(1240, 1480), eaten: { ...BUDGET(0, 0).eaten, proteinG: { low: 60, high: 80 } } });
    mockAnswers['/v1/targets'] = ok({ stepsPerDay: 10000, trainingSessionsPerWeek: 3 });
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 20, trendMinWeighIns: 7, trendReady: true });
    mockAnswers['/v1/weight-trend'] = ok([
      { day: '2026-12-04', kg: 81 },
      { day: '2026-12-25', kg: 80.3 },
    ]);
  };

  test('food left with Log, protein, steps and the weight trend, from the parts the server and Apple Health gave', async () => {
    trendAnswers();
    mockServices.syncHealth.mockResolvedValueOnce(HEALTH);
    await show();
    expect(screen.getByText(t('food.budget.single', { value: '1,360', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.numbers.protein', { eaten: '70', target: '140' }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.numbers.steps', { steps: '6,240', target: '10,000' }))).toBeOnTheScreen();
    expect(screen.getByText(t('units.kg', { value: '80.3' }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('thisWeek.food.logLabel') })).toBeOnTheScreen();
  });

  test('the trend is read over the chart window, and only once the server says it is ready', async () => {
    trendAnswers();
    await show();
    // The chart's window (weight_chart_days) ending today (Fri 25 Dec 2026), as Progress reads it.
    const days = progressParams.weightChartDays;
    const from = new Date(Date.UTC(2026, 11, 25) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
    expect(mockGET).toHaveBeenCalledWith('/v1/weight-trend', { params: { query: { from, to: '2026-12-25' } } });
    mockGET.mockClear();
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 3, trendMinWeighIns: 7, trendReady: false });
    await screen.unmount();
    await show();
    expect(mockGET.mock.calls.map((c) => c[0])).not.toContain('/v1/weight-trend');
    // K1 (K-1557): the tile has its name ("Weighed"), so its number is written as the others are, "3 / 7".
    expect(screen.getByText(t('thisWeek.numbers.weighIns', { count: 3, min: 7 }))).toBeOnTheScreen();
    expect(screen.queryByText(t('units.kg', { value: '80.3' }))).toBeNull();
  });

  test('before the first call (no /v1/targets) the starting target gives the steps target', async () => {
    trendAnswers();
    delete mockAnswers['/v1/targets'];
    mockAnswers['/v1/targets/starting'] = ok({ targetKcal: 2100, proteinG: 114, stepsPerDay: 7000 });
    await show();
    expect(screen.getByText(t('thisWeek.numbers.stepsNone', { target: '7,000' }))).toBeOnTheScreen();
  });

  test('steps without Apple Health: the target alone, never a zero', async () => {
    trendAnswers();
    await show();
    expect(screen.getByText(t('thisWeek.numbers.stepsNone', { target: '10,000' }))).toBeOnTheScreen();
  });
});

describe('on the system (K-1045, ADR-070 Ek 2 #7, #8; prototype yeniden-yapim 5)', () => {
  const p = palettes.light;

  test('the strip needs no legend: done is a filled accent day with a tick, planned an accent ring, today a coral ring (ADR-094), any other day a small dot', async () => {
    await show();
    // Monday: trained, filled accent with the tick, no ring.
    expect(screen.getByTestId('mark-2026-12-21')).toHaveStyle({ backgroundColor: p.accent });
    expect(within(screen.getByTestId('day-2026-12-21')).getByTestId('tick')).toBeOnTheScreen();
    // Friday: planned and today: the accent ring inside today's coral ring.
    expect(screen.getByTestId('mark-2026-12-25')).toHaveStyle({ borderColor: p.accent });
    expect(screen.getByTestId('ring-2026-12-25')).toHaveStyle({ borderColor: p.progress });
    // Thursday: nothing planned, nothing done: a small dot, no ring, no fill.
    expect(screen.getByTestId('empty-dot-2026-12-24')).toBeOnTheScreen();
    expect(screen.getByTestId('mark-2026-12-24')).not.toHaveStyle({ backgroundColor: p.accent });
    // A day with a mark has no empty dot.
    expect(screen.queryByTestId('empty-dot-2026-12-21')).toBeNull();
    expect(screen.queryByTestId('empty-dot-2026-12-25')).toBeNull();
    // Only today has the coral ring.
    expect(screen.queryByTestId('ring-2026-12-24')).toBeNull();
  });

  // K1 (Evre 7 A, review §7 P0): the Food card is an obvious card: its words, a bar of the day and a chevron open /food; "Log" was a text link
  // and is the secondary button (a fill, ink words) that opens /meal.
  test('Food left: the card opens /food (chevron and bar say so), and "Log" is a filled secondary button that opens /meal', async () => {
    mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(1240, 1480));
    await show();
    // K1 (ADR-111 Ek 1 #3): no chevron beside Log (it read as a second action); the line itself still opens Food.
    expect(screen.queryByTestId('food-line-chevron')).toBeNull();
    expect(within(screen.getByTestId('food-line-open')).getByRole('progressbar')).toBeOnTheScreen();
    const log = screen.getByRole('button', { name: t('thisWeek.food.logLabel') });
    expect(StyleSheet.flatten(log.props.style)?.backgroundColor).toBe(p.raise);
    expect(within(log).getByText(t('thisWeek.food.log'))).toHaveStyle({ color: p.text });
    await press(t('thisWeek.food.logLabel'));
    expect(mockPush).toHaveBeenCalledWith('/meal');
    mockPush.mockClear();
    await press(t('thisWeek.food.lineLabel', { lead: t('thisWeek.food.left'), amount: t('food.budget.single', { value: '1,360', unit: t('food.budget.kcalUnit') }) }));
    expect(mockNavigate).toHaveBeenCalledWith('/food'); // K1 (K-1273)
  });

  test("the week count is Progress's line, from one function (weekRecordText)", async () => {
    await show();
    expect(screen.getByText(weekRecordText({ onTrack: 11, counted: 12 }))).toBeOnTheScreen();
    expect(weekRecordText({ onTrack: 0, counted: 1 })).toBe('0/1 week on track');
  });
});

describe("this week's weigh-ins before the first calls (ADR-089, K-1058, prototype 11.1-11.4)", () => {
  // Monday 2 Nov 2026 is the call day: the block runs Tuesday 27 Oct to Monday 2 Nov.
  const weighInWeek = (weighedDays: string[], extra: Partial<Schemas['WeighInWeek']> = {}): Schemas['WeighInWeek'] => ({
    from: '2026-10-27',
    to: '2026-11-02',
    weighedDays,
    needed: 4,
    ...extra,
  });
  const WEEK_ONE = { week: 2, risk: [], readsRisk: false, training: true, firstCallOn: '2026-11-02' };
  const counter = () => within(screen.getByTestId('weigh-in-counter'));
  const firstWeeksWith = (week: Schemas['WeighInWeek'] | undefined) => {
    mockAnswers['/v1/first-weeks'] = ok({ ...WEEK_ONE, ...(week === undefined ? {} : { weighInWeek: week }) });
  };

  // Friday 30 Oct, the week after onboarding: no call yet, the hero is "Your start".
  beforeEach(() => {
    firstWeek();
    onPhone(new Date(2026, 9, 30, 9, 0));
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, today: '2026-10-30', weekOf: '2026-10-26' });
  });

  // ADR-111 Ek 1 #2: with the counter's Weigh in in the hero, the foot has no second door to the same screen; life got in the way takes the line.
  // ADR-111 Ek 2 (largest text): the count goes under its title rather than past the card's edge.
  test('the counter title and count wrap rather than run past the card', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27']));
    await show();
    // K1 (K-1521, O11): the title names the call's day now, so the test asks for it by that wording.
    const title = counter().getByText(t('thisWeek.counter.title', { day: 'Monday' }));
    expect(StyleSheet.flatten(title.parent?.props.style)).toMatchObject({ flexWrap: 'wrap' });
    expect(title).toHaveStyle({ flexShrink: 1 });
  });

  test('with the counter in the hero, the foot has no second weigh-in: life got in the way alone', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27']));
    await show();
    expect(within(screen.getByTestId('weigh-in-counter')).getByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeOnTheScreen();
    expect(screen.queryByTestId('week-action-weigh-in')).toBeNull();
    expect(screen.getByTestId('week-action-life')).toBeOnTheScreen();
  });

  test('behind: the count as its weigh-ins, the line, and Weigh in, which opens the weigh-in screen', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29']));
    await show();
    expect(screen.getByText(t('thisWeek.hero.start'))).toBeOnTheScreen();
    // K1 (K-1521, O11): the title names the call's day (Monday here).
    expect(counter().getByText(t('thisWeek.counter.title', { day: 'Monday' }))).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.of', { count: 2, needed: 4 }))).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.behind', { count: 2, day: 'Monday' }))).toBeOnTheScreen();
    // K1 (ADR-111 Ek 1 #1): the count as its weigh-ins, not as days: the block's week (Tuesday first) is not the strip's (Monday first),
    // so no second week is drawn on one screen. Four marks, two filled; no day letters.
    expect(counter().queryAllByText(/^[MTWFS]$/)).toHaveLength(0);
    expect(screen.getAllByTestId(/^counter-pip-/)).toHaveLength(4);
    expect(screen.getByTestId('counter-pip-0')).toHaveStyle({ backgroundColor: palettes.light.accentInk });
    expect(screen.getByTestId('counter-pip-1')).toHaveStyle({ backgroundColor: palettes.light.accentInk });
    expect(screen.getByTestId('counter-pip-2')).not.toHaveStyle({ backgroundColor: palettes.light.accentInk });
    // The line that told the same thing without a number is gone; the first call's day stays.
    expect(screen.queryByText(t('thisWeek.hero.weighIn'))).toBeNull();
    expect(screen.getByText(t('thisWeek.hero.firstCall', { day: 'Monday' }))).toBeOnTheScreen();
    await press(t('thisWeek.counter.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });

  test('enough: a check beside the count, no button, the call named', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30']));
    await show();
    expect(counter().getByText(t('thisWeek.counter.of', { count: 4, needed: 4 }))).toBeOnTheScreen();
    expect(counter().getByTestId('counter-reached')).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.enough', { day: 'Monday' }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeNull();
  });

  test('today already weighed: the count shows it, there is no button', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-30']));
    await show();
    expect(counter().getByText(t('thisWeek.counter.behind', { count: 2, day: 'Monday' }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeNull();
  });

  test('the last chance: today and tomorrow, with the button', async () => {
    onPhone(new Date(2026, 10, 1, 9, 0)); // Sunday 1 Nov
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, today: '2026-11-01', weekOf: '2026-10-26' });
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29']));
    await show();
    expect(counter().getByText(t('thisWeek.counter.last.todayTomorrow', { day: 'Monday' }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeOnTheScreen();
  });

  test("a short week: the server's date, no button, the training line, and no first call's day beside it", async () => {
    onPhone(new Date(2026, 10, 1, 9, 0));
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, today: '2026-11-01', weekOf: '2026-10-26' });
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29'], { callsFrom: '2026-11-18' }));
    await show();
    expect(counter().getByText(t('thisWeek.counter.short', { day: 'Monday', date: 'Wed, Nov 18' }))).toBeOnTheScreen();
    expect(screen.getByText(t('thisWeek.counter.shortFoot'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeNull();
    expect(screen.queryByText(t('thisWeek.hero.firstCall', { day: 'Monday' }))).toBeNull();
  });

  test('no weighInWeek: no counter, the hero as before', async () => {
    firstWeeksWith(undefined);
    await show();
    expect(screen.queryByTestId('weigh-in-counter')).toBeNull();
    expect(screen.getByText(t('thisWeek.hero.weighIn'))).toBeOnTheScreen();
  });

  test('a call card (the call that closes week 1 does not read the scale): the counter is there too, outside the one control', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision());
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29']));
    await show();
    expect(hero()).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.behind', { count: 2, day: 'Monday' }))).toBeOnTheScreen();
    // Not inside the call's control: its Weigh in is a button of its own.
    expect(within(hero()).queryByTestId('weigh-in-counter')).toBeNull();
    await press(t('thisWeek.counter.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('a call card with no weighInWeek (a call has read the scale): no counter', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision());
    firstWeeksWith(undefined);
    await show();
    expect(hero()).toBeOnTheScreen();
    expect(screen.queryByTestId('weigh-in-counter')).toBeNull();
  });

  test('every week (K-1278): a call that has read the scale still has the counter, from the consistency, calm: no warning colour, no streak', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision());
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, weighInWeek: weighInWeek(['2026-10-27', '2026-10-29']) });
    firstWeeksWith(undefined);
    await show();
    expect(hero()).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.of', { count: 2, needed: 4 }))).toBeOnTheScreen();
    expect(counter().getByText(t('thisWeek.counter.behind', { count: 2, day: 'Monday' }))).toBeOnTheScreen();
    const drawn = [counter().getByText(t('thisWeek.counter.of', { count: 2, needed: 4 })), counter().getByText(t('thisWeek.counter.behind', { count: 2, day: 'Monday' })), screen.getByTestId('counter-pip-0'), screen.getByTestId('counter-pip-3')];
    for (const element of drawn) {
      const style = StyleSheet.flatten(element.props.style) ?? {};
      for (const key of ['color', 'backgroundColor', 'borderColor'] as const) expect([palettes.light.warn, palettes.dark.warn]).not.toContain(style[key]);
    }
    expect(screen.queryByText(/streak/i)).toBeNull();
    // Reached: the check, nothing to press.
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, weighInWeek: weighInWeek(['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30']) });
    await act(async () => mockRefocus());
    expect(counter().getByText(t('thisWeek.counter.of', { count: 4, needed: 4 }))).toBeOnTheScreen();
    expect(counter().getByTestId('counter-reached')).toBeOnTheScreen();
  });

  test('read again after a weigh-in is saved: the new count is on the card', async () => {
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29']));
    await render(
      <ThemeProvider scheme="light">
        <WithSaved>
          <Saver />
          <OlderBlocks />
        </WithSaved>
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(counter().getByText(t('thisWeek.counter.of', { count: 2, needed: 4 }))).toBeOnTheScreen();
    firstWeeksWith(weighInWeek(['2026-10-27', '2026-10-29', '2026-10-30']));
    await publishSave({ detail: '80.2 kg', undo: async () => ({ done: true as const }) });
    await act(async () => {});
    expect(counter().getByText(t('thisWeek.counter.of', { count: 3, needed: 4 }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('thisWeek.counter.weighIn') })).toBeNull();
  });
});

// K-1557 (the walk of 24 Dec): the counter full, or today weighed, left This week with no way to weigh in, and the first week's hero went on
// asking for a weigh-in that was in already. One door in every state: the hero's while it asks for one, else the tile at the foot.
describe('one way to weigh in, whatever the hero says (K-1557)', () => {
  const doors = () => [
    ...screen.queryAllByRole('button', { name: t('thisWeek.counter.weighIn') }).map(() => 'hero'),
    ...screen.queryAllByRole('button', { name: t('thisWeek.foot.weighIn') }).map(() => 'foot'),
  ];
  // Friday 30 Oct 2026; the block runs Tuesday 27 Oct to the call on Monday 2 Nov.
  const block = (weighedDays: string[], extra: Partial<Schemas['WeighInWeek']> = {}): Schemas['WeighInWeek'] => ({
    from: '2026-10-27',
    to: '2026-11-02',
    weighedDays,
    needed: 4,
    ...extra,
  });
  const FULL = ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30'];
  const aCall = (week: Schemas['WeighInWeek'] | undefined) => {
    mockAnswers['/v1/decisions/current'] = ok(decision());
    mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, ...(week === undefined ? {} : { weighInWeek: week }) });
  };
  const aFirstWeek = (week: Schemas['WeighInWeek'] | undefined) => {
    mockAnswers['/v1/first-weeks'] = ok({ week: 2, risk: [], readsRisk: false, training: true, firstCallOn: '2026-11-02', ...(week === undefined ? {} : { weighInWeek: week }) });
  };
  const weighedToday = () => {
    mockAnswers['/v1/weigh-ins'] = ok([{ id: 'x', clientId: 'cx', measuredAt: new Date(2026, 9, 30, 7, 0).toISOString(), kg: 80.3, source: 'MANUAL' }]);
  };

  beforeEach(() => {
    firstWeek();
    onPhone(new Date(2026, 9, 30, 9, 0));
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, today: '2026-10-30', weekOf: '2026-10-26' });
  });

  test.each<[string, () => void, 'hero' | 'foot']>([
    ['a call, weigh-ins short', () => aCall(block(['2026-10-27'])), 'hero'],
    ['a call, the count reached', () => aCall(block(FULL)), 'foot'],
    ['a call, today weighed and the count short', () => aCall(block(['2026-10-30'])), 'foot'],
    ['a call just taken: the counter is the next block, today not in it', () => aCall(block([], { from: '2026-10-31', to: '2026-11-06' })), 'foot'],
    ['a call, a short week', () => aCall(block([], { callsFrom: '2026-11-18' })), 'foot'],
    ['a call with no counter', () => aCall(undefined), 'foot'],
    ['the first week, no counter', () => aFirstWeek(undefined), 'hero'],
    ['the first week, weigh-ins short', () => aFirstWeek(block(['2026-10-27'])), 'hero'],
    ['the first week, the count reached', () => aFirstWeek(block(FULL)), 'foot'],
    ['the first week, today weighed and the count short', () => aFirstWeek(block(['2026-10-30'])), 'foot'],
  ])('%s', async (_state, answers, door) => {
    answers();
    await show();
    expect(doors()).toEqual([door]);
  });

  test('the count reached, today not weighed: the tile opens the weigh-in the hero says makes the call surer', async () => {
    aCall(block(['2026-10-27', '2026-10-28', '2026-10-29'], { needed: 3 }));
    await show();
    expect(screen.getByText(t('thisWeek.counter.enough', { day: 'Monday' }))).toBeOnTheScreen();
    expect(doors()).toEqual(['foot']);
    await press(t('thisWeek.foot.weighIn'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });

  test("the first week, today weighed: the hero keeps its count and asks for no second weigh-in; weighing again is the foot's quiet tile", async () => {
    aFirstWeek(undefined);
    weighedToday();
    mockAnswers['/v1/weigh-ins/summary'] = ok({ weighInCount: 1, trendMinWeighIns: 7, trendReady: false });
    await show();
    expect(within(screen.getByTestId('hero')).getByText(t('progress.weight.count', { count: 1, min: 7 }))).toBeOnTheScreen();
    expect(within(screen.getByTestId('hero')).queryByRole('button')).toBeNull();
    expect(doors()).toEqual(['foot']);
  });
});

// K-1274 (ADR-098 #2): the floating "+" is gone, so each action has a door of its own on This week or a tab: the weigh-in and "life got in the
// way" are at the foot of this one, whatever the week looks like; the meal stays in Food and the food line, the workout on today's card.
describe('the doors the "+" held (K-1274)', () => {
  const foot = () => within(screen.getByTestId('week-foot'));

  test('Weigh in is at the foot in an ordinary week, with no counter and no waiting tile: it opens the weigh-in sheet', async () => {
    await show();
    expect(screen.queryByTestId('weigh-in-counter')).toBeNull();
    await fireEvent.press(foot().getByRole('button', { name: t('thisWeek.foot.weighIn') }));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });

  test('"Life got in the way?" is at the foot when no state is in force: it opens the state sheet', async () => {
    await show();
    await fireEvent.press(foot().getByRole('button', { name: t('today.state.declare') }));
    expect(mockPush).toHaveBeenCalledWith('/state');
  });

  test('a state in force is the paused card on top, not a second entry; the weigh-in stays', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-12-22' });
    await show();
    expect(screen.getByRole('button', { name: t('today.state.back') })).toBeOnTheScreen();
    expect(foot().queryByRole('button', { name: t('today.state.declare') })).toBeNull();
    expect(foot().getByRole('button', { name: t('thisWeek.foot.weighIn') })).toBeOnTheScreen();
  });

  test('the Monday check-in is the one hero: no second ask beside it, and the weigh-in stays', async () => {
    onPhone(new Date(2026, 11, 28, 9, 0));
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, today: '2026-12-28', weekOf: '2026-12-28' });
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'ADHERENCE' }], answered: false });
    await show();
    expect(screen.queryByRole('button', { name: t('today.state.declare') })).toBeNull();
    expect(foot().getByRole('button', { name: t('thisWeek.foot.weighIn') })).toBeOnTheScreen();
  });
});
