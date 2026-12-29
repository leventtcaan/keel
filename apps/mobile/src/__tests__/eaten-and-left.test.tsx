/**
 * What was eaten and what is left add up to the target on every place that says them (K-1591): the Food tab, Today's food card, Today's
 * line and the widget round the same half the same way.
 */
import { render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';

import { DayTotals } from '@/food/DayTotals';
import { ThemeProvider } from '@/theme/theme';
import { FoodLine } from '@/today/FoodLine';
import { TodayFood } from '@/today/TodayFood';

jest.mock('expo-router', () => ({ router: { push: () => {} } }));

const FLAT = { low: 0, high: 0 };
const budget = {
  state: 'ready' as const,
  value: {
    day: '2026-12-29',
    targetKcal: 2000,
    targetProteinG: 150,
    eaten: { kcal: { low: 1000, high: 1001 }, proteinG: FLAT, carbsG: FLAT, fatG: FLAT },
    left: { kcal: { low: 999, high: 1000 }, proteinG: { low: 150, high: 150 } },
  },
};
const none = { state: 'none' as const };

test.each([
  ['the Food tab', <DayTotals key="f" budget={budget as never} targets={none as never} />],
  ["Today's food card", <TodayFood key="t" budget={budget as never} targets={none as never} />],
  ["Today's food line", <FoodLine key="l" budget={budget as never} />],
])('%s: 1,001 eaten of 2,000 leaves 999, never 1,000', async (_, place) => {
  await render(<ThemeProvider scheme="light">{place}</ThemeProvider>);
  expect(screen.getAllByText(/\b999\b/).length).toBeGreaterThan(0);
  expect(screen.queryAllByText(/^1,000\b/)).toEqual([]);
});

test('no place rounds what is left on its own', () => {
  const src = path.resolve(__dirname, '..');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === '__tests__' ? [] : files(path.join(dir, e.name))) : [path.join(dir, e.name)]));
  const users = files(src).filter((f) => /\.tsx?$/.test(f) && /budgetLine\(/.test(fs.readFileSync(f, 'utf8')) && !f.endsWith('food/budget.ts'));
  expect(users.length).toBeGreaterThan(5);
  for (const file of users) expect([file, /\bmid\((kcal|line|left)\)/.test(fs.readFileSync(file, 'utf8'))]).toEqual([file, false]);
});
