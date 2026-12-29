/**
 * A search on the meal log finds the database's foods alone (K-1277, ADR-098 #9). The recipes are read once, when the log opens, now that
 * the app can make them (K-1587, ADR-286); a search asks for none and lists none.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import MealScreen from '@/app/meal';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });
const R = (low: number, high: number) => ({ low, high });

const RICE: Schemas['Food'] = {
  id: 'fdc-3',
  name: 'Rice, white, cooked',
  per100g: { kcal: R(120, 140), proteinG: R(2, 3), carbsG: R(26, 30), fatG: R(0, 1) },
  servings: [{ name: '1 cup', grams: 158 }],
};
const CHICKEN: Schemas['Food'] = {
  id: 'fdc-4',
  name: 'Chicken breast',
  per100g: { kcal: R(150, 175), proteinG: R(29, 33), carbsG: R(0, 0), fatG: R(3, 5) },
};
const estimateOf = (request: Schemas['FoodEstimateRequest']): Schemas['FoodEstimate'] => ({
  items: request.items.map((item) => ({
    foodId: item.foodId,
    name: item.foodId === RICE.id ? RICE.name : CHICKEN.name,
    amount: item.amount,
    kcal: item.foodId === RICE.id ? R(170, 240) : R(210, 290),
    proteinG: R(3, 5),
  })),
  kcal: R(380, 530),
  proteinG: R(40, 52),
  ...(request.items.some((item) => item.foodId === CHICKEN.id && item.amount.certainty !== 'WEIGHED')
    ? { question: { foodId: CHICKEN.id, copyKey: 'foodEstimate.question.grams' } }
    : {}),
});

let mockGranted = true;
const SOUP: Schemas['Recipe'] = {
  id: '11111111-1111-4111-8111-111111111111',
  clientId: '22222222-2222-4222-8222-222222222222',
  name: 'Rice and lentil soup',
  portions: 4,
  items: [],
  perPortion: { kcal: R(250, 300), proteinG: R(14, 17), carbsG: R(35, 42), fatG: R(5, 8) },
};
const STEW: Schemas['Recipe'] = { ...SOUP, id: '33333333-3333-4333-8333-333333333333', name: 'Rice stew', unavailable: ['fdc-9'], perPortion: undefined };
let mockRecipes: () => Promise<Answer> = async () => ok([SOUP, STEW]);
let mockSearch: (q: string) => Promise<Answer> = async () => ok([RICE, CHICKEN]);
let mockEstimate: (request: Schemas['FoodEstimateRequest']) => Promise<Answer> = async (request) => ok(estimateOf(request));
const post = async (path: string, init: { body: never }) => {
  if (path === '/v1/foods/search') return mockSearch((init.body as { q: string }).q);
  if (path === '/v1/food-estimates') return mockEstimate(init.body);
  return refused(404, 'NOT_FOUND');
};
const mockPOST = jest.fn(post);
const mockPUT = jest.fn(async (_path: string, _init: unknown) => ok({ kind: 'HEALTH_DATA', status: 'GRANTED' }));
const mockRecord = jest.fn(async (_record: unknown) => true);
const mockRemember = jest.fn(async () => {});
const mockBack = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({ router: { back: () => mockBack(), push: jest.fn(), dismissTo: jest.fn() }, useLocalSearchParams: () => ({}) }));
const mockServices = {
  api: { POST: mockPOST, PUT: mockPUT, GET: jest.fn(async (path: string) => (path === '/v1/recipes' ? mockRecipes() : refused(404, 'NOT_FOUND'))), DELETE: jest.fn() },
  queue: { record: mockRecord, drain: jest.fn(async () => {}) },
  mealRecords: async () => [],
  recentFoods: async () => [],
  consents: { granted: async () => mockGranted, remember: mockRemember },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));


beforeEach(() => {
  jest.clearAllMocks();
  mockPOST.mockImplementation(post);
  mockGranted = true;
  mockRecipes = async () => ok([SOUP, STEW]);
  mockSearch = async () => ok([RICE, CHICKEN]);
});

async function show() {
  await render(
    <ThemeProvider>
      <MealScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
async function searchFor(q: string) {
  await fireEvent.changeText(screen.getByLabelText(t('meal.search.label')), q);
  await fireEvent(screen.getByLabelText(t('meal.search.label')), 'submitEditing');
  await act(async () => {});
}

test('a search reads no recipes and finds the foods alone', async () => {
  await show();
  const read = () => mockServices.api.GET.mock.calls.filter(([path]) => path === '/v1/recipes').length;
  expect(read()).toBe(1);
  await searchFor('rice');
  expect(read()).toBe(1);
  expect(screen.queryByText(SOUP.name)).toBeNull();
  expect(screen.queryByText(t('meal.recipes.heading'))).toBeNull();
  expect(screen.getByRole('button', { name: t('meal.search.add', { name: RICE.name }) })).toBeTruthy();
});
