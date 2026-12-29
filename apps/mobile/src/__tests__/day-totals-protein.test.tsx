/**
 * Protein on the day's card. K1 (ADR-286 replaces ADR-250 #2): it led the day; the calories left lead now and protein is the first of
 * the three macros, eaten over target. What did not change: the decision reads protein days and the scale, never the calories logged,
 * and the card says so (under Details); a day half a gram short is not done; no target is made up.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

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

const openDetails = async () => act(async () => fireEvent.press(screen.getByTestId('totals-detail')));

test('the calories left are the headline, protein is eaten over target under them; Details says what the decision reads', async () => {
  await show(budget([60, 80]));
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.left', { value: '1,100', unit: t('food.budget.kcalUnit') }));
  expect(screen.getByText('70 / 160 g')).toBeOnTheScreen();
  await openDetails();
  expect(screen.getByText(t('food.totals.reads'))).toBeOnTheScreen();
  expect(screen.getByTestId('macro-carbs')).toBeOnTheScreen();
});

test('one simple card (ADR-270): what is left and what was eaten, the calorie goal once, the one way to change it', async () => {
  await show(budget([60, 80]));
  expect(screen.getByTestId('kcal-eaten')).toHaveTextContent(t('food.eatenLine.text', { value: '1,200', unit: t('food.budget.kcalUnit') }));
  expect(screen.getAllByText(/2,300/)).toHaveLength(1);
  expect(screen.getAllByRole('button', { name: t('thisWeek.targets.editLabel') })).toHaveLength(1);
});

test('protein reached: done, never a negative number (U7)', async () => {
  await show(budget([170, 190]));
  expect(screen.getByLabelText(t('food.totals.proteinDone'))).toBeOnTheScreen();
  expect(screen.getByText('180 / 160 g')).toBeOnTheScreen();
  expect(screen.queryByText(/-\d/)).toBeNull();
});

test('half a gram short is not done, as the week counts it: 159 of 160 (the middle is not rounded first)', async () => {
  await show(budget([150, 169]));
  expect(screen.getByText('159 / 160 g')).toBeOnTheScreen();
  expect(screen.queryByLabelText(t('food.totals.proteinDone'))).toBeNull();
});

test('a day with no target to measure against reads as before: what was eaten, no target made up, no line', async () => {
  await render(
    <ThemeProvider>
      <DayTotals budget={{ state: 'none' } as never} targets={{ state: 'none' } as never} summary={{ day: '2026-12-02', meals: 1, eaten: { kcal: R(400, 500), proteinG: R(20, 30), carbsG: R(40, 50), fatG: R(10, 12) } } as never} />
    </ThemeProvider>,
  );
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.eaten', { value: '450', unit: t('food.budget.kcalUnit') }));
  await openDetails();
  expect(screen.queryByText(t('food.totals.reads'))).toBeNull();
  expect(screen.getByTestId('macro-protein')).toBeOnTheScreen();
});

test('no budget yet, but a protein target (K-1459): protein is measured against it; no calorie target is made up', async () => {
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
  expect(screen.getByText('25 / 150 g')).toBeOnTheScreen();
  expect(screen.queryByTestId('progress-fill')).toBeNull();
  await openDetails();
  expect(screen.getByText(t('food.totals.eaten', { value: '450', unit: t('food.budget.kcalUnit') }))).toBeOnTheScreen();
  expect(screen.getByText(t('food.totals.reads'))).toBeOnTheScreen();
});

test('what was eaten stands under the bar, not beside the big number: the goal keeps its place there (walk of 29 Dec 2026)', async () => {
  await show(budget([60, 80]));
  expect(within(screen.getByTestId('totals-top')).queryByTestId('kcal-eaten')).toBeNull();
  expect(within(screen.getByTestId('totals-top')).getByTestId('goal')).toBeOnTheScreen();
});
