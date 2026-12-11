/**
 * Send feedback (ADR-230 #5): one box, an open list of what goes with it, a Send that is off while the box is empty. A failure
 * keeps the words and says so; nothing is queued behind the person's back. Sent, the one calm banner and back.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import FeedbackScreen from '@/app/feedback';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved, banner } from './support/saved';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack() } }));
jest.mock('@/telemetry/deviceBuild', () => ({ deviceModel: () => 'iPhone 16 Pro' }));
let mockBuildNumber: string | undefined = '34';
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.2' }, platform: { get ios() { return { buildNumber: mockBuildNumber }; } } } }));
const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ track: (name: string, fields?: unknown) => mockTrack(name, fields) }));
let mockPost: () => Promise<unknown>;
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => mockPost());
const mockReport = jest.fn();
const mockServices = { api: { POST: mockPOST }, telemetry: { build: () => ({ appVersion: '1.0.2', osVersion: '26.1' }) }, report: mockReport };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

beforeEach(() => {
  jest.clearAllMocks();
  mockPost = async () => ({ response: new Response(null, { status: 204 }) });
  mockBuildNumber = '34';
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <FeedbackScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
// The first draw of a screen is slow while its modules load: once, before the tests.
beforeAll(async () => {
  await show();
  await screen.unmount();
}, 30_000);

const box = () => screen.getByLabelText(t('feedback.label'));
const type = async (text: string) => {
  await fireEvent.changeText(box(), text);
  await act(async () => {});
};
const send = () => screen.getByRole('button', { name: t('feedback.send') });
const press = async () => {
  await fireEvent.press(send());
  await act(async () => {});
};

test('Send is off while the box is empty or only spaces', async () => {
  await show();
  expect(send()).toBeDisabled();
  await type('   ');
  expect(send()).toBeDisabled();
  await type('Hello');
  expect(send()).not.toBeDisabled();
});

test('everything that goes with the words is listed before they are sent, and the person may leave out what is private', async () => {
  await show();
  const list = screen.getByTestId('feedback-sent-with');
  // O86: the build number too, "1.0.2 (34)"; what is sent stays the version alone (the contract's AppBuild).
  expect(within(list).getByText(t('feedback.app', { version: '1.0.2 (34)' }))).toBeOnTheScreen();
  expect(within(list).getByText(t('feedback.os', { version: '26.1' }))).toBeOnTheScreen();
  expect(within(list).getByText(t('feedback.device', { model: 'iPhone 16 Pro' }))).toBeOnTheScreen();
  expect(screen.getByText(t('feedback.private'))).toBeOnTheScreen();
  expect(screen.getByText("Leave out anything you'd rather keep private.")).toBeOnTheScreen();
});

test('it sends the words with the app, the iOS and the device, then one calm banner and back', async () => {
  await show();
  await type('  The weigh-in sheet is great  ');
  await press();
  expect(mockPOST).toHaveBeenCalledTimes(1);
  expect(mockPOST).toHaveBeenCalledWith('/v1/feedback', { body: { appVersion: '1.0.2', osVersion: '26.1', text: 'The weigh-in sheet is great', deviceModel: 'iPhone 16 Pro' } });
  expect(mockTrack).toHaveBeenCalledWith('FEEDBACK_SENT', undefined);
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(banner()).toHaveTextContent('Thanks. We read every message.');
});

test('no connection: the words stay, it says so, and a second try can go', async () => {
  mockPost = async () => {
    throw new TypeError('Network request failed');
  };
  await show();
  await type('Please add a rest timer sound');
  await press();
  expect(screen.getByText(t('feedback.offline'))).toBeOnTheScreen();
  expect(box()).toHaveDisplayValue('Please add a rest timer sound');
  expect(mockBack).not.toHaveBeenCalled();
  expect(mockTrack).not.toHaveBeenCalled();
  mockPost = async () => ({ response: new Response(null, { status: 204 }) });
  await press();
  expect(mockPOST).toHaveBeenCalledTimes(2);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('a refusal from the server keeps the words too, in other words than the connection\'s', async () => {
  mockPost = async () => ({ response: new Response(null, { status: 500 }) });
  await show();
  await type('Something');
  await press();
  expect(screen.getByText(t('feedback.failed'))).toBeOnTheScreen();
  expect(box()).toHaveDisplayValue('Something');
  expect(mockReport).toHaveBeenCalledWith({ name: 'FeedbackRefused' });
});

test('the box takes 2000 characters and counts only near the limit', async () => {
  await show();
  expect(box().props.maxLength).toBe(2000);
  await type('a'.repeat(100));
  expect(screen.queryByText(t('feedback.limit', { count: 100, max: 2000 }))).toBeNull();
  await type('a'.repeat(1900));
  expect(screen.getByText(t('feedback.limit', { count: 1900, max: 2000 }))).toBeOnTheScreen();
});

test('O86: a build that cannot be told (Expo Go) shows the version alone', async () => {
  mockBuildNumber = undefined;
  await show();
  expect(within(screen.getByTestId('feedback-sent-with')).getByText(t('feedback.app', { version: '1.0.2' }))).toBeOnTheScreen();
});
