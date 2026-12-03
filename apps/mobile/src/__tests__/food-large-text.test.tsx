/**
 * The food screens at the largest text sizes (K-1341, walk-through of 30 Nov #11): side-by-side texts go one under the other, so nothing
 * breaks letter by letter. Three macros stand in a column, a meal's name has its own line above its calories and buttons, a food row's
 * calories go under its name. At an ordinary size every one stays on its row.
 */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import type { components } from '@/api/schema';
import { DayTotals } from '@/food/DayTotals';
import { FoodList } from '@/food/FoodList';
import { MealList } from '@/food/MealList';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];

let mockStacked = false;
jest.mock('@/food/useStacked', () => ({ useStacked: () => mockStacked }));

const R = (low: number, high: number) => ({ low, high });
const EATEN = { kcal: R(400, 500), proteinG: R(20, 30), carbsG: R(40, 50), fatG: R(10, 12) };
const BUDGET = { state: 'ready', value: { day: '2026-09-29', targetKcal: 2000, targetProteinG: 150, eaten: EATEN, left: { kcal: R(1500, 1600), proteinG: R(120, 130) } } } as never;
const TARGETS = { state: 'ready', value: { carbsG: 200, fatG: 70 } } as never;
const MEAL: Schemas['Meal'] = {
  id: 'm1',
  clientId: 'c1',
  eatenAt: '2026-09-29T09:00:00Z',
  slot: 'SNACK',
  items: [{ foodId: 'f1', name: 'Yogurt', amount: { quantity: 170, unit: 'g', certainty: 'ESTIMATED' }, kcal: R(150, 170), proteinG: R(15, 17) }],
  kcal: R(150, 170),
  proteinG: R(15, 17),
} as never;

const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <DayTotals budget={BUDGET} targets={TARGETS} />
      <MealList
        meals={[{ ...MEAL, waiting: false } as never]}
        complete
        isToday
        emptySlots={['BREAKFAST']}
        onEditItem={() => {}}
        onDeleteItem={() => {}}
        onDeleteSlot={() => {}}
        onAdd={() => {}}
      />
      <FoodList rows={[{ key: 'r', testID: 'row', name: 'Greek yogurt, plain', sub: '1 container', kcal: 165, openLabel: 'Open', onOpen: () => {}, onLog: () => {} }]} />
    </ThemeProvider>,
  );
}

describe('at an ordinary text size', () => {
  beforeEach(() => {
    mockStacked = false;
  });

  test('the macros, a meal header and a food row keep their rows', async () => {
    await show();
    expect(flat('macros').flexDirection).toBe('row');
    expect(flat('header-SNACK').flexWrap).not.toBe('wrap');
    expect(flat('row').flexDirection).toBe('row');
  });
});

describe('at the largest text sizes', () => {
  beforeEach(() => {
    mockStacked = true;
  });

  test('the three macros stand one under the other', async () => {
    await show();
    expect(flat('macros').flexDirection).toBe('column');
  });

  test('a macro\'s number and its unit never part: "175 g" is held by a no-break space (coordinator, AX5)', async () => {
    await show();
    // Carbs and fat as eaten over target; protein leads with what is left, its eaten amount under the bar (ADR-270).
    const values = screen.getAllByText(/\/ \d+\u00a0g$/, { normalizer: (text: string) => text });
    expect(values).toHaveLength(2);
    expect(screen.getByTestId('protein-eaten')).toHaveTextContent(/^\D+\d+\u00a0g$/, { normalizer: (text: string) => text });
  });

  test("a meal's name has a line of its own; its calories and buttons go under it", async () => {
    await show();
    expect(flat('header-SNACK').flexWrap).toBe('wrap');
    expect(flat('slot-SNACK').flexBasis).toBe('100%');
  });

  test("a food row's calories go under its name", async () => {
    await show();
    expect(flat('row').flexDirection).toBe('column');
  });

  test("an empty meal's name and its word wrap instead of squeezing", async () => {
    await show();
    expect(flat('empty-BREAKFAST').flexWrap).toBe('wrap');
    // The name grows (flex 1) on an ordinary row; a wrap breaks by the basis, so the name must have a line of its own (review).
    expect(flat('name-empty-BREAKFAST').flexBasis).toBe('100%');
  });
});

describe('the text size changed while the screen is open (simulator, 30 Nov)', () => {
  test('the stacked parts are laid out again from nothing, not restyled in place', async () => {
    mockStacked = false;
    const ui = () => (
      <ThemeProvider scheme="light">
        <DayTotals budget={BUDGET} targets={TARGETS} />
        <FoodList rows={[{ key: 'r', testID: 'row', name: 'Greek yogurt, plain', sub: '1 container', kcal: 165, openLabel: 'Open', onOpen: () => {}, onLog: () => {} }]} />
      </ThemeProvider>
    );
    await render(ui());
    const before = [screen.getByTestId('macros'), screen.getByTestId('row')];
    await screen.rerender(ui());
    expect([screen.getByTestId('macros'), screen.getByTestId('row')]).toEqual(before);
    mockStacked = true;
    await screen.rerender(ui());
    // Yoga kept the old row's sizes when only the style changed: each part is a new one.
    expect(screen.getByTestId('macros')).not.toBe(before[0]);
    expect(screen.getByTestId('row')).not.toBe(before[1]);
  });
});
