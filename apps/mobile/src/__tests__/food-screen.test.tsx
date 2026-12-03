/**
 * The Food page's day (K-409, K-1063): what is left of today's budget as one number (ADR-090 #5); the targets themselves are in Settings
 * and This week, not here (Evre 7 final walk).
 */
import { router } from 'expo-router';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import FoodScreen from '@/app/(tabs)/food';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { takeMeal } from '@/food/handoff';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const BUDGET = (low: number, high: number): Schemas['DayBudget'] => ({
  day: '2026-09-29',
  targetKcal: 2300,
  targetProteinG: 140,
  eaten: {
    kcal: { low: 1350, high: 1520 },
    proteinG: { low: 80, high: 96 },
    carbsG: { low: 100, high: 130 },
    fatG: { low: 40, high: 55 },
  },
  left: { kcal: { low, high }, proteinG: { low: 64, high: 80 } },
});
const TARGETS: Schemas['Targets'] = { targetKcal: 2300, proteinG: 160, carbsG: 250, fatG: 70, stepsPerDay: 8000, trainingSessionsPerWeek: 3 };

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
let mockAnswers: Record<string, Answer> = {};
const mockRecord = jest.fn(async (_record: unknown) => true);
const mockGET = jest.fn(async (path: string, _init?: unknown) => mockAnswers[path] ?? refused(404, 'NOT_FOUND'));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() },
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(effect, [effect]);
  },
}));
const mockServices = {
  api: { GET: mockGET },
  queue: { drain: async () => {}, record: mockRecord },
  mealRecords: async () => [],
  consents: { granted: async () => true },
  report: () => {},
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 8, 29, 13, 0),
    doNotFake: [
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
    ],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswers = { '/v1/days/{day}/budget': ok(BUDGET(780, 950)), '/v1/targets': ok(TARGETS) };
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <FoodScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const range = (low: number, high: number, unit: string) => `${t('format.range', { low, high })} ${unit}`;

test("today's day is asked for, on the phone's calendar", async () => {
  await show();
  expect(mockGET).toHaveBeenCalledWith('/v1/days/{day}/budget', { params: { path: { day: '2026-09-29' } } });
});

// K1 (ADR-090 #5, K-1063): the day's numbers are single ones where a person logs; the ranges moved into "Details". Each test below
// keeps its question (what is left; the first day; past the target; across zero) and asks it of the single number.
test('what is left is one number, the middle of the server range; protein, carbs and fat are eaten over target (U5 as amended)', async () => {
  await show();
  expect(screen.getByText(t('food.totals.left', { value: '865', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  // Protein leads (ADR-250): 52 g left, what was eaten under its bar; the target once, in the Targets line (ADR-270).
  expect(screen.getByText(t('food.totals.proteinLeft', { value: '52', unit: 'g' }))).toBeOnTheScreen();
  expect(screen.getByTestId('protein-eaten')).toHaveTextContent(t('food.eatenLine.text', { value: '88', unit: 'g' }));
  expect(screen.queryByText('88 / 140 g')).toBeNull();
  // The carbs and fat targets are the plan's (Targets): 250 and 70.
  expect(screen.getByText('115 / 250 g')).toBeOnTheScreen();
  expect(screen.getByText('48 / 70 g')).toBeOnTheScreen();
  expect(screen.queryByText(range(780, 950, t('food.budget.kcalUnit')))).toBeNull();
});

test('the ranges the numbers are the middle of open under Details, and close again', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByTestId('totals-detail')));
  expect(screen.getByText(/1,350-1,520 kcal/)).toBeOnTheScreen();
  expect(screen.getByText(/Left: 780-950 kcal/)).toBeOnTheScreen();
  await act(async () => fireEvent.press(screen.getByTestId('totals-detail')));
  expect(screen.queryByText(/1,350-1,520 kcal/)).toBeNull();
});

test('nothing logged yet: what is left is the target itself, one number (K-409 review)', async () => {
  mockAnswers['/v1/days/{day}/budget'] = ok({
    ...BUDGET(2300, 2300),
    eaten: { kcal: { low: 0, high: 0 }, proteinG: { low: 0, high: 0 }, carbsG: { low: 0, high: 0 }, fatG: { low: 0, high: 0 } },
    left: { kcal: { low: 2300, high: 2300 }, proteinG: { low: 160, high: 160 } },
  });
  await show();
  expect(screen.getByText(t('food.totals.left', { value: '2,300', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  // Nothing eaten: no "Eaten 0" and no "0 / 140 g" beside "140 g protein left" (ADR-270); the target is in the Targets line.
  expect(screen.getByText(t('food.totals.proteinLeft', { value: '140', unit: 'g' }))).toBeOnTheScreen();
  expect(screen.queryByText('0 / 140 g')).toBeNull();
  expect(screen.queryByTestId('protein-eaten')).toBeNull();
  expect(screen.queryByTestId('kcal-eaten')).toBeNull();
});

test('past the target it says so plainly, by how much, and asks nothing back (U7)', async () => {
  mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(-400, -150));
  await show();
  expect(screen.getByText(t('food.budget.over'))).toBeOnTheScreen();
  expect(screen.getByText(t('food.budget.single', { value: '275', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
});

test('across zero, about at the target', async () => {
  mockAnswers['/v1/days/{day}/budget'] = ok(BUDGET(-120, 90));
  await show();
  expect(screen.getByText(t('food.budget.around'))).toBeOnTheScreen();
});

// K1 (Evre 7 final walk, review §C): the page ended with a "Your targets" card of six prose lines; the targets are in Settings and This week.
// Its four tests (the lines, no split, half a split, no calorie target) go with the card; the question left is whether the page still
// shows no targets and, without a calorie target, says the budget comes with the first one.
test('the page ends with the meals: no card of targets, with or without a split', async () => {
  await show();
  expect(screen.queryByTestId('targets')).toBeNull();
  expect(screen.queryByText('Your targets')).toBeNull();
  expect(screen.queryByText(/steps a day/)).toBeNull();
  expect(screen.queryByText(/training sessions a week/)).toBeNull();
});

test('no calorie target yet: the budget comes with the first one, and no targets are listed', async () => {
  mockAnswers['/v1/targets'] = ok({ stepsPerDay: 8000, trainingSessionsPerWeek: 3 });
  mockAnswers['/v1/days/{day}/budget'] = refused(404, 'NOT_FOUND');
  await show();
  expect(screen.getByText(t('food.budget.none'))).toBeOnTheScreen();
  expect(screen.queryByTestId('targets')).toBeNull();
});

test('no calorie target yet, but a protein one from Daily targets (K-1459): protein leads the day', async () => {
  mockAnswers['/v1/targets'] = ok({ stepsPerDay: 8000, trainingSessionsPerWeek: 3 });
  mockAnswers['/v1/days/{day}/budget'] = refused(404, 'NOT_FOUND');
  mockAnswers['/v1/targets/daily'] = ok({ protein: { value: 160, suggested: 160, own: false }, steps: { value: 8000, suggested: 8000, own: false }, bmrKcal: 1800 });
  await show();
  expect(screen.getByText(t('food.totals.proteinLeft', { value: '160', unit: t('food.totals.gramsShort') }))).toBeOnTheScreen();
  expect(screen.getByText(t('food.budget.none'))).toBeOnTheScreen();
});

test('a day with a budget reads no Daily targets; without one, a Daily targets read that fails is the old card (K-1459)', async () => {
  await show();
  expect(mockGET.mock.calls.some(([path]) => path === '/v1/targets/daily')).toBe(false);
  mockGET.mockClear();
  mockAnswers['/v1/targets'] = ok({ stepsPerDay: 8000, trainingSessionsPerWeek: 3 });
  mockAnswers['/v1/days/{day}/budget'] = refused(404, 'NOT_FOUND');
  mockAnswers['/v1/targets/daily'] = refused(500, 'INTERNAL');
  await show();
  expect(mockGET.mock.calls.some(([path]) => path === '/v1/targets/daily')).toBe(true);
  expect(screen.queryByTestId('protein-lead')).toBeNull();
  expect(screen.getByText(t('food.budget.none'))).toBeOnTheScreen();
});

test('without the health data consent: one line and the way to Settings', async () => {
  mockAnswers = { '/v1/days/{day}/budget': refused(403, 'CONSENT_REQUIRED'), '/v1/targets': refused(403, 'CONSENT_REQUIRED') };
  await show();
  expect(screen.getByText(t('food.consent'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('today.consent.open') })).toBeOnTheScreen();
});

test("today's food: the title, the day's budget and the way to log a meal into today (ADR-086, K-1063)", async () => {
  await show();
  // K1 (K-1250, ADR-094 Ek 5 #1): the title is the day itself ("Today"), not "Today's food".
  expect(screen.getByRole('header', { name: t('food.day.today') })).toBeOnTheScreen();
  expect(screen.getByText(t('food.totals.left', { value: '865', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('food.log') })));
  expect(jest.mocked(router.push)).toHaveBeenCalledWith({ pathname: '/meal', params: { day: '2026-09-29' } });
});

test('the way back is the system header\'s, as on the other screens opened from a screen: the screen draws no Back of its own', async () => {
  await show();
  expect(screen.queryByRole('button', { name: /^(‹ )?(Back|This week)$/ })).toBeNull();
  expect(jest.mocked(router.back)).not.toHaveBeenCalled();
});

test('the AI is off on this surface (ADR-069 #3, K-909): no coach bar, no meal from a photo, no recipes; each led to a retired screen', async () => {
  await show();
  expect(screen.queryByRole('button', { name: t('coach.entry') })).toBeNull();
  expect(screen.queryByText(t('coach.entry'))).toBeNull();
  expect(screen.queryByRole('button', { name: t('food.photo') })).toBeNull();
  expect(screen.queryByRole('button', { name: t('food.recipes') })).toBeNull();
});

// ADR-092 Ek 2 #1 (K-1237): the coach beside what the user looks at, on the food screen of today: one line under what is left, the
// same as This week's. Its ready questions are the coach's own (Ek 2 #4); none here.
describe("the coach's line (K-1237)", () => {
  const line = () => screen.queryByRole('button', { name: t('coach.input') });
  const OFFER_ANSWER = ok({ provider: 'OpenAI', dataTypes: ['COACH_QUESTION'] });
  // The line is the coach's free-text box: only while the server has a model (K-1282); these tests are of a server that has one.
  beforeEach(() => {
    mockAnswers = { ...mockAnswers, '/v1/consents/ai-offer': OFFER_ANSWER };
  });

  test.each([
    ['its AI offer is 404', refused(404, 'NOT_FOUND')],
    ['its AI offer could not be read', 'offline' as const],
  ])('no model (%s): no line (K-1282)', async (_, offer) => {
    mockAnswers = { ...mockAnswers, '/v1/consents/ai-offer': offer as never };
    await show();
    expect(line()).toBeNull();
    expect(screen.getByRole('button', { name: t('food.log') })).toBeOnTheScreen();
  });

  test("today: one line under what is left, opening the coach with its box ready; no ready questions here", async () => {
    await show();
    expect(line()).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
    await act(async () => fireEvent.press(line()!));
    expect(jest.mocked(router.push)).toHaveBeenCalledWith({ pathname: '/coach', params: { write: '1' } });
  });

  test('a day before today: no line (the coach speaks of today)', async () => {
    await show();
    // K1 (K-1250, ADR-094 Ek 5 #2): no chevrons; the day before is a day of the strip.
    await act(async () => fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('food.day.yesterday')}`) })));
    expect(line()).toBeNull();
  });

  test('without the health data consent: no line (nothing of the day to ask about)', async () => {
    mockAnswers = { '/v1/consents/ai-offer': OFFER_ANSWER, '/v1/days/{day}/budget': refused(403, 'CONSENT_REQUIRED'), '/v1/targets': refused(403, 'CONSENT_REQUIRED') };
    await show();
    expect(line()).toBeNull();
  });
});

test('without the health data consent there is nothing to log: one line and the way to Settings', async () => {
  mockAnswers = { '/v1/days/{day}/budget': refused(403, 'CONSENT_REQUIRED'), '/v1/targets': refused(403, 'CONSENT_REQUIRED') };
  await show();
  expect(screen.queryByRole('button', { name: t('food.log') })).toBeNull();
  expect(screen.queryByRole('button', { name: t('food.photo') })).toBeNull();
});

describe('what the day can still hold (K-507)', () => {
  const RICE: Schemas['Suggestion'] = {
    foodId: 'fdc-3',
    name: 'Rice, white, cooked',
    amount: { quantity: 150, unit: 'g', certainty: 'ESTIMATED' },
    kcal: { low: 170, high: 240 },
    proteinG: { low: 3, high: 5 },
  };

  test("the user's own foods in their usual amounts, each with its range from the database (U1, U5) — today's day asked", async () => {
    mockAnswers['/v1/days/{day}/suggestions'] = ok([RICE]);
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/days/{day}/suggestions', { params: { path: { day: '2026-09-29' } } });
    expect(screen.getByText(t('food.suggestions.title'))).toBeOnTheScreen();
    // K1 (Evre 7 walk finding): the section is the same food row as everywhere (name, the amount under it, one calorie number, a plus).
    expect(screen.getByText(RICE.name)).toBeOnTheScreen();
    expect(screen.getByText('150 g')).toBeOnTheScreen();
    // K1 (ADR-090 #5): the middle of the range, one number.
    expect(screen.getByTestId('fit-fdc-3-kcal')).toHaveTextContent(t('food.single.kcal', { value: 205 }));
    expect(screen.getByTestId('fit-fdc-3-log')).toBeOnTheScreen();
  });

  // K1 (Evre 7 walk finding): a row of "Fits what's left today" had no plus and handed the food to the meal screen; its plus logs it in its usual
  // amount into the meal the clock says, with the app's banner and Undo.
  test('one tap logs that food in its usual amount (the plus of the row), with nothing handed over', async () => {
    mockAnswers['/v1/days/{day}/suggestions'] = ok([RICE]);
    mockRecord.mockClear();
    await show();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('food.suggestions.log', { name: RICE.name }) })));
    expect(mockRecord).toHaveBeenCalledWith({
      kind: 'meal',
      body: { clientId: expect.any(String), eatenAt: new Date(2026, 8, 29, 13, 0).toISOString(), slot: 'LUNCH', items: [{ foodId: 'fdc-3', amount: { quantity: 150, unit: 'g', certainty: 'ESTIMATED' } }] },
    });
    expect(jest.mocked(router.push)).not.toHaveBeenCalledWith('/meal');
    expect(takeMeal()).toBeNull();
  });

  test('nothing fits, or no answer: no section, and no word of it (U7)', async () => {
    mockAnswers['/v1/days/{day}/suggestions'] = ok([]);
    await show();
    expect(screen.queryByText(t('food.suggestions.title'))).toBeNull();
  });
});

// K-1217 (#725): the food page knows the day is a training day: one line under the title, the way to the workout; none on a rest day.
describe('the training day, said on the food page (K-1217)', () => {
  const DAY: Schemas['ProgramDay'] = { id: 'a', nameKey: 'programDays.full_body_a.name', weekday: 'TUESDAY', exercises: [] };
  const program = (week: Schemas['WeekSession'][]): Answer =>
    ok({ id: 'p', source: 'GENERATED', days: [DAY], today: '2026-09-29', weekOf: '2026-09-28', week } satisfies Schemas['Program']);
  const TODAYS: Schemas['WeekSession'] = { programDayId: 'a', date: '2026-09-29', exerciseIds: [] };

  test('a training day: "Training day: Full body A", one tap to the workout, said as what it opens', async () => {
    mockAnswers['/v1/program'] = program([TODAYS]);
    await show();
    expect(screen.getByText('Training day: Full body A')).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('food.trainingLabel', { name: 'Full body A' }) })));
    expect(jest.mocked(router.dismissTo)).toHaveBeenCalledWith('/train');
  });

  test('a rest day: nothing at all', async () => {
    mockAnswers['/v1/program'] = program([{ ...TODAYS, date: '2026-09-30' }]);
    await show();
    expect(screen.queryByText(/Training day/)).toBeNull();
  });

  test('no program read: nothing, and the page is as it was', async () => {
    await show();
    expect(screen.queryByText(/Training day/)).toBeNull();
    expect(screen.getByText(t('food.totals.left', { value: '865', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  });
});
