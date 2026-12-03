/**
 * Protein leads the day (K-1451, ADR-250): the call reads protein days and the scale, never the calories logged, so the one number
 * asked of the day is protein, and one line says what the call reads. Calories stay, one step down; without a target nothing changes.
 */
import { render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { DayTotals } from '@/food/DayTotals';
import { ThemeProvider } from '@/theme/theme';

const R = (low: number, high: number) => ({ low, high });
const budget = (protein: [number, number]) =>
  ({
    state: 'ready',
    value: {
      day: '2026-12-02',
      targetKcal: 2300,
      targetProteinG: 160,
      eaten: { kcal: R(1100, 1300), proteinG: R(...protein), carbsG: R(100, 120), fatG: R(30, 40) },
      left: { kcal: R(1000, 1200), proteinG: R(160 - protein[1], 160 - protein[0]) },
    },
  }) as never;
const TARGETS = { state: 'ready', value: { carbsG: 250, fatG: 70 } } as never;

async function show(b: never) {
  await render(
    <ThemeProvider>
      <DayTotals budget={b} targets={TARGETS} />
    </ThemeProvider>,
  );
}

test('protein left is the headline, its bar and eaten over target under it; calories follow; the line says what the call reads', async () => {
  await show(budget([60, 80]));
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.proteinLeft', { value: '90', unit: t('food.totals.gramsShort') }));
  expect(screen.getByText(t('food.totals.left', { value: '1,100', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  expect(screen.getByText(t('food.totals.reads'))).toBeOnTheScreen();
  expect(screen.queryByTestId('macro-protein')).toBeNull();
  expect(screen.getByTestId('macro-carbs')).toBeOnTheScreen();
});

test('one simple card (ADR-270): what is left and what was eaten, the target never beside them; the targets once, with Edit', async () => {
  await show(budget([60, 80]));
  const g = t('food.totals.gramsShort');
  expect(screen.getByTestId('protein-eaten')).toHaveTextContent(t('food.eatenLine.text', { value: '70', unit: g }));
  expect(screen.queryByText(t('food.totals.ofTarget', { eaten: 70, target: 160, unit: g }))).toBeNull();
  expect(screen.getByText(t('thisWeek.targets.valuesNoSteps', { kcal: '2,300', protein: '160' }))).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: t('thisWeek.targets.editLabel') })).toHaveLength(1);
});

test('protein reached: done, never a negative number (U7)', async () => {
  await show(budget([170, 190]));
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.proteinDone'));
});

test('half a gram short is not done, as the week counts it: 1 g left (the middle is not rounded first)', async () => {
  await show(budget([150, 169]));
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.proteinLeft', { value: '1', unit: t('food.totals.gramsShort') }));
});

test('a day with no target to measure against reads as before: what was eaten, no protein lead, no line', async () => {
  await render(
    <ThemeProvider>
      <DayTotals budget={{ state: 'none' } as never} targets={{ state: 'none' } as never} summary={{ day: '2026-12-02', meals: 1, eaten: { kcal: R(400, 500), proteinG: R(20, 30), carbsG: R(40, 50), fatG: R(10, 12) } } as never} />
    </ThemeProvider>,
  );
  expect(screen.queryByTestId('protein-lead')).toBeNull();
  expect(screen.queryByText(t('food.totals.reads'))).toBeNull();
  expect(screen.getByTestId('macro-protein')).toBeOnTheScreen();
});

test('no budget yet, but a protein target (K-1459): protein still leads, on what was eaten; no calorie target is made up', async () => {
  await render(
    <ThemeProvider>
      <DayTotals
        budget={{ state: 'none' } as never}
        targets={{ state: 'none' } as never}
        summary={{ day: '2026-12-02', meals: 1, eaten: { kcal: R(400, 500), proteinG: R(20, 30), carbsG: R(40, 50), fatG: R(10, 12) } } as never}
        proteinTargetG={150}
      />
    </ThemeProvider>,
  );
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.proteinLeft', { value: '125', unit: t('food.totals.gramsShort') }));
  expect(screen.getByText(t('food.totals.eaten', { value: '450', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  expect(screen.getByText(t('food.totals.reads'))).toBeOnTheScreen();
});
