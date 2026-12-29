/**
 * The rest timer counts DOWN from the low end of the band (K-405, G1 K-49: 2 minutes; Evre 7 C2), every second; it is a bar at the foot
 * of the workout (ADR-288 §3, K-1585), felt in its last seconds and changed by a press and hold.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';
import { haptics } from '@/train/haptics';
import { workoutParams } from '@/train/params';
import { type RestBand, recommendedBand } from '@/train/restBand';
import { RestTimer } from '@/train/RestTimer';

beforeAll(() => jest.useFakeTimers({ now: new Date(2026, 9, 1, 18, 0, 0) }));
afterAll(() => jest.useRealTimers());

const show = (since: number, onAdjust?: (seconds: number) => void, band: RestBand = recommendedBand(), warn: number | null = null) =>
  render(
    <ThemeProvider scheme="dark">
      <RestTimer since={since} band={band} onAdjust={onAdjust} warn={warn} />
    </ThemeProvider>,
  );

// K1: "counts up" became "counts down" (plan/evre-7-inceleme.md §17; ADR-090 Ek 7): the old expectation (1:24 rising to 1:25, "Rest · 2:00-3:00") is the opposite design.
// K1 (K-1207): the "Rest" label under the clock is gone (the clock says it); the clock is spoken as "Rest" with its time as the value.
test('it counts down from the band, second by second', async () => {
  await show(Date.now() - 84_000);
  expect(screen.getByText('0:36')).toBeTruthy();
  expect(screen.queryByText('Rest')).toBeNull();
  expect(screen.getByTestId('rest-clock').props.accessibilityLabel).toBe('Rest');
  expect(screen.getByTestId('rest-clock').props.accessibilityValue).toEqual({ text: `0:36, ${t('workout.rest.suggested', { band: '2-3 min' })}` }); // K1 (K-1585): the band is said with it
  await act(async () => jest.advanceTimersByTime(1000));
  expect(screen.getByText('0:35')).toBeTruthy();
});

// K1 (K-1207): the minus and plus beside the clock stay (a tap), and a press and hold on the clock opens the same two rows.
test('15 seconds either way is a tap beside the clock, told to the background timer', async () => {
  const adjusted: number[] = [];
  await show(Date.now(), (s) => adjusted.push(s));
  expect(screen.getByText('2:00')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Rest 15 seconds longer' }));
  expect(screen.getByText('2:15')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Rest 15 seconds shorter' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Rest 15 seconds shorter' }));
  expect(screen.getByText('1:45')).toBeTruthy();
  expect(adjusted).toEqual([15, 0, -15]);
});

test('a press and hold on the clock opens the same two rows', async () => {
  const adjusted: number[] = [];
  await show(Date.now(), (s) => adjusted.push(s));
  await fireEvent(screen.getByTestId('rest-clock'), 'longPress');
  const sheet = within(screen.getByTestId('rest-adjust'));
  await fireEvent.press(sheet.getByRole('button', { name: 'Rest 15 seconds longer' }));
  expect(adjusted).toEqual([15]);
  expect(screen.getByText('2:15')).toBeTruthy();
});

test('a screen reader swipes the clock up or down by the same 15 seconds', async () => {
  const adjusted: number[] = [];
  await show(Date.now(), (s) => adjusted.push(s));
  await fireEvent(screen.getByTestId('rest-clock'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(screen.getByText('2:15')).toBeTruthy();
  await fireEvent(screen.getByTestId('rest-clock'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(adjusted).toEqual([15, 0]);
});

// K1 (K-1214): 200 s is past the band's upper end now (3:00), which has its own line; the same check at 150 s, between the band's ends.
test('past its end it stops at 0:00 and says so calmly, in the accent, never a negative time', async () => {
  await show(Date.now() - 150_000);
  expect(screen.getByText('0:00')).toBeTruthy();
  expect(screen.getByText('0:00')).toHaveStyle({ color: palettes.dark.accent });
  expect(screen.getByText('Go when you are ready')).toBeTruthy();
});

test('the line over it empties as it counts, and Skip ends it', async () => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <RestTimer since={Date.now() - 30_000} band={recommendedBand()} skip={{ label: t('workout.rest.readyLabel', { number: 2 }), onPress }} />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('rest-left', { includeHiddenElements: true })).toHaveStyle({ width: '75%', backgroundColor: palettes.light.progress });
  await fireEvent.press(screen.getByRole('button', { name: t('workout.rest.readyLabel', { number: 2 }) }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

describe('felt in its last seconds (K-1207)', () => {
  test('a light tick on each of the last seconds, a stronger one at zero, each once', async () => {
    const tick = jest.spyOn(haptics, 'restTick').mockImplementation(() => undefined);
    const end = jest.spyOn(haptics, 'restEnd').mockImplementation(() => undefined);
    try {
      const last = workoutParams.restTickLastSeconds;
      await show(Date.now() - (workoutParams.restSecondsMin - last - 1) * 1000);
      expect(tick).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(tick).toHaveBeenCalledTimes(1); // `last` seconds left
      // A second at a time, as the clock arrives: each of the last seconds is felt on its own.
      for (let second = 2; second <= last; second++) {
        await act(async () => jest.advanceTimersByTime(1000));
        expect(tick).toHaveBeenCalledTimes(second);
      }
      expect(end).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(end).toHaveBeenCalledTimes(1);
      await act(async () => jest.advanceTimersByTime(10_000));
      expect(end).toHaveBeenCalledTimes(1);
      expect(tick).toHaveBeenCalledTimes(last);
    } finally {
      tick.mockRestore();
      end.mockRestore();
    }
  });

  test('a rest that is long over when it is shown (the app was away) is not felt at all', async () => {
    const tick = jest.spyOn(haptics, 'restTick').mockImplementation(() => undefined);
    const end = jest.spyOn(haptics, 'restEnd').mockImplementation(() => undefined);
    try {
      await show(Date.now() - 400_000);
      await act(async () => jest.advanceTimersByTime(3000));
      expect(tick).not.toHaveBeenCalled();
      expect(end).not.toHaveBeenCalled();
    } finally {
      tick.mockRestore();
      end.mockRestore();
    }
  });
});

// K-1214: the band is said quietly under the clock while it counts; past its upper end the clock says so, with no word of blame.
test('the band 2-3 min is on the clock\'s sheet; at the low end the line is "go when you are ready"; past the high end it names it', async () => {
  await show(Date.now() - 30_000);
  await fireEvent.press(screen.getByTestId('rest-clock')); // K1 (K-1585): the band is on the clock's sheet, not under the clock
  // K1 (K-1238, ADR-094 Ek 2): "Suggested 2-3 min".
  expect(screen.getByTestId('rest-band')).toHaveTextContent(t('workout.rest.suggested', { band: '2-3 min' }));
  await act(async () => jest.advanceTimersByTime(95_000)); // 2:05 in
  expect(screen.getByText('Go when you are ready')).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(60_000)); // 3:05 in
  expect(screen.getByText('Past 3:00. Go when you are ready')).toBeTruthy();
  expect(screen.getByText('0:00')).toBeTruthy();
});

test("the user's own value counts down from it and shows no band, so there is no past", async () => {
  await show(Date.now() - 30_000, undefined, { low: 90, high: null });
  expect(screen.getByText('1:00')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('rest-clock'));
  expect(screen.queryByTestId('rest-band')).toBeNull();
  await act(async () => jest.advanceTimersByTime(400_000));
  expect(screen.getByText('Go when you are ready')).toBeTruthy();
  expect(screen.queryByText(/^Past/)).toBeNull();
});

// K1 (K-1523): was "the 15 s change moves the band with the clock" (Suggested 2:15-3:15 after +15). "Suggested" is the engine's
// band, so it stays whatever the person adds; the change moves only the rest's own length.
test('the 15 s change moves the clock, not the engine band it says is suggested', async () => {
  await show(Date.now(), undefined);
  await fireEvent.press(screen.getByTestId('rest-clock')); // K1 (K-1585)
  expect(screen.getByTestId('rest-band')).toHaveTextContent(t('workout.rest.suggested', { band: '2-3 min' }));
  await fireEvent.press(within(screen.getByTestId('rest-adjust')).getByRole('button', { name: 'Rest 15 seconds longer' }));
  expect(screen.getByText('2:15')).toBeTruthy();
  expect(screen.getByTestId('rest-band')).toHaveTextContent(t('workout.rest.suggested', { band: '2-3 min' }));
});

// K-1371: with the rest's sound on, the second of the first tone is felt too, once; with it off (no `warn`), it is not.
describe('the warning second (K-1371)', () => {
  const warn = workoutParams.restWarnSeconds;
  const before = () => Date.now() - (workoutParams.restSecondsMin - warn - 1) * 1000;

  test('felt once with the sound on', async () => {
    const felt = jest.spyOn(haptics, 'restWarn').mockImplementation(() => undefined);
    try {
      await show(before(), undefined, recommendedBand(), warn);
      expect(felt).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(felt).toHaveBeenCalledTimes(1);
      await act(async () => jest.advanceTimersByTime(3000));
      expect(felt).toHaveBeenCalledTimes(1);
    } finally {
      felt.mockRestore();
    }
  });

  test('never with it off', async () => {
    const felt = jest.spyOn(haptics, 'restWarn').mockImplementation(() => undefined);
    try {
      await show(before());
      await act(async () => jest.advanceTimersByTime(3000));
      expect(felt).not.toHaveBeenCalled();
    } finally {
      felt.mockRestore();
    }
  });
});


// K-1556: a secondary button's fill is the card's own colour, so on the offer's card it had no shape.
test.each([
  ['the offer', { on: false, offer: true }, ['workout.rest.offerYes', 'workout.rest.offerNo']],
  ['the way to allow the sound', { on: true, offer: false, blocked: true }, ['settings.rest.soundOpenSettings']],
] as const)('%s: its buttons stand out from the card they are on', async (_name, sound, labels) => {
  await render(
    <ThemeProvider scheme="light">
      <RestTimer since={Date.now()} band={recommendedBand()} sound={{ ...sound, onToggle: () => undefined, onDecline: () => undefined }} />
    </ThemeProvider>,
  );
  await fireEvent.press(screen.getByTestId('rest-clock')); // K1 (K-1585): the way to allow the sound is with its switch, on the sheet
  for (const label of labels) expect(screen.getByRole('button', { name: t(label) })).toHaveStyle({ backgroundColor: palettes.light.raise });
});
