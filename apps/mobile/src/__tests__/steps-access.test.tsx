/**
 * The phone's step counter, asked on Today's walk while no steps are counted (ADR-221 #1-#3): not asked yet, what it reads and
 * Continue (never "Allow"), then iOS's sheet; allowed, the steps are read again; refused, said plainly with iOS Settings a tap away;
 * on, or no counter on this phone: nothing.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { t } from '@/copy';
import type { Access } from '@/permissions/phoneAccess';
import { ThemeProvider } from '@/theme/theme';
import { StepsAccess } from '@/walks/StepsAccess';

let mockMotion: Access = 'ask';
let mockAnswer: Access = 'granted';
const mockServices = {
  phoneAccess: {
    camera: { status: jest.fn(async () => 'unavailable' as Access), request: jest.fn(async () => 'unavailable' as Access) },
    motion: { status: jest.fn(async () => mockMotion), request: jest.fn(async () => (mockMotion = mockAnswer)) },
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
const onAllowed = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockMotion = 'ask';
  mockAnswer = 'granted';
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <StepsAccess onAllowed={onAllowed} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

test('not asked yet: what it reads, and Continue; nothing asked before the tap', async () => {
  await show();
  expect(screen.getByText(t('walks.today.motion.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('walks.today.motion.body'))).toBeOnTheScreen();
  expect(t('walks.today.motion.continue')).toBe('Continue');
  expect(mockServices.phoneAccess.motion.request).not.toHaveBeenCalled();
});

test('Continue shows the sheet; allowed, the card goes and the steps are read again', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('walks.today.motion.continue') })));
  expect(mockServices.phoneAccess.motion.request).toHaveBeenCalledTimes(1);
  expect(onAllowed).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('steps-access')).toBeNull();
});

test('refused in the sheet: said plainly, with iOS Settings a tap away; no reload', async () => {
  mockAnswer = 'denied';
  await show();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('walks.today.motion.continue') })));
  expect(onAllowed).not.toHaveBeenCalled();
  expect(screen.getByText(t('walks.today.motion.off'))).toBeOnTheScreen();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('settings.reminders.openSettings') })));
  expect(settings).toHaveBeenCalledTimes(1);
});

test.each(['granted', 'unavailable'] as const)('%s: nothing on the page', async (state) => {
  mockMotion = state;
  await show();
  expect(screen.queryByTestId('steps-access')).toBeNull();
});
