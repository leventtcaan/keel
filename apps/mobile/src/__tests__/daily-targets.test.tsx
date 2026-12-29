/**
 * The user's own daily targets (ADR-110 #2-#4, K-1311): one page, Daily targets (Settings › You and the Targets line on This week
 * open it), each target with the number in force, the engine's suggestion beside it and "Yours" on the user's own; a number
 * set is sent as is (the server keeps it and goes on from it), Back to suggested is one tap, calories under the resting
 * estimate ask first with the two numbers, and calories wait for the first check-in. Every number on the page is the server's (U1).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { DayTotals } from '@/food/DayTotals';
import { DailyTargetsEditor } from '@/settings/DailyTargets';
import { DETAIL_PARTS } from '@/settings/detail';
import { FoodLine } from '@/today/FoodLine';
import { TargetsLine } from '@/today/TargetsLine';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];

const DAILY: Schemas['DailyTargets'] = {
  calories: { value: 2350, suggested: 2350, own: false },
  protein: { value: 150, suggested: 150, own: false },
  steps: { value: 8000, suggested: 9000, own: true },
  bmrKcal: 1650,
};
let mockDaily: Schemas['DailyTargets'] = DAILY;
let mockStatus = 200;
let mockThrows = false;
const mockCalls: { method: string; path: string; init?: unknown }[] = [];
const answer = () =>
  mockStatus === 200 ? { data: mockDaily, response: { status: 200 } } : { error: { code: 'CONFLICT' }, response: { status: mockStatus } };
const mockServices = {
  api: {
    GET: async (path: string, init?: unknown) => {
      mockCalls.push({ method: 'GET', path, init });
      return answer();
    },
    PUT: async (path: string, init?: unknown) => {
      mockCalls.push({ method: 'PUT', path, init });
      if (mockThrows) throw new Error('NoConnection');
      return answer();
    },
    DELETE: async (path: string, init?: unknown) => {
      mockCalls.push({ method: 'DELETE', path, init });
      if (mockThrows) throw new Error('NoConnection');
      return answer();
    },
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => 'METRIC',
}));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockDaily = DAILY;
  mockStatus = 200;
  mockThrows = false;
});

async function show() {
  await render(
    <ThemeProvider>
      <DailyTargetsEditor />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const row = (what: 'calories' | 'protein' | 'steps') => screen.getByRole('button', { name: new RegExp(`^${t(`dailyTargets.${what}`)}`) });
const sent = (method: string) => mockCalls.filter((c) => c.method === method);
async function setTo(what: 'calories' | 'protein' | 'steps', value: string) {
  await fireEvent.press(row(what));
  await fireEvent.changeText(screen.getByLabelText(t('dailyTargets.inputLabel', { what: t(`dailyTargets.${what}`) })), value);
  await fireEvent.press(screen.getByRole('button', { name: t('dailyTargets.save') }));
  await act(async () => {});
}

describe('the page', () => {
  test('is a page under Settings, titled Daily targets', () => {
    expect(DETAIL_PARTS.targets).toBe('dailyTargets.title');
  });

  test('each target: the number in force, the suggestion beside it, Yours on the user\'s own', async () => {
    await show();
    expect(mockCalls[0]).toMatchObject({ method: 'GET', path: '/v1/targets/daily' });
    expect(screen.getByText(t('dailyTargets.kcal', { value: '2,350' }))).toBeTruthy();
    expect(screen.getByText(t('dailyTargets.grams', { value: '150' }))).toBeTruthy();
    expect(screen.getByText(t('dailyTargets.stepsValue', { value: '8,000' }))).toBeTruthy();
    expect(screen.getByText(t('dailyTargets.suggested', { value: t('dailyTargets.stepsValue', { value: '9,000' }) }))).toBeTruthy();
    expect(screen.getAllByText(t('dailyTargets.yours'))).toHaveLength(1);
  });

  test('with no number to start from yet (no weigh-in) calories are not set here: the row says when, and does not open (ADR-110 Ek 2)', async () => {
    mockDaily = { protein: DAILY.protein, steps: DAILY.steps, bmrKcal: DAILY.bmrKcal };
    await show();
    expect(screen.getByText(t('dailyTargets.caloriesLater'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: new RegExp(`^${t('dailyTargets.calories')}`) })).toBeNull();
    expect(row('protein')).toBeTruthy();
  });

  test('a page that could not be read says so, with no number made up', async () => {
    mockStatus = 500;
    await show();
    expect(screen.getByText(t('dailyTargets.unread'))).toBeTruthy();
    expect(screen.queryByText(/kcal/)).toBeNull();
  });
});

describe('setting a number', () => {
  test('the number typed is sent as the user\'s own, and the page shows what the server answers', async () => {
    await show();
    mockDaily = { ...DAILY, protein: { value: 170, suggested: 150, own: true } };
    await setTo('protein', '170');
    expect(sent('PUT')).toEqual([{ method: 'PUT', path: '/v1/targets', init: { body: { proteinG: 170 } } }]);
    expect(screen.getByText(t('dailyTargets.grams', { value: '170' }))).toBeTruthy();
    expect(screen.getAllByText(t('dailyTargets.yours'))).toHaveLength(2);
  });

  test('Save with the number as it was changes nothing: not sent, not "Yours", the row closes', async () => {
    await show();
    const before = screen.getAllByText(t('dailyTargets.yours')).length;
    await setTo('protein', String(DAILY.protein.value));
    expect(sent('PUT')).toHaveLength(0);
    expect(screen.getAllByText(t('dailyTargets.yours'))).toHaveLength(before);
    expect(screen.queryByLabelText(t('dailyTargets.inputLabel', { what: t('dailyTargets.protein') }))).toBeNull();
  });

  test('the page says what an own calorie number does: the coach goes on from it', async () => {
    await show();
    await fireEvent.press(row('calories'));
    expect(screen.getByText(t('dailyTargets.caloriesNote'))).toBeTruthy();
  });

  test('calories under the resting estimate ask first, with the two numbers; keeping sends the user\'s', async () => {
    await show();
    await setTo('calories', '1300');
    expect(sent('PUT')).toHaveLength(0);
    expect(screen.getByText(t('dailyTargets.underRest', { value: '1,300', rest: '1,650' }))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('dailyTargets.keepOwn', { value: '1,300' }) }));
    await act(async () => {});
    expect(sent('PUT')).toEqual([{ method: 'PUT', path: '/v1/targets', init: { body: { targetKcal: 1300 } } }]);
  });

  test('or uses the resting estimate instead', async () => {
    await show();
    await setTo('calories', '1300');
    await fireEvent.press(screen.getByRole('button', { name: t('dailyTargets.useRest', { value: '1,650' }) }));
    await act(async () => {});
    expect(sent('PUT')).toEqual([{ method: 'PUT', path: '/v1/targets', init: { body: { targetKcal: 1650 } } }]);
  });

  test('not a whole number: Save is off, nothing sent', async () => {
    await show();
    await fireEvent.press(row('steps'));
    await fireEvent.changeText(screen.getByLabelText(t('dailyTargets.inputLabel', { what: t('dailyTargets.steps') })), 'abc');
    expect(screen.getByRole('button', { name: t('dailyTargets.save') })).toBeDisabled();
  });

  test('refused by the server (out of bounds, or calories before the plan): said, the number stays as it was', async () => {
    await show();
    mockStatus = 400;
    await setTo('protein', '9999');
    expect(screen.getByText(t('dailyTargets.failed'))).toBeTruthy();
    expect(screen.getByText(t('dailyTargets.grams', { value: '150' }))).toBeTruthy();
  });

  test('no connection: said, the number stays, and Save can be pressed again', async () => {
    await show();
    mockThrows = true;
    await setTo('protein', '170');
    expect(screen.getByText(t('dailyTargets.failed'))).toBeTruthy();
    expect(screen.getByText(t('dailyTargets.grams', { value: '150' }))).toBeTruthy();
    expect(screen.getByRole('button', { name: t('dailyTargets.save') })).toBeEnabled();
  });

  test('no connection on Back to suggested: said, and the button can be pressed again', async () => {
    await show();
    await fireEvent.press(row('steps'));
    mockThrows = true;
    const back = screen.getByRole('button', { name: t('dailyTargets.backLabel', { what: t('dailyTargets.steps') }) });
    await fireEvent.press(back);
    await act(async () => {});
    expect(screen.getByText(t('dailyTargets.failed'))).toBeTruthy();
    expect(back).toBeEnabled();
  });

  test('Back to suggested: one tap on an own number', async () => {
    await show();
    await fireEvent.press(row('steps'));
    await fireEvent.press(screen.getByRole('button', { name: t('dailyTargets.backLabel', { what: t('dailyTargets.steps') }) }));
    await act(async () => {});
    expect(sent('DELETE')).toEqual([{ method: 'DELETE', path: '/v1/targets/own/{field}', init: { params: { path: { field: 'STEPS' } } } }]);
  });

  test('no Back to suggested on a number that is the suggestion already', async () => {
    await show();
    await fireEvent.press(row('protein'));
    expect(screen.queryByRole('button', { name: t('dailyTargets.backLabel', { what: t('dailyTargets.protein') }) })).toBeNull();
  });
});

describe('the Targets line on This week', () => {
  test('the three numbers in force and Edit, opening the page', async () => {
    await render(
      <ThemeProvider>
        <TargetsLine kcal={2350} proteinG={150} steps={8000} />
      </ThemeProvider>,
    );
    expect(screen.getByText('2,350 kcal · 150 g · 8,000 steps')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('thisWeek.targets.editLabel') }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'targets' } });
  });

  test('before the first check-in: protein and steps, no calories made up', async () => {
    await render(
      <ThemeProvider>
        <TargetsLine kcal={null} proteinG={150} steps={7000} />
      </ThemeProvider>,
    );
    expect(screen.getByText('150 g · 7,000 steps')).toBeTruthy();
  });

  test('without steps (the Food page): the food targets alone; protein alone before a calorie target (ADR-270)', async () => {
    await render(
      <ThemeProvider>
        <TargetsLine kcal={2350} proteinG={150} />
        <TargetsLine kcal={null} proteinG={140} />
      </ThemeProvider>,
    );
    expect(screen.getByText('2,350 kcal · 150 g')).toBeTruthy();
    expect(screen.getByText('140 g')).toBeTruthy();
  });

  test('a calorie target alone, and nothing known: the one known, or no line (review: the way never hangs on another number)', async () => {
    await render(
      <ThemeProvider>
        <TargetsLine kcal={2350} proteinG={null} />
      </ThemeProvider>,
    );
    expect(screen.getByText('2,350 kcal')).toBeTruthy();
    await render(
      <ThemeProvider>
        <TargetsLine kcal={null} proteinG={null} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('targets-line')).toBeNull();
  });

  test('the numbers are the button\'s value: a screen reader with hints off still hears them', async () => {
    await render(
      <ThemeProvider>
        <TargetsLine kcal={2350} proteinG={150} steps={8000} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: t('thisWeek.targets.editLabel') }).props.accessibilityValue).toEqual({ text: '2,350 kcal · 150 g · 8,000 steps' });
  });
});

// K-1412 (owner, 30 Nov): only "left" showed; what was eaten and the target were a screen reader's alone, and 2,700 could not be found to
// change. ADR-270: what was eaten is written under each bar; the target stands once, in the Targets line, the one way to change it (the
// Food page opens Daily targets on Calories). No second pencil beside a number.
describe('eaten written, the target once, one way to its editor', () => {
  const R = (low: number, high: number) => ({ low, high });
  const BUDGET: Schemas['DayBudget'] = {
    day: '2026-11-30',
    targetKcal: 2700,
    targetProteinG: 150,
    eaten: { kcal: R(1180, 1300), proteinG: R(60, 70), carbsG: R(120, 140), fatG: R(40, 50) },
    left: { kcal: R(1400, 1520), proteinG: R(80, 90) },
  };
  const kcal = t('food.budget.kcalUnit');

  test('the Food page: eaten beside what is left, the goal once, opening Daily targets on Calories', async () => {
    await render(
      <ThemeProvider>
        <DayTotals budget={{ state: 'ready', value: BUDGET }} targets={{ state: 'none' }} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('kcal-eaten')).toHaveTextContent(t('food.eatenLine.text', { value: '1,240', unit: kcal }));
    // K1 (ADR-286): was the line "2,700 kcal · 150 g" with Edit; the goal is written and is the button, both numbers are its value.
    expect(screen.getByText(t('food.totals.goal', { kcal: '2,700' }))).toBeTruthy();
    expect(screen.getByRole('button', { name: t('thisWeek.targets.editLabel') }).props.accessibilityValue).toEqual({ text: '2,700 kcal · 150 g' });
    // One way to change a target on the card, never a second button.
    expect(screen.getAllByRole('button', { name: t('thisWeek.targets.editLabel') })).toHaveLength(1);
    expect(screen.queryByText(/2,700 kcal$/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('thisWeek.targets.editLabel') }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'targets', open: 'calories' } });
  });

  test('This week: eaten on the food line, and no target button there: the Targets line under the numbers is the way', async () => {
    await render(
      <ThemeProvider>
        <FoodLine budget={{ state: 'ready', value: BUDGET }} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('food-line-eaten')).toHaveTextContent(t('food.eatenLine.text', { value: '1,240', unit: kcal }));
    expect(screen.queryByRole('button', { name: t('thisWeek.targets.editLabel') })).toBeNull();
    expect(screen.queryByText(/2,700/)).toBeNull();
  });

  test('Daily targets opened on Calories: the number to type is open at once, with what the coach does with it', async () => {
    await render(
      <ThemeProvider>
        <DailyTargetsEditor open="calories" />
      </ThemeProvider>,
    );
    await act(async () => {});
    expect(screen.getByLabelText(t('dailyTargets.inputLabel', { what: t('dailyTargets.calories') })).props.value).toBe('2350');
    expect(screen.getByText(t('dailyTargets.caloriesNote'))).toBeTruthy();
  });
});
