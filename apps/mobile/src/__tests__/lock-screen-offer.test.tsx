/**
 * The lock screen, offered once after a session while the reminders arrive quietly (ADR-120 #7, K-1323).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { LockScreenOffer } from '@/train/LockScreenOffer';

let mockOffer = true;
const mockServices = {
  reminders: {
    lockScreenOffer: jest.fn(async () => mockOffer),
    showOnLockScreen: jest.fn(async () => ({ granted: true, canAskAgain: false })),
    notOnLockScreen: jest.fn(async () => undefined),
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

beforeEach(() => {
  jest.clearAllMocks();
  mockOffer = true;
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <LockScreenOffer />
    </ThemeProvider>,
  );
  await act(async () => {});
}

test('offered: the line and the two answers; taken, iOS is asked and the offer goes', async () => {
  await show();
  expect(screen.getByText(t('workoutEnd.lockScreen.body'))).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.lockScreen.yes') })));
  expect(mockServices.reminders.showOnLockScreen).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('lock-screen-offer')).toBeNull();
});

test('let go: they stay quiet, and the offer goes', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.lockScreen.no') })));
  expect(mockServices.reminders.notOnLockScreen).toHaveBeenCalledTimes(1);
  expect(mockServices.reminders.showOnLockScreen).not.toHaveBeenCalled();
  expect(screen.queryByTestId('lock-screen-offer')).toBeNull();
});

test('not offered (full delivery, off, or offered before): nothing shown', async () => {
  mockOffer = false;
  await show();
  expect(screen.queryByTestId('lock-screen-offer')).toBeNull();
});

test('no blame, no pressure (U7)', () => {
  for (const key of ['workoutEnd.lockScreen.body', 'workoutEnd.lockScreen.yes', 'workoutEnd.lockScreen.no']) expect(t(key)).not.toMatch(/miss|should|don't forget|streak/i);
});
