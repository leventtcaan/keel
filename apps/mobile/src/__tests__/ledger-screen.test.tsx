/** The call ledger screen (K-1512, ADR-251): the key numbers up front, the calls by month, one story per row, nothing judged (U2, U7). */
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import LedgerScreen from '@/app/ledger';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

type Decision = components['schemas']['Decision'];
type CallView = components['schemas']['CallView'];

const call = (id: string, madeOn: string, state: Decision['application']['state'] = 'NOT_NEEDED', extra: Partial<Decision> = {}): Decision => ({
  id,
  madeOn,
  action: { type: 'CONTINUE' },
  reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' } }],
  confidence: 'HIGH',
  nextReview: '2026-12-28',
  nextCallOn: '2026-12-21',
  copyKey: 'decision.continue.toward_goal',
  application: { state },
  declinable: false,
  changes: [],
  ...extra,
});
const STEPS: Decision['changes'] = [{ what: 'STEPS', before: { stepsPerDay: 7000 }, after: { stepsPerDay: 10000 } }];
const SETTLED = { until: '2026-12-09', days: 7, settled: true, weightFromKg: 87.6, weightToKg: 87.4 };

let items: CallView[] = [];
let fail = false;
const mockGET = jest.fn(async (_path: string, _init?: unknown) =>
  fail ? { error: { status: 500 }, response: new Response(null, { status: 500 }) } : { data: { items }, response: new Response(null, { status: 200 }) },
);
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void | (() => void)) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useEffect } = require('react') as typeof import('react');
    // The screen's callback changes with its reads (Try again), as a focus effect reruns on it.
    useEffect(effect, [effect]);
  },
}));
// One object, as the provider's: the screen's reads depend on it.
const mockServices = { api: { GET: mockGET }, report: () => {} };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

const show = () =>
  render(
    <ThemeProvider scheme="light">
      <LedgerScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  fail = false;
  items = [
    call('a', '2026-12-09', 'APPLIED', { changes: STEPS, outcome: { until: '2026-12-16', days: 2, settled: false } }),
    call('b', '2026-12-02', 'DECLINED', { outcome: SETTLED }),
    call('c', '2026-11-25', 'NOT_NEEDED', { outcome: SETTLED }),
  ];
});

test('the key numbers up front: calls listed, calls that changed the plan, calls not applied', async () => {
  await show();
  expect(within(await screen.findByTestId('ledger-tile-listed')).getByText('3')).toBeOnTheScreen();
  expect(within(screen.getByTestId('ledger-tile-changed')).getByText('1')).toBeOnTheScreen();
  expect(within(screen.getByTestId('ledger-tile-notApplied')).getByText('1')).toBeOnTheScreen();
});

test('"not applied" is no tile when every call was applied', async () => {
  items = [call('a', '2026-12-09', 'APPLIED', { changes: STEPS })];
  await show();
  await screen.findByTestId('ledger-tile-listed');
  expect(screen.queryByTestId('ledger-tile-notApplied')).toBeNull();
});

test('the calls fall in months, newest first', async () => {
  await show();
  expect(within(await screen.findByTestId('calls-month-2026-12')).getByText('December')).toBeOnTheScreen();
  expect(within(screen.getByTestId('calls-month-2026-11')).getByText('November')).toBeOnTheScreen();
  expect(within(screen.getByTestId('calls-month-2026-12')).getByTestId('call-a')).toBeOnTheScreen();
});

test('a row: its date and name, what it moved, then what was measured; a standing is a quiet word on the date line', async () => {
  await show();
  const moved = await screen.findByTestId('call-a');
  expect(within(moved).getByText(t('progress.calls.change', { label: 'Steps', from: '7,000', to: '10,000 steps' }))).toBeOnTheScreen();
  expect(within(moved).getByTestId('outcome-a')).toBeOnTheScreen();
  const declined = screen.getByTestId('call-b');
  expect(within(declined).getByText(t('progress.calls.notApplied'))).toBeOnTheScreen();
  expect(within(declined).getByTestId('outcome-b')).toBeOnTheScreen();
  // A call that moved nothing: date, name and the measured line, no sentence, no "No change".
  const plain = screen.getByTestId('call-c');
  expect(within(plain).queryByText(t('progress.calls.noChange'))).toBeNull();
  expect(within(plain).queryByText(t('decision.continue.toward_goal.title'))).toBeNull();
  expect(within(plain).getByTestId('outcome-c')).toBeOnTheScreen();
});

test('every fact stays for VoiceOver: title, date, outcome', async () => {
  await show();
  const label = (await screen.findByTestId('call-c')).props.accessibilityLabel as string;
  expect(label).toContain(t('decision.continue.toward_goal.title'));
  expect(label).toContain('Nov 25');
  expect(label).toContain('87.4');
});

test('empty: the sentence in ink, in a card', async () => {
  items = [];
  await show();
  expect(within(await screen.findByTestId('ledger-empty')).getByText(t('progress.calls.ledgerEmpty'))).toBeOnTheScreen();
});

test('failed: the sentence and Try again, which reads again', async () => {
  fail = true;
  await show();
  const failed = await screen.findByTestId('ledger-failed');
  expect(within(failed).getByText(t('progress.calls.ledgerFailed'))).toBeOnTheScreen();
  fail = false;
  await fireEvent.press(within(failed).getByText(t('today.retry')));
  expect(await screen.findByTestId('ledger-summary')).toBeOnTheScreen();
});
