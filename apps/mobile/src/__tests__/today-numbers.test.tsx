/**
 * The numbers on Today (K-1206, K-1586): the weight's trend, and only once the server says it is ready (U8); the calories left and the
 * macros. Every figure is the server's (U1), a part that is not there leaves the way to log and never a zero made up. The tests of the
 * tiles that were here hold on the cards that took their place (K-1591).
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { progressParams } from '@/progress/params';
import { ThemeProvider } from '@/theme/theme';
import { type WeightRead, loadWeight, spanText, stepsNumber, weightNumber } from '@/today/numbers';
import type { Loaded } from '@/today/today';
import { TodayFood } from '@/today/TodayFood';
import { TodayWeight } from '@/today/TodayWeight';
import { type UnitSystem, formatWeight } from '@/units/units';

type Schemas = components['schemas'];

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

const ready = <T,>(value: T): Loaded<T> => ({ state: 'ready', value });
const BUDGET: Schemas['DayBudget'] = {
  day: '2026-12-25',
  targetKcal: 2300,
  targetProteinG: 140,
  eaten: { kcal: { low: 900, high: 1100 }, proteinG: { low: 60, high: 80 }, carbsG: { low: 90, high: 110 }, fatG: { low: 20, high: 30 } },
  left: { kcal: { low: 1240, high: 1480 }, proteinG: { low: 60, high: 80 } },
};
const TARGETS: Schemas['Targets'] = { stepsPerDay: 10000, trainingSessionsPerWeek: 3 };
const SUMMARY = (count: number, trendReady: boolean): Schemas['WeighInSummary'] => ({ weighInCount: count, trendMinWeighIns: 7, trendReady });
const READY_WEIGHT: WeightRead = {
  summary: ready(SUMMARY(20, true)),
  trend: ready([
    { day: '2026-12-04', kg: 81 },
    { day: '2026-12-25', kg: 80.3 },
  ]),
};

const draw = async (node: React.ReactElement) => {
  await render(<ThemeProvider scheme="light">{node}</ThemeProvider>);
  await act(async () => {});
};
const show = ({ weight = READY_WEIGHT, units = 'METRIC' }: { weight?: WeightRead; units?: UnitSystem } = {}) =>
  draw(<TodayWeight weight={weightNumber(weight, units)} steps={null} units={units} />);
const food = (budget: Loaded<Schemas['DayBudget']>, targets: Loaded<Schemas['Targets']> = { state: 'none' }) => draw(<TodayFood budget={budget} targets={targets} />);
/** No number and no count: the card says it has none yet, with the way to log. */
const onlyLog = () => {
  expect(screen.getByText(t('thisWeek.weight.none'))).toBeOnTheScreen();
  expect(within(screen.getByTestId('weight-row')).queryByText(/\d/)).toBeNull();
  expect(screen.getByRole('button', { name: t('thisWeek.weight.logLabel') })).toBeOnTheScreen();
};

/** Not read: the row's name and the way to log, and nothing that says there is no weight (K-1591). */
const nameAndLog = () => {
  expect(screen.getByText(t('thisWeek.weight.title'))).toBeOnTheScreen();
  expect(screen.queryByText(t('thisWeek.weight.none'))).toBeNull();
  expect(within(screen.getByTestId('weight-row')).queryByText(/\d/)).toBeNull();
  expect(screen.getByRole('button', { name: t('thisWeek.weight.logLabel') })).toBeOnTheScreen();
};

beforeEach(() => jest.clearAllMocks());

describe('the weight', () => {
  test('the weight change over the window is the two trend numbers apart, a plain sign, no judgement', async () => {
  // K1 (ADR-260 #8): the period is shown, not only spoken: "-5.7 kg" alone had no timeframe.
    await show();
    expect(screen.getByText('-0.7 kg, 3 weeks')).toBeOnTheScreen();
  });

  test('the change names its unit and its period, as the Progress weight card does (the first day drawn to the latest)', async () => {
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-10-02', kg: 85.2 }, { day: '2026-12-25', kg: 80.5 }]) } });
    expect(screen.getByText('-4.7 kg, 12 weeks')).toBeOnTheScreen();
    expect(screen.queryByText(/ wk| d$/)).toBeNull();
    expect(screen.getByLabelText(/Down 4\.7 kg over 12 weeks/)).toBeOnTheScreen();
    await screen.unmount();
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-12-20', kg: 80 }, { day: '2026-12-25', kg: 80.5 }]) } });
    expect(screen.getByText('+0.5 kg, 5 days')).toBeOnTheScreen();
    expect(screen.getByLabelText(/Up 0\.5 kg over 5 days/)).toBeOnTheScreen();
  });

  test('the period is never rounded up (ADR-274 #3): 11 days are 11 days, whole weeks are weeks, longer ones the weeks they lasted', async () => {
    expect(spanText('2026-12-14', '2026-12-25')).toBe(t('thisWeek.numbers.spanDays', { days: 11 }));
    expect(spanText('2026-12-11', '2026-12-25')).toBe(t('thisWeek.numbers.spanWeeks', { weeks: 2 }));
    expect(spanText('2026-12-18', '2026-12-25')).toBe(t('thisWeek.numbers.spanWeek', { weeks: 1 }));
    expect(spanText('2026-12-15', '2026-12-25')).toBe(t('thisWeek.numbers.spanDays', { days: 10 }));
    expect(spanText('2026-10-02', '2026-12-27')).toBe(t('thisWeek.numbers.spanWeeks', { weeks: 12 })); // 86 days: 12 whole weeks, not 13
    expect(spanText('2026-11-25', '2026-12-25')).toBe(t('thisWeek.numbers.spanWeeks', { weeks: 4 })); // 30 days
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-12-14', kg: 80.6 }, { day: '2026-12-25', kg: 80.3 }]) } });
    expect(screen.getByText('-0.3 kg, 11 days')).toBeOnTheScreen();
  });

  test('up and steady read the same way', async () => {
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-12-04', kg: 80 }, { day: '2026-12-25', kg: 80.5 }]) } });
    expect(screen.getByText('+0.5 kg, 3 weeks')).toBeOnTheScreen();
    await screen.unmount();
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-12-04', kg: 80.3 }, { day: '2026-12-25', kg: 80.3 }]) } });
    expect(screen.getByText('0.0 kg, 3 weeks')).toBeOnTheScreen();
  });

  test('pounds for a user on pounds, the change as the two shown numbers differ', async () => {
    await show({ units: 'IMPERIAL' });
    expect(screen.getByText(formatWeight(80.3, 'IMPERIAL'))).toBeOnTheScreen();
    expect(screen.getByText('-1.6 lb, 3 weeks')).toBeOnTheScreen();
    expect(screen.queryByText(formatWeight(80.3, 'METRIC'))).toBeNull();
    expect(screen.getByLabelText(/Down 1\.6 lb over 3 weeks/)).toBeOnTheScreen();
  });

  test('one day of trend is the value alone: no change to say', async () => {
    await show({ weight: { ...READY_WEIGHT, trend: ready([{ day: '2026-12-25', kg: 80.3 }]) } });
    expect(screen.getByText(formatWeight(80.3, 'METRIC'))).toBeOnTheScreen();
    expect(screen.queryByText(/^[+-]\d/)).toBeNull();
    expect(screen.queryByText(/ wk$| d$/)).toBeNull();
  });

  test('it opens Progress; its line is drawn from the server\'s points, the latest one marked', async () => {
    await show({ weight: { ...READY_WEIGHT, trend: ready([89.6, 89, 88.4, 87.4].map((kg, i) => ({ day: `2026-12-${String(4 + 7 * i).padStart(2, '0')}`, kg }))) } });
    // Hidden from screen readers (the number and its change are read), so it is looked up among hidden ones.
    expect(String(screen.getByTestId('trend-line', { includeHiddenElements: true }).props.d).match(/[ML]/g)).toHaveLength(4);
    expect(screen.getByTestId('trend-end', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('number-weight'));
    expect(mockNavigate).toHaveBeenCalledWith('/progress');
  });
});

describe('the trend is hidden until the server says it is ready (U8)', () => {
  test('the weigh-ins toward it instead, never the latest weigh-in', async () => {
    await show({ weight: { summary: ready(SUMMARY(3, false)), trend: null } });
    expect(screen.getByText(t('thisWeek.weight.first', { count: 3, min: 7 }))).toBeOnTheScreen();
    expect(screen.queryByText(formatWeight(80.3, 'METRIC'))).toBeNull();
  });

  test('ready but no day in the window: only the way to log, not "7 of 7"', async () => {
    await show({ weight: { summary: ready(SUMMARY(9, true)), trend: ready([]) } });
    onlyLog();
  });

  test('no summary (no consent, none): only the way to log, and no complaint', async () => {
    for (const summary of [{ state: 'none' }, { state: 'consent' }] as Loaded<Schemas['WeighInSummary']>[]) {
      await show({ weight: { summary, trend: null } });
      onlyLog();
      await screen.unmount();
    }
    expect(weightNumber(undefined, 'METRIC')).toBeNull();
  });

  test('an account with no weigh-in at all still hears "No weight yet"', async () => {
    await show({ weight: { summary: ready(SUMMARY(0, false)), trend: null } });
    onlyLog();
    expect(screen.queryByText(t('thisWeek.weight.title'))).toBeNull();
  });

  test('the summary not read (offline): the way to log, never "No weight yet" to someone who has weighed', async () => {
    await show({ weight: { summary: { state: 'failed', problem: 'NoConnection' }, trend: null } });
    nameAndLog();
  });

  test('a trend that could not be read says nothing of the user: only the way to log, not "7 of 7"', async () => {
    await show({ weight: { summary: ready(SUMMARY(9, true)), trend: { state: 'failed', problem: 'ServerError' } } });
    nameAndLog();
  });
});

describe('the food', () => {
  const amount = () => within(screen.getByTestId('food-line-open'));

  test("one number, the middle of the server's range; the number opens the day's food, Log food the meal", async () => {
    await food(ready(BUDGET));
    expect(amount().getByText('1,360')).toBeOnTheScreen();
    expect(amount().getByText(t('thisWeek.food.kcalLeft'))).toBeOnTheScreen();
    expect(screen.queryByText(/1,240|1,480/)).toBeNull();
    await fireEvent.press(screen.getByTestId('food-line-open'));
    expect(mockNavigate).toHaveBeenCalledWith('/food');
    await fireEvent.press(screen.getByRole('button', { name: t('thisWeek.food.logLabel') }));
    expect(mockPush).toHaveBeenCalledWith('/meal');
  });

  test('nothing eaten: the same name and one number, the target itself', async () => {
    const none = { low: 0, high: 0 };
    await food(ready({ ...BUDGET, eaten: { kcal: none, proteinG: none, carbsG: none, fatG: none }, left: { kcal: { low: 2300, high: 2300 }, proteinG: { low: 140, high: 140 } } }));
    expect(amount().getByText('2,300')).toBeOnTheScreen();
    expect(amount().getByText(t('thisWeek.food.kcalLeft'))).toBeOnTheScreen();
  });

  test('before the first call there is no split: what was eaten of carbs and fat alone, protein of the budget\'s target', async () => {
    await food(ready(BUDGET));
    expect(screen.getByTestId('today-protein')).toHaveTextContent(/70.*140/);
    expect(screen.getByTestId('today-carbs')).toHaveTextContent(t('food.totals.of', { eaten: 100, unit: t('food.totals.gramsShort') }) + t('food.totals.carbs'));
    expect(screen.queryByTestId('today-fill-carbs')).toBeNull();
  });

  test('a protein target of 0 (a plan without one) is no target: what was eaten alone, no bar', async () => {
    await food(ready({ ...BUDGET, targetProteinG: 0 }));
    expect(screen.getByTestId('today-protein')).toHaveTextContent(/^70/);
    expect(screen.queryByTestId('today-fill-protein')).toBeNull();
  });

  test('no budget (none, or not read): no number and no complaint, only the way to log', async () => {
    for (const budget of [{ state: 'none' }, { state: 'failed', problem: 'NoConnection' }] as Loaded<Schemas['DayBudget']>[]) {
      await food(budget);
      expect(screen.getByRole('button', { name: t('thisWeek.food.logLabel') })).toBeOnTheScreen();
      expect(within(screen.getByTestId('food-line')).queryByText(/\d/)).toBeNull();
      await screen.unmount();
    }
  });
});

describe('the trend is read', () => {
  const api = (summary: Schemas['WeighInSummary']) => {
    const GET = jest.fn(async (path: string, _init?: unknown) => ({ data: path === '/v1/weigh-ins/summary' ? summary : [], response: new Response(null, { status: 200 }) }));
    return { GET, client: { GET } as unknown as ApiClient };
  };

  test("over the Progress chart's window, to the day shown", async () => {
    const { GET, client } = api(SUMMARY(20, true));
    await loadWeight(client, '2026-12-25');
    const from = new Date(Date.UTC(2026, 11, 25 - (progressParams.weightChartDays - 1))).toISOString().slice(0, 10);
    expect(GET).toHaveBeenLastCalledWith('/v1/weight-trend', { params: { query: { from, to: '2026-12-25' } } });
  });

  test('only once the server says it is ready', async () => {
    const { GET, client } = api(SUMMARY(3, false));
    await loadWeight(client, '2026-12-25');
    expect(GET.mock.calls.map(([path]) => path)).toEqual(['/v1/weigh-ins/summary']);
  });
});

describe('the numbers as functions', () => {
  test('steps before the first call: the starting target stands in when /v1/targets has none', () => {
    const starting = ready({ stepsPerDay: 7000 } as Schemas['StartingTarget']);
    expect(stepsNumber({ state: 'none' }, starting, 3000)).toEqual({ steps: 3000, target: 7000 });
    expect(stepsNumber(ready(TARGETS), starting, 3000)).toEqual({ steps: 3000, target: 10000 });
    expect(stepsNumber({ state: 'none' }, { state: 'none' }, 3000)).toBeNull();
    expect(stepsNumber({ state: 'none' }, undefined, 3000)).toBeNull();
  });
  test('steps keep the target without a count', () => {
    expect(stepsNumber(ready(TARGETS), undefined, null)).toEqual({ steps: null, target: 10000 });
    expect(stepsNumber(ready(TARGETS), undefined, 0)).toEqual({ steps: 0, target: 10000 });
    expect(stepsNumber({ state: 'consent' }, undefined, 5)).toBeNull();
  });
  test('weight: waiting counts cap at the minimum', () => {
    expect(weightNumber({ summary: ready(SUMMARY(12, false)), trend: null }, 'METRIC')).toEqual({ kind: 'waiting', count: 7, min: 7 });
  });
});
