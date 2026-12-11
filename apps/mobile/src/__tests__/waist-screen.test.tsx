/**
 * The waist entry (K-1272, ADR-098 #4): where a call that waits for a body shape read sends the user. One optional length,
 * in the user's unit, kept in cm at the server's precision, saved on the phone first (K-304). The number it feeds is the
 * engine's own and never shown (U4): nothing here says a body fat figure.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import WaistScreen from '@/app/waist';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { formatWaist } from '@/units/units';

import { WithSaved, banner } from './support/saved';

let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack() } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
const mockQueue = { record: jest.fn(async (_record: unknown) => true) };
let mockReadings: { id: string; clientId: string; measuredOn: string; cm: number }[] | 'fails' = [];
const mockGet = jest.fn(async (_path: string, _options?: unknown) => {
  if (mockReadings === 'fails') throw new Error('offline');
  return { data: mockReadings, response: { status: 200 } };
});
const mockServices = { queue: mockQueue, report: jest.fn(), api: { GET: (path: string, options?: unknown) => mockGet(path, options) } };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeEach(() => {
  jest.clearAllMocks();
  mockUnits = 'METRIC';
  mockReadings = [];
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <WaistScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
const field = (label = t('waist.centimetres')) => screen.getByLabelText(label);
const type = async (text: string, label?: string) => {
  await fireEvent.changeText(field(label), text);
  await act(async () => {});
};
const save = async () => {
  await fireEvent.press(screen.getByRole('button', { name: t('waist.save') }));
  await act(async () => {});
};

test('it says why it is asked, and no body fat figure appears (U4)', async () => {
  await show();
  expect(screen.getByText(t('waist.why'))).toBeOnTheScreen();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/%|body fat|fat percent/i);
});

test('a waist in cm is queued once, as the measurement of today, and the screen closes with the one banner', async () => {
  await show();
  await type('74.2');
  await save();
  expect(mockQueue.record).toHaveBeenCalledTimes(1);
  expect(mockQueue.record).toHaveBeenCalledWith({
    kind: 'waist',
    body: { clientId: expect.stringMatching(/^[0-9a-f-]{36}$/), measuredOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), cm: 74.2 },
  });
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(banner()).toBeOnTheScreen();
});

test('imperial: inches typed, centimetres kept', async () => {
  mockUnits = 'IMPERIAL';
  await show();
  await type('30', t('waist.inches'));
  await save();
  expect(mockQueue.record).toHaveBeenCalledWith({ kind: 'waist', body: expect.objectContaining({ cm: 76.2 }) });
});

test.each(['', 'abc', '0', '-5', '999'])('"%s" is not a waist: nothing is queued and the screen stays', async (text) => {
  await show();
  await type(text);
  await save();
  expect(mockQueue.record).not.toHaveBeenCalled();
  expect(mockBack).not.toHaveBeenCalled();
  expect(screen.getByText(t('waist.invalid'))).toBeOnTheScreen();
});

test('a save that fails says so and keeps what was typed', async () => {
  mockQueue.record.mockRejectedValueOnce(new Error('disk'));
  await show();
  await type('74');
  await save();
  expect(screen.getByText(t('waist.saveFailed'))).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
  expect(field().props.value).toBe('74');
});

describe('the last reading (O74)', () => {
  const reading = (measuredOn: string, cm: number) => ({ id: 'i', clientId: 'c', measuredOn, cm });

  test('the newest saved waist is shown with its day, in a panel, and saying so under the field that a new one corrects it', async () => {
    mockReadings = [reading('2026-10-02', 86), reading('2026-11-30', 84)];
    await show();
    expect(screen.getByText(t('waist.last', { value: formatWaist(84, 'METRIC'), day: 'Nov 30' }))).toBeOnTheScreen();
    expect(screen.getByText(t('waist.correct'))).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith('/v1/waist-measurements', { params: { query: { from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) } } });
  });

  test('imperial users read it in inches', async () => {
    mockUnits = 'IMPERIAL';
    mockReadings = [reading('2026-11-30', 76.2)];
    await show();
    expect(screen.getByText(t('waist.last', { value: formatWaist(76.2, 'IMPERIAL'), day: 'Nov 30' }))).toBeOnTheScreen();
  });

  test('none saved, or the read failing: no panel and no correction line', async () => {
    await show();
    expect(screen.queryByText(/^Last:/)).toBeNull();
    expect(screen.queryByText(t('waist.correct'))).toBeNull();
    mockReadings = 'fails';
    await show();
    expect(screen.queryByText(t('waist.correct'))).toBeNull();
  });
});
