/**
 * Logging food after ADR-286 (K-1587): what is left of the day stands beside the meal and follows each food; Barcode and Quick add are
 * the two ways in beside typing, gone while words are typed; no Photo or Describe until they are tried (K-1592); every food can be
 * weighed in grams.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import MealScreen from '@/app/meal';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { itemOf } from '@/food/draft';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (): Answer => ({ error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) });
const R = (low: number, high: number) => ({ low, high });
const PORTION: Schemas['Portion'] = { unit: '1 large', kind: 'PIECE', grams: 50, kcal: 72, proteinG: 6, carbsG: 0, fatG: 5 } as never;
const EGG: Schemas['Food'] = { id: 'f-egg', name: 'Egg', per100g: { kcal: R(143, 143), proteinG: R(12, 12), carbsG: R(1, 1), fatG: R(10, 10) }, portions: [PORTION], defaultAmount: { quantity: 1, unit: '1 large' } } as never;

let mockLeft: { low: number; high: number } | null = null;
let mockParams: Record<string, string> = {};
const mockRecord = jest.fn(async (_record: unknown) => {
  mockLeft = { low: 828, high: 828 };
  return true;
});
const mockGET = jest.fn(async (path: string): Promise<Answer> => {
  if (path === '/v1/days/{day}/budget') return mockLeft === null ? refused() : ok({ left: { kcal: mockLeft, proteinG: R(10, 10) } });
  return path === '/v1/meals' ? ok([]) : refused();
});
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }, useLocalSearchParams: () => mockParams }));
const mockServices = {
  api: { GET: mockGET, POST: jest.fn(async (path: string) => (path === '/v1/foods/search' ? ok([EGG]) : refused())) },
  queue: { record: mockRecord, drain: async () => {} },
  mealRecords: async () => [],
  consents: { granted: async () => true, remember: jest.fn() },
  takeBack: jest.fn(),
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeEach(() => {
  jest.clearAllMocks();
  mockLeft = { low: 900, high: 900 };
  mockParams = {};
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <MealScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
const search = async () => {
  await fireEvent.changeText(screen.getByLabelText(t('meal.search.label')), 'egg');
  await act(async () => fireEvent(screen.getByLabelText(t('meal.search.label')), 'submitEditing'));
};
const left = (value: string) => t('food.totals.left', { value, unit: t('food.budget.kcalUnit') });

test('what is left of the day stands beside the meal, and is read again after a food', async () => {
  await show();
  expect(screen.getByTestId('meal-left')).toHaveTextContent(left('900'));
  await search();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('meal.search.logNow', { name: 'Egg' }) })));
  expect(screen.getByTestId('meal-left')).toHaveTextContent(left('828'));
});

test('past the target it is said as over, once and plainly; with no budget nothing is said (U7)', async () => {
  mockLeft = { low: -120, high: -80 };
  await show();
  expect(screen.getByTestId('meal-left')).toHaveTextContent(t('food.totals.past.over', { value: '100', unit: t('food.budget.kcalUnit') }));
});

test('no budget: no number is made up', async () => {
  mockLeft = null;
  await show();
  expect(screen.queryByTestId('meal-left')).toBeNull();
});

test('a past day is a closed day: under target, never left', async () => {
  mockParams = { day: '2026-09-20' };
  await show();
  expect(screen.getByTestId('meal-left')).toHaveTextContent(t('food.totals.past.under', { value: '900', unit: t('food.budget.kcalUnit') }));
});

test('Barcode and Quick add stand under the search and leave the room to the results; nothing else is offered there (K-1592)', async () => {
  await show();
  const tiles = within(screen.getByTestId('food-tiles')).getAllByRole('button');
  expect(tiles.map((tile) => tile.props.accessibilityLabel)).toEqual([t('meal.barcode.scan'), t('meal.quickAdd.open')]);
  await search();
  expect(screen.queryByTestId('food-tiles')).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId('search-clear')));
  expect(screen.getByTestId('food-tiles')).toBeOnTheScreen();
});

test('a food whose own portions have no grams can still be weighed: grams are offered last, once', () => {
  expect(itemOf(EGG).units).toEqual(['1 large', 'g']);
  expect(itemOf({ ...EGG, portions: [PORTION, { ...PORTION, unit: 'g', grams: 1 }] } as never).units).toEqual(['1 large', 'g']);
});
