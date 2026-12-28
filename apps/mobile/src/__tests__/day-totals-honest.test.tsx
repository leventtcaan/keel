/**
 * Totals say only what is true of the shown day (K-1524, tour O62/O67): a past day is a closed day ("under target", never "left"),
 * and a day that could not be read is not 0.
 */
import { render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { DayTotals } from '@/food/DayTotals';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';

const R = (low: number, high: number) => ({ low, high });
const ready = (left: [number, number], kcalLeft: [number, number]) =>
  ({
    state: 'ready',
    value: {
      day: '2026-12-02',
      targetKcal: 2300,
      targetProteinG: 160,
      eaten: { kcal: R(1100, 1300), proteinG: R(60, 80), carbsG: R(100, 120), fatG: R(30, 40) },
      left: { kcal: R(...kcalLeft), proteinG: R(...left) },
    },
  }) as never;
const TARGETS = { state: 'ready', value: { carbsG: 250, fatG: 70 } } as never;
const unit = t('food.budget.kcalUnit');
const g = t('food.totals.gramsShort');

async function show(budget: never, extra: { past?: boolean } = {}) {
  await render(
    <ThemeProvider>
      <DayTotals budget={budget} targets={TARGETS} {...extra} />
    </ThemeProvider>,
  );
}

test('a past day: calories and protein read as under target, never as left', async () => {
  await show(ready([80, 100], [1000, 1200]), { past: true });
  expect(screen.getByText(t('food.totals.past.under', { value: '1,100', unit }))).toBeOnTheScreen();
  expect(screen.getByText('70 / 160 g')).toBeOnTheScreen(); // K1 (ADR-286): was "90 g protein under target" as the lead
  expect(screen.queryByText(t('food.totals.left', { value: '1,100', unit }))).toBeNull();
  expect(screen.queryByText(t('food.totals.proteinLeft', { value: '90', unit: g }))).toBeNull();
});

test('a past day at the target: the day\'s target, not today\'s', async () => {
  await show(ready([80, 100], [-50, 50]), { past: true });
  expect(screen.getByText(t('food.budget.pastAround'))).toBeOnTheScreen();
  expect(screen.queryByText(t('food.budget.around'))).toBeNull();
});

test('a past day over the target: the value over target, no "today" caption', async () => {
  await show(ready([80, 100], [-400, -200]), { past: true });
  expect(screen.getByText(t('food.totals.past.over', { value: '300', unit }))).toBeOnTheScreen();
  expect(screen.queryByText(t('food.budget.over'))).toBeNull();
});

test('today keeps today\'s words', async () => {
  await show(ready([80, 100], [1000, 1200]));
  expect(screen.getByText(t('food.totals.left', { value: '1,100', unit }))).toBeOnTheScreen();
  expect(screen.getByRole('header')).toHaveTextContent(t('food.totals.left', { value: '1,100', unit })); // K1 (ADR-286): protein was the lead
});

test('a day that could not be read: no numbers, one honest line, never "0 kcal eaten"', async () => {
  await show({ state: 'failed' } as never);
  expect(screen.getByText(t('food.totals.unread'))).toBeOnTheScreen();
  expect(screen.queryByText(t('food.totals.eaten', { value: '0', unit }))).toBeNull();
  expect(screen.queryByTestId('macros')).toBeNull();
  expect(screen.queryByTestId('headline')).toBeNull();
});

test.each(['light', 'dark'] as const)('%s: the empty part of the protein, carb and fat bars is outlined, as the calorie bar (K-1558)', async (scheme) => {
  await render(
    <ThemeProvider scheme={scheme}>
      <DayTotals budget={ready([80, 100], [1000, 1200])} targets={TARGETS} />
    </ThemeProvider>,
  );
  for (const key of ['protein', 'carbs', 'fat']) {
    expect(screen.getByTestId(`macro-fill-${key}`).parent).toHaveStyle({ borderColor: palettes[scheme].edge, borderWidth: tokens.border.hairline });
  }
});
