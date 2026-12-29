/**
 * Food after ADR-286 and ADR-288 (K-1587): the first number is the calories left, the three macros under its bar, the goal once and
 * tappable; four meals, each with its total and a plus; an empty one takes yesterday's with one tap and gives it back with one Undo.
 * The decision does not read the calories logged, and Details still says so.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import FoodScreen from '@/app/(tabs)/food';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { WithSaved, banner, undoButton } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const R = (low: number, high: number) => ({ low, high });
const at = (day: number, hour: number) => new Date(2026, 8, day, hour, 0).toISOString();
const meal = (id: string, day: number, slot: Schemas['MealSlot'], name: string, kcal: number): Schemas['Meal'] => ({
  id,
  clientId: `c-${id}`,
  eatenAt: at(day, 12),
  slot,
  items: [{ foodId: `f-${name}`, name, amount: { quantity: 100, unit: 'g' }, kcal: R(kcal, kcal), proteinG: R(5, 7) }],
  kcal: R(kcal, kcal),
  proteinG: R(5, 7),
});

let mockMeals: Record<string, Schemas['Meal'][]> | 'offline' = {};
const mockPaths: string[] = [];
const mockGET = jest.fn(async (path: string, init?: { params?: { query?: { day?: string } } }): Promise<Answer> => {
  mockPaths.push(path);
  if (path === '/v1/meals') {
    if (mockMeals === 'offline') throw new TypeError('Network request failed');
    const day = init?.params?.query?.day;
    return ok(day === undefined ? Object.values(mockMeals).flat() : (mockMeals[day] ?? []));
  }
  if (path === '/v1/days') return ok([]);
  if (path === '/v1/days/{day}/budget') {
    return ok({
      day: '2026-09-29',
      targetKcal: 2050,
      targetProteinG: 160,
      eaten: { kcal: R(1100, 1142), proteinG: R(80, 88), carbsG: R(131, 131), fatG: R(29, 29) },
      left: { kcal: R(908, 950), proteinG: R(72, 80) },
    });
  }
  if (path === '/v1/targets') return ok({ targetKcal: 2050, proteinG: 160, carbsG: 195, fatG: 70, stepsPerDay: 8000, trainingSessionsPerWeek: 3 });
  return { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) };
});
const mockPush = jest.fn();
const mockRecord = jest.fn(async (_record: { body: { clientId: string } }) => true);
const mockTakeBack = jest.fn(async (_clientId: string, _remove: unknown) => 'taken' as const);
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to), back: jest.fn() },
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(effect, [effect]);
  },
}));
const mockServices = {
  api: { GET: mockGET },
  queue: { record: mockRecord, drain: async () => {} },
  mealRecords: async () => [],
  consents: { granted: async () => true },
  takeBack: mockTakeBack,
  report: jest.fn(),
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
  mockPaths.length = 0;
  mockMeals = {
    '2026-09-29': [meal('b1', 29, 'BREAKFAST', 'Oats', 228)],
    '2026-09-28': [meal('l1', 28, 'LUNCH', 'Rice', 253), meal('l2', 28, 'LUNCH', 'Chicken', 254)],
  };
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <FoodScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (node: Parameters<typeof fireEvent.press>[0]) => act(async () => fireEvent.press(node));
const unit = t('food.budget.kcalUnit');

test('the page is Food, and the calories left are its one big number', async () => {
  await show();
  expect(screen.getByRole('header', { name: t('tabs.food') })).toBeOnTheScreen();
  expect(screen.getByTestId('headline')).toHaveTextContent(t('food.totals.left', { value: '929', unit }));
  expect(screen.getByTestId('headline-number')).toHaveStyle({ fontSize: tokens.type.dayNumber });
});

test('protein, carbs and fat stand under it alike, eaten over target', async () => {
  await show();
  expect(screen.getByTestId('macro-protein')).toHaveTextContent(/84 \/ 160/);
  expect(screen.getByTestId('macro-carbs')).toHaveTextContent(/131 \/ 195/);
  expect(screen.getByTestId('macro-fat')).toHaveTextContent(/29 \/ 70/);
});

test('the goal stands once and opens its editor on calories', async () => {
  await show();
  await press(screen.getByText(t('food.totals.goal', { kcal: '2,050' })));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'targets', open: 'calories' } });
});

test('what the weekly update reads is said under Details, in the words of the new look, not on the first view', async () => {
  await show();
  expect(screen.queryByText(t('food.totals.reads'))).toBeNull();
  await press(screen.getByTestId('totals-detail'));
  expect(screen.getByText(t('food.totals.reads'))).toBeOnTheScreen();
  expect(t('food.totals.reads')).not.toMatch(/\bcall\b|check-in|ledger|floor|signals/i);
});

test('four meals whatever the person usually logs, each with a plus', async () => {
  await show();
  for (const slot of ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const) {
    await press(screen.getByRole('button', { name: t('food.meals.addTo', { slot: t(`food.slot.${slot}`) }) }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/meal', params: { day: '2026-09-29', slot } });
  }
});

test("an empty meal takes all of yesterday's with one tap, and one Undo gives it all back", async () => {
  await show();
  expect(screen.getByTestId('empty-LUNCH')).toHaveTextContent(/507 kcal/);
  await press(screen.getByRole('button', { name: t('food.repeat.spoken', { slot: t('food.slot.LUNCH'), items: 'Rice; Chicken' }) }));
  expect(mockRecord.mock.calls.map(([record]) => record)).toEqual([
    expect.objectContaining({ body: expect.objectContaining({ slot: 'LUNCH', repeatOf: 'l1' }) }),
    expect.objectContaining({ body: expect.objectContaining({ slot: 'LUNCH', repeatOf: 'l2' }) }),
  ]);
  expect(within(banner()!).getByText(t('meal.saved.other', { slot: t('food.slot.LUNCH'), count: 2 }))).toBeOnTheScreen();
  await press(undoButton());
  expect(mockTakeBack.mock.calls.map(([id]) => id)).toEqual(mockRecord.mock.calls.map(([record]) => record.body.clientId));
});

test('offline the four meals still take food, and an empty one does not claim it is empty', async () => {
  mockMeals = 'offline';
  await show();
  await press(screen.getByRole('button', { name: t('food.meals.addTo', { slot: t('food.slot.DINNER') }) }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/meal', params: { day: '2026-09-29', slot: 'DINNER' } });
  expect(screen.queryByText(t('food.meals.emptySlot'))).toBeNull();
});

test('the page asks for no program and no suggestions: those blocks are gone', async () => {
  await show();
  expect(mockPaths).not.toContain('/v1/program');
  expect(mockPaths).not.toContain('/v1/days/{day}/suggestions');
});
