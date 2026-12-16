/**
 * "How did you hear about Next Call?" (ADR-280 #1): optional, fixed choices, one tap each, never with sharing off, nothing typed.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { SourceQuestion } from '@/onboarding/SourceQuestion';
import { CHANNELS } from '@/telemetry/telemetry';
import { setTelemetry } from '@/telemetry/track';
import { ThemeProvider } from '@/theme/theme';

const answer = jest.fn(async (_channel: string) => undefined);
let mockKept: string | null = null;
const report = jest.fn();

function serve(due: boolean) {
  setTelemetry({
    track: jest.fn(),
    reportError: jest.fn(),
    step: jest.fn(),
    callQuestion: { due: async () => false, shown: async () => undefined },
    sharing: { current: () => due, subscribe: () => () => undefined, set: async () => undefined },
    source: { due: () => due, current: async () => mockKept as never, answer },
  });
}

const show = () =>
  render(
    <ThemeProvider scheme="light">
      <SourceQuestion report={report} />
    </ThemeProvider>,
  );

afterEach(() => {
  setTelemetry(null);
  answer.mockClear();
  mockKept = null;
});

test('an answer given before (the app was closed and opened again) shows chosen, and is not counted again', async () => {
  mockKept = 'TIKTOK';
  serve(true);
  await show();
  await act(async () => {});
  expect(screen.getByRole('button', { name: 'TikTok' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.queryByText(t('onboarding.source.thanks'))).toBeNull();
  expect(answer).not.toHaveBeenCalled();
});

test('every choice is there, in the contract order, and none is chosen', async () => {
  serve(true);
  await show();
  expect(screen.getByText(t('onboarding.source.question'))).toBeOnTheScreen();
  expect(CHANNELS).toEqual(['TIKTOK', 'INSTAGRAM', 'YOUTUBE', 'REDDIT', 'X', 'APP_STORE_SEARCH', 'FRIEND', 'OTHER']);
  for (const channel of CHANNELS) {
    expect(screen.getByRole('button', { name: t(`onboarding.source.channel.${channel}`) }).props.accessibilityState).toMatchObject({ selected: false });
  }
  expect(screen.queryByText(t('onboarding.source.thanks'))).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
});

test('a tap answers; another tap changes the answer', async () => {
  serve(true);
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'TikTok' }));
  expect(screen.getByText(t('onboarding.source.thanks'))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Reddit' }));
  expect(answer.mock.calls).toEqual([['TIKTOK'], ['REDDIT']]);
  expect(screen.getByRole('button', { name: 'Reddit' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('button', { name: 'TikTok' }).props.accessibilityState).toMatchObject({ selected: false });
});

test('with Share usage off, or nothing counted, it is not asked', async () => {
  serve(false);
  await show();
  expect(screen.queryByText(t('onboarding.source.question'))).toBeNull();
  setTelemetry(null);
  await show();
  expect(screen.queryByText(t('onboarding.source.question'))).toBeNull();
});
