/**
 * Settings › Health and data › Phone access (ADR-221 #4): each permission's state as iOS says it now, and the one tap that fixes it —
 * not asked yet: iOS's sheet; on or off: iOS Settings. Apple Health opens its own page; the photo library needs none. Read again when
 * the app comes back to the front (the way back from iOS Settings).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { t } from '@/copy';
import type { Access } from '@/permissions/phoneAccess';
import { PhoneAccessPage } from '@/settings/PhoneAccessPage';
import { ThemeProvider } from '@/theme/theme';

let mockNotifications = { granted: false, canAskAgain: true };
let mockCamera: Access = 'ask';
let mockMotion: Access = 'denied';
const mockServices = {
  reminders: {
    permission: jest.fn(async () => mockNotifications),
    askPermission: jest.fn(async () => (mockNotifications = { granted: true, canAskAgain: false })),
    turnOn: jest.fn(),
  },
  phoneAccess: {
    camera: { status: jest.fn(async () => mockCamera), request: jest.fn(async () => (mockCamera = 'granted')) },
    motion: { status: jest.fn(async () => mockMotion), request: jest.fn(async () => mockMotion) },
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
let mockForeground: (state: string) => void = () => {};
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      mockForeground = listener;
      return { remove: () => {} };
    },
    currentState: 'active',
  },
}));
const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);

beforeEach(() => {
  jest.clearAllMocks();
  mockNotifications = { granted: false, canAskAgain: true };
  mockCamera = 'ask';
  mockMotion = 'denied';
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <PhoneAccessPage />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const row = (kind: string, state: Access) => screen.getByRole('button', { name: `${t(`settings.access.${kind}`)}, ${t(`settings.access.state.${state}`)}` });

test('each permission with its state in a word; why it is asked, under them', async () => {
  await show();
  expect(row('notifications', 'ask')).toBeOnTheScreen();
  expect(row('camera', 'ask')).toBeOnTheScreen();
  expect(row('motion', 'denied')).toBeOnTheScreen();
  expect(screen.getByText(t('settings.access.note'))).toBeOnTheScreen();
});

test("not asked yet: the tap shows iOS's sheet, and the row says the answer", async () => {
  await show();
  await act(async () => fireEvent.press(row('camera', 'ask')));
  expect(mockServices.phoneAccess.camera.request).toHaveBeenCalledTimes(1);
  expect(settings).not.toHaveBeenCalled();
  expect(row('camera', 'granted')).toBeOnTheScreen();
});

test('notifications not asked yet: the tap asks iOS alone; the reminders the person chose are not turned on by it', async () => {
  await show();
  await act(async () => fireEvent.press(row('notifications', 'ask')));
  expect(mockServices.reminders.askPermission).toHaveBeenCalledTimes(1);
  expect(mockServices.reminders.turnOn).not.toHaveBeenCalled();
  expect(row('notifications', 'granted')).toBeOnTheScreen();
});

test('off: the tap opens iOS Settings, never a sheet that cannot come', async () => {
  await show();
  await act(async () => fireEvent.press(row('motion', 'denied')));
  expect(settings).toHaveBeenCalledTimes(1);
  expect(mockServices.phoneAccess.motion.request).not.toHaveBeenCalled();
});

test('back from iOS Settings: read again', async () => {
  await show();
  mockMotion = 'granted';
  await act(async () => mockForeground('active'));
  expect(row('motion', 'granted')).toBeOnTheScreen();
});

test('not on this iPhone: said, and the row does nothing', async () => {
  mockMotion = 'unavailable';
  await show();
  expect(screen.getByText(t('settings.access.state.unavailable'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: `${t('settings.access.motion')}, ${t('settings.access.state.unavailable')}` })).toBeNull();
});

test('Apple Health opens its own page; the photo library says no permission is needed', async () => {
  await show();
  expect(screen.getByText(t('settings.access.healthNote'))).toBeOnTheScreen();
  await act(async () => fireEvent.press(screen.getByTestId('access-health')));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'apple' } });
  expect(screen.getByText(t('settings.access.photosValue'))).toBeOnTheScreen();
  expect(screen.getByText(t('settings.access.photosNote'))).toBeOnTheScreen();
});
