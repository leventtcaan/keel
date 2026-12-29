/**
 * A recipe made on the meal log (K-1587, ADR-286; ADR-034): its ingredients added up, split into portions, saved once, then logged by
 * the portion. The numbers are the server's estimate (U1); only the ingredients are sent.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert } from 'react-native';

import MealScreen from '@/app/meal';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { shareOf } from '@/food/recipe';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });
const refused = (status = 404): Answer => ({ error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status }) });
const R = (low: number, high = low) => ({ low, high });

const GRAMS: Schemas['Portion'] = { unit: 'g', kind: 'WEIGHT', grams: 1, kcal: 1.3, proteinG: 0.1, carbsG: 0.3, fatG: 0 } as never;
const RICE: Schemas['Food'] = { id: 'f-rice', name: 'Rice', per100g: { kcal: R(130), proteinG: R(3), carbsG: R(28), fatG: R(0) }, portions: [GRAMS], defaultAmount: { quantity: 100, unit: 'g' } } as never;
const SOUP: Schemas['Recipe'] = {
  id: '11111111-1111-4111-8111-111111111111',
  clientId: '22222222-2222-4222-8222-222222222222',
  name: 'Lentil soup',
  portions: 4,
  items: [],
  perPortion: { kcal: R(250, 300), proteinG: R(14, 16), carbsG: R(35, 41), fatG: R(5, 7) },
};
const STEW: Schemas['Recipe'] = { ...SOUP, id: '33333333-3333-4333-8333-333333333333', name: 'Stew', unavailable: ['fdc-9'], perPortion: undefined };

const estimateOf = ({ items }: Schemas['FoodEstimateRequest']) => {
  const kcal = items.reduce((sum, item) => sum + item.amount.quantity * (item.foodId.startsWith('recipe:') ? 275 : 1.3), 0);
  return {
    items: items.map((item) => ({ foodId: item.foodId, name: 'x', amount: item.amount, kcal: R(item.amount.quantity * (item.foodId.startsWith('recipe:') ? 275 : 1.3)), proteinG: R(3), carbsG: R(28), fatG: R(0) })),
    kcal: R(kcal),
    proteinG: R(6),
    carbsG: R(56),
    fatG: R(0),
  };
};

let mockRecipes: Schemas['Recipe'][] | null = [];
let mockUsual: Schemas['Suggestion'][] = [];
let mockSave: (body: Schemas['NewRecipe']) => Promise<Answer>;
const mockRecord = jest.fn(async (_record: unknown) => true);
const mockPOST = jest.fn(async (path: string, init: { body: never }): Promise<Answer> => {
  if (path === '/v1/foods/search') return ok([RICE]);
  if (path === '/v1/food-estimates') return ok(estimateOf(init.body));
  if (path === '/v1/recipes') return mockSave(init.body);
  return refused();
});
const mockDELETE = jest.fn(async (_path: string, _init: unknown): Promise<Answer> => ok(undefined, 204));
const mockSetOptions = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ setOptions: mockSetOptions }),
}));
const mockServices = {
  api: { GET: jest.fn(async (path: string) => (path === '/v1/recipes' && mockRecipes !== null ? ok(mockRecipes) : path === '/v1/foods/frequent' ? ok(mockUsual) : path === '/v1/meals' ? ok([]) : refused())), POST: mockPOST, DELETE: mockDELETE },
  queue: { record: mockRecord, drain: async () => {} },
  mealRecords: async () => [],
  consents: { granted: async () => true, remember: jest.fn() },
  takeBack: jest.fn(),
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

const saved = (body: Schemas['NewRecipe']): Schemas['Recipe'] => ({ ...SOUP, clientId: body.clientId, name: body.name, portions: body.portions });
const sent = () => mockPOST.mock.calls.filter(([path]) => path === '/v1/recipes').map(([, init]) => (init as { body: Schemas['NewRecipe'] }).body);
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

beforeEach(() => {
  jest.clearAllMocks();
  mockRecipes = [];
  mockUsual = [];
  mockSave = async (body) => ok(saved(body), 201);
});

const press = async (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));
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
async function addRice() {
  await fireEvent.changeText(screen.getByLabelText(t('meal.search.label')), 'rice');
  await act(async () => fireEvent(screen.getByLabelText(t('meal.search.label')), 'submitEditing'));
  await press(t('meal.search.add', { name: 'Rice' }));
  await press(t('recipe.addIngredient'));
}
async function start(name = 'Pilaf') {
  await show();
  await press(t('recipes.new'));
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), name);
}

test('ingredients are added up, split into portions, saved, and the recipe opens to be added to the meal', async () => {
  await start();
  await addRice();
  await addRice();
  expect(within(screen.getByTestId('recipe-items')).getAllByText(/100 g/)).toHaveLength(2);
  expect(screen.getByTestId('recipe-each')).toHaveTextContent(/260/);
  await press(t('stepper.increase', { label: t('recipe.portions') }));
  expect(screen.getByTestId('recipe-each')).toHaveTextContent(/130/);
  await press(t('recipe.save'));
  expect(sent()).toEqual([
    {
      clientId: expect.any(String),
      name: 'Pilaf',
      portions: 2,
      items: [
        { foodId: 'f-rice', amount: { quantity: 100, unit: 'g', certainty: 'ESTIMATED' } },
        { foodId: 'f-rice', amount: { quantity: 100, unit: 'g', certainty: 'ESTIMATED' } },
      ],
    },
  ]);
  // Back on the log, one portion of it chosen: the one button adds it.
  const sheet = within(screen.getByTestId('portion-sheet'));
  expect(sheet.getByText('Pilaf')).toBeOnTheScreen();
  await act(async () => fireEvent.press(sheet.getByRole('button', { name: /275/ })));
  expect(mockRecord).toHaveBeenCalledWith(
    expect.objectContaining({ body: expect.objectContaining({ items: [{ foodId: `recipe:${SOUP.id}`, amount: { quantity: 1, unit: 'portion', certainty: 'ESTIMATED' } }] }) }),
  );
  expect(within(screen.getByTestId('browse-recipes')).getByText('Pilaf')).toBeOnTheScreen();
});

test('an ingredient can be changed and taken out; the total follows', async () => {
  await start();
  await addRice();
  await press(t('meal.item.open', { name: 'Rice' }));
  await fireEvent.changeText(screen.getByLabelText(t('meal.item.amount', { name: 'Rice' })), '200');
  await press(t('meal.done'));
  expect(screen.getByTestId('recipe-each')).toHaveTextContent(/260/);
  await press(t('meal.item.open', { name: 'Rice' }));
  await press(t('meal.item.removeSpoken', { name: 'Rice' }));
  expect(screen.queryByTestId('recipe-items')).toBeNull();
  expect(screen.queryByTestId('recipe-each')).toBeNull();
});

test('closing the portion step adds nothing', async () => {
  await start();
  await fireEvent.changeText(screen.getByLabelText(t('meal.search.label')), 'rice');
  await act(async () => fireEvent(screen.getByLabelText(t('meal.search.label')), 'submitEditing'));
  await press(t('meal.search.add', { name: 'Rice' }));
  await act(async () => fireEvent.press(screen.getByTestId('sheet-close')));
  expect(screen.queryByTestId('recipe-items')).toBeNull();
});

test('nothing is sent without a name and an ingredient, and what is missing is said', async () => {
  await start('  ');
  await press(t('recipe.save'));
  expect(screen.getByText(t('recipe.missing.name'))).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), 'Pilaf');
  await press(t('recipe.save'));
  expect(screen.getByText(t('recipe.missing.items'))).toBeOnTheScreen();
  expect(sent()).toHaveLength(0);
});

test('a save that lost its answer is one recipe: the same words are the same save', async () => {
  mockSave = async () => {
    throw new TypeError('Network request failed');
  };
  await start();
  await addRice();
  await press(t('recipe.save'));
  expect(screen.getByText(t('recipe.needsConnection'))).toBeOnTheScreen();
  mockSave = async (body) => ok(saved(body), 200);
  await press(t('recipe.save'));
  expect(new Set(sent().map((body) => body.clientId)).size).toBe(1);
  expect(mockDELETE).not.toHaveBeenCalled();
  expect(screen.getByTestId('portion-sheet')).toBeOnTheScreen();
});

test('changed after a save that lost its answer: what is on the screen is what is kept', async () => {
  let kept: Schemas['NewRecipe'] | null = null;
  mockSave = async (body) => {
    kept = body;
    throw new TypeError('Network request failed');
  };
  await start('Pilaf');
  await addRice();
  await press(t('recipe.save'));
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), 'Pilav');
  mockSave = async (body) => (kept !== null && body.clientId === kept.clientId ? ok(saved(kept), 200) : ok(saved(body), 201));
  await press(t('recipe.save'));
  expect(mockDELETE).toHaveBeenCalledWith('/v1/recipes/{id}', { params: { path: { id: SOUP.id } } });
  expect(within(screen.getByTestId('portion-sheet')).getByText('Pilav')).toBeOnTheScreen();
});

test('a recipe the server refuses stays on the screen with the reason', async () => {
  mockSave = async () => refused(400);
  await start();
  await addRice();
  await press(t('recipe.save'));
  expect(screen.getByText(t('recipe.refused'))).toBeOnTheScreen();
  expect(screen.getByLabelText(t('recipe.name')).props.value).toBe('Pilaf');
});

test('leaving a recipe begun asks first; an untouched one just closes', async () => {
  await show();
  await press(t('recipes.new'));
  // A swipe down would throw the ingredients away with no question.
  expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
  await press(t('meal.own.cancel'));
  expect(alert).not.toHaveBeenCalled();
  expect(mockSetOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
  await press(t('recipes.new'));
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), 'Pilaf');
  await press(t('meal.own.cancel'));
  expect(alert).toHaveBeenCalledWith(t('recipe.discard.title'), t('recipe.discard.body'), expect.any(Array));
  expect(screen.getByLabelText(t('recipe.name'))).toBeOnTheScreen();
});

test('saved recipes stand on the log: the plus logs one portion', async () => {
  mockRecipes = [SOUP];
  await show();
  expect(screen.getByTestId(`recipe-${SOUP.id}-kcal`)).toHaveTextContent(/275/);
  await act(async () => fireEvent.press(screen.getByTestId(`recipe-${SOUP.id}-log`)));
  expect(mockRecord).toHaveBeenCalledWith(
    expect.objectContaining({ body: expect.objectContaining({ items: [{ foodId: `recipe:${SOUP.id}`, amount: { quantity: 1, unit: 'portion', certainty: 'ESTIMATED' } }] }) }),
  );
});

test('a recipe is deleted from its portion step, after a question', async () => {
  mockRecipes = [SOUP];
  await show();
  await press(t('meal.recipes.add', { name: SOUP.name }));
  await press(t('recipes.deleteSpoken', { name: SOUP.name }));
  expect(mockDELETE).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0]?.[2] as { style?: string; onPress?: () => void }[];
  await act(async () => buttons.find((one) => one.style === 'destructive')?.onPress?.());
  expect(mockDELETE).toHaveBeenCalledWith('/v1/recipes/{id}', { params: { path: { id: SOUP.id } } });
  expect(screen.queryByTestId('browse-recipes')).toBeNull();
  expect(screen.queryByTestId('portion-sheet')).toBeNull();
});

test('a recipe whose ingredient is gone says so, cannot be logged, and can be deleted', async () => {
  mockRecipes = [STEW];
  await show();
  expect(screen.getByText(t('recipes.unavailable'))).toBeOnTheScreen();
  expect(screen.queryByTestId(`recipe-${STEW.id}-log`)).toBeNull();
  await act(async () => fireEvent.press(screen.getByTestId(`recipe-${STEW.id}`)));
  expect(alert).toHaveBeenCalledWith(t('recipes.confirmTitle', { name: STEW.name }), t('recipes.confirmBody'), expect.any(Array));
});

test("a portion's share is rounded as the server rounds it: outward (U5)", () => {
  expect(shareOf({ kcal: R(100, 101), proteinG: R(10, 10) }, 3)).toEqual({ kcal: R(33, 34), proteinG: R(3, 4) });
});

const EATEN: Schemas['Suggestion'] = { foodId: `recipe:${SOUP.id}`, name: SOUP.name, amount: { quantity: 2, unit: 'portion' }, kcal: R(550), proteinG: R(30) };

test('a recipe deleted here does not come back under what is usually had: the server would refuse it', async () => {
  mockRecipes = [SOUP];
  mockUsual = [EATEN];
  await show();
  await press(t('meal.recipes.add', { name: SOUP.name }));
  await press(t('recipes.deleteSpoken', { name: SOUP.name }));
  const buttons = alert.mock.calls[0]?.[2] as { style?: string; onPress?: () => void }[];
  await act(async () => buttons.find((one) => one.style === 'destructive')?.onPress?.());
  expect(screen.queryByText(SOUP.name)).toBeNull();
});

test('the recipes could not be read: one eaten before is still offered and can be added (the server judges it)', async () => {
  mockRecipes = null;
  mockUsual = [EATEN];
  await show();
  await act(async () => fireEvent.press(screen.getByTestId(`usual-${EATEN.foodId}`)));
  await act(async () => fireEvent.press(within(screen.getByTestId('portion-sheet')).getByRole('button', { name: /550/ })));
  expect(mockRecord).toHaveBeenCalledTimes(1);
});

test('changed, lost, and changed back: still what is on the screen', async () => {
  let kept: Schemas['NewRecipe'] | null = null;
  const lost = async () => {
    throw new TypeError('Network request failed');
  };
  mockSave = lost;
  await start('Pilaf');
  await addRice();
  await press(t('recipe.save'));
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), 'Pilav');
  mockSave = async (body) => {
    kept = body;
    return lost();
  };
  await press(t('recipe.save'));
  await fireEvent.changeText(screen.getByLabelText(t('recipe.name')), 'Pilaf');
  mockSave = async (body) => (kept !== null && body.clientId === kept.clientId ? ok(saved(kept), 200) : ok(saved(body), 201));
  await press(t('recipe.save'));
  expect(within(screen.getByTestId('portion-sheet')).getByText('Pilaf')).toBeOnTheScreen();
});

test('left after a save that lost its answer: the list is read again, so a recipe that was kept is seen', async () => {
  mockSave = async () => {
    mockRecipes = [SOUP];
    throw new TypeError('Network request failed');
  };
  await start();
  await addRice();
  await press(t('recipe.save'));
  await press(t('meal.own.cancel'));
  const buttons = alert.mock.calls[0]?.[2] as { style?: string; onPress?: () => void }[];
  await act(async () => buttons.find((one) => one.style === 'destructive')?.onPress?.());
  expect(within(screen.getByTestId('browse-recipes')).getByText(SOUP.name)).toBeOnTheScreen();
});

test('nothing can be changed while it is being saved', async () => {
  let answer: (value: Answer) => void = () => {};
  mockSave = () => new Promise((resolve) => (answer = resolve));
  await start();
  await addRice();
  await press(t('recipe.save'));
  expect(screen.getByTestId('recipe-body').props.pointerEvents).toBe('none');
  await act(async () => answer(refused(400)));
  expect(screen.getByTestId('recipe-body').props.pointerEvents).toBe('auto');
});

// Walk of 29 Dec 2026 on the simulator: the stepper stood there as a bare "1", and one portion of a recipe read "1 portions" under a
// chooser with a single choice.
test('how many portions it makes is written over its number, not only spoken', async () => {
  await start();
  expect(within(screen.getByTestId('recipe-portions')).getByText(t('recipe.portions'))).toBeOnTheScreen();
});

test('one portion is "1 portion", two are "2 portions", and a recipe has no units to choose from', async () => {
  await start();
  await addRice();
  await press(t('recipe.save'));
  const sheet = within(screen.getByTestId('portion-sheet'));
  expect(sheet.queryByTestId('units-0')).toBeNull();
  expect(sheet.getByText('portion')).toBeOnTheScreen();
  await press(t('stepper.increase', { label: t('meal.item.amount', { name: 'Pilaf' }) }));
  expect(sheet.queryByText('portion')).toBeNull();
  expect(sheet.getByText('portions')).toBeOnTheScreen();
});
