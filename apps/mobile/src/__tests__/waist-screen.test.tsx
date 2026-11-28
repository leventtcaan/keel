/**
 * The waist entry (K-1272, ADR-098 #4): where a call that waits for a body shape read sends the user. One optional length,
 * in the user's unit, kept in cm at the server's precision, saved on the phone first (K-304). The number it feeds is the
 * engine's own and never shown (U4): nothing here says a body fat figure.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import WaistScreen from '@/app/waist';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved, banner } from './support/saved';

let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack() } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
const mockQueue = { record: jest.fn(async (_record: unknown) => true) };
const mockServices = { queue: mockQueue, report: jest.fn() };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeEach(() => {
  jest.clearAllMocks();
  mockUnits = 'METRIC';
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
