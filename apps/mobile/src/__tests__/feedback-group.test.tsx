/**
 * Settings › About (ADR-230 #5, #7): "Send feedback" opens its page; one switch, on by default, "Share usage and error reports":
 * off, nothing is counted and what waited is emptied; the hint says what is counted and what never is.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { createApiClient } from '@/api/client';
import { t } from '@/copy';
import { FeedbackGroup } from '@/settings/FeedbackGroup';
import { createTelemetry } from '@/telemetry/telemetry';
import { setTelemetry } from '@/telemetry/track';
import { ThemeProvider } from '@/theme/theme';

import { nodeSqlite } from './support/nodeSqlite';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (to: unknown) => mockPush(to) } }));

async function show() {
  const items = new Map<string, string>();
  const kv = {
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
  const api = createApiClient({ baseUrl: 'https://api.example.test', accessToken: async () => 't', fetch: async () => new Response(null, { status: 204 }) });
  const telemetry = await createTelemetry({ db: nodeSqlite(), kv, api, signedIn: async () => false, report: jest.fn() });
  setTelemetry(telemetry);
  await render(
    <ThemeProvider scheme="light">
      <FeedbackGroup />
    </ThemeProvider>,
  );
  await act(async () => {});
  return { telemetry, items };
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => setTelemetry(null));

test('the feedback row opens the feedback page', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('settings.feedback.row') }));
  expect(mockPush).toHaveBeenCalledWith('/feedback');
});

test('the switch is on by default and says what is counted, and what never is', async () => {
  await show();
  expect(screen.getByLabelText(t('settings.telemetry.label'))).toHaveProp('value', true);
  expect(screen.getByText('Counts of what you use and errors, on our own server. Never what you log.')).toBeOnTheScreen();
});

test('off: nothing is counted any more, what waited is gone, and the choice is kept; on again, it counts again', async () => {
  const { telemetry, items } = await show();
  telemetry.track('APP_OPENED');
  await act(async () => {});
  expect(await telemetry.queued()).toBe(1);
  await fireEvent(screen.getByLabelText(t('settings.telemetry.label')), 'valueChange', false);
  await act(async () => {});
  expect(screen.getByLabelText(t('settings.telemetry.label'))).toHaveProp('value', false);
  expect(await telemetry.queued()).toBe(0);
  expect(items.get('telemetry.share')).toBe('off');
  telemetry.track('APP_OPENED');
  await act(async () => {});
  expect(await telemetry.queued()).toBe(0);
  await fireEvent(screen.getByLabelText(t('settings.telemetry.label')), 'valueChange', true);
  await act(async () => {});
  telemetry.track('APP_OPENED');
  await act(async () => {});
  expect(await telemetry.queued()).toBe(1);
});
