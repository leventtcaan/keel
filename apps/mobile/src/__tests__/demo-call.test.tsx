/**
 * The example calls before sign-in (ADR-281): three example weeks; the one picked shows the engine's call in the real call's
 * words and its rule, "No AI involved", the weeks in the person's units; opening it counts once with no account.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import DemoCallScreen from '@/app/demo-call';
import { t } from '@/copy';
import { DEMO_CALLS } from '@/demo/demoCalls';
import { ThemeProvider } from '@/theme/theme';

let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
jest.mock('@/services/ServicesProvider', () => ({ useUnits: () => mockUnits }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
const mockCountStep = jest.fn();
jest.mock('@/telemetry/track', () => ({ countStep: (...args: unknown[]) => mockCountStep(...args) }));

const show = () =>
  render(
    <ThemeProvider scheme="light">
      <DemoCallScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockUnits = 'METRIC';
  mockCountStep.mockClear();
});

test('three examples, the first shown: its weeks, its call and its rule, on example data with no AI', async () => {
  await show();
  expect(DEMO_CALLS.map((demo) => demo.id)).toEqual(['flatWeek', 'planHalf', 'twoFlat']);
  expect(screen.getByText(t('whatIf.example'))).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: t('demoCall.case.flatWeek') }).props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.getByText(t('decision.no_decision_yet.label'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.no_decision_yet.wait_one_more_week.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.rule.wait_one_more_week'))).toBeOnTheScreen();
  expect(screen.getAllByText(/^Week \d$/)).toHaveLength(5);
  expect(screen.getAllByText('78.5 kg')).toHaveLength(2);
  expect(screen.queryByText(/kcal a day/)).toBeNull();
});

test('another week picked: its own call; a calorie step is one signed number a day', async () => {
  await show();
  await fireEvent.press(screen.getByRole('radio', { name: t('demoCall.case.twoFlat') }));
  expect(screen.getByText(t('decision.adjust_calories.label'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.adjust_calories.not_toward_goal.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('decision.rule.not_toward_goal'))).toBeOnTheScreen();
  expect(screen.getByText('\u2212500 kcal a day')).toBeOnTheScreen();
  expect(screen.getAllByText(/^Week \d$/)).toHaveLength(6);

  await fireEvent.press(screen.getByRole('radio', { name: t('demoCall.case.planHalf') }));
  expect(screen.getByText(t('decision.fix_adherence.adherence_low.title'))).toBeOnTheScreen();
  expect(screen.queryByText(/kcal a day/)).toBeNull();
});

test('in pounds for a person in pounds', async () => {
  mockUnits = 'IMPERIAL';
  await show();
  expect(screen.queryByText('80.0 kg')).toBeNull();
  expect(screen.getAllByText(/lb$/).length).toBeGreaterThan(0);
});

test('opening it is counted, once, with no account', async () => {
  await show();
  expect(mockCountStep.mock.calls).toEqual([['DEMO_CALL_VIEWED']]);
});
