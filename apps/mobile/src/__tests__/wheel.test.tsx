/**
 * The scroll wheel #ob-about uses for height, weight and year (prototype `.wheel`): a column that snaps to a row, the row
 * in the middle the value. VoiceOver reaches it as one adjustable control: swipe up and down to step.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Dimensions, FlatList, ScrollView, VirtualizedList, View } from 'react-native';

import { t } from '@/copy';
import { Wheel, wheelRow } from '@/onboarding/Wheel';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** A row's height at the text size the test renders at (react-native's jest window). */
const ROW = wheelRow(Dimensions.get('window').fontScale);
const YEARS = [1990, 1991, 1992, 1993, 1994, 1995];
const changes: number[] = [];

function Harness({ start = 1992, unset = false, quiet = false }: { start?: number; unset?: boolean; quiet?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <Wheel
      label="Born"
      unit="year"
      values={YEARS}
      value={value}
      unset={unset}
      quiet={quiet}
      format={String}
      onChange={(next) => {
        changes.push(next);
        setValue(next);
      }}
    />
  );
}

async function show(props: { start?: number; unset?: boolean; quiet?: boolean } = {}) {
  await render(
    <ThemeProvider scheme="light">
      <Harness {...props} />
    </ThemeProvider>,
  );
}

const wheel = () => screen.getByRole('adjustable', { name: 'Born' });
const act = async (actionName: 'increment' | 'decrement') =>
  fireEvent(wheel(), 'accessibilityAction', { nativeEvent: { actionName } });

beforeEach(() => {
  changes.length = 0;
});

test('one adjustable control: its name, and its value with the unit', async () => {
  await show();
  expect(wheel().props.accessibilityValue).toEqual({ text: '1992 year' });
  expect(wheel().props.accessibilityActions).toEqual([{ name: 'increment' }, { name: 'decrement' }]);
});

test('swiping up and down steps one row each way, never past the last row', async () => {
  await show({ start: 1994 });
  await act('increment');
  expect(changes).toEqual([1995]);
  await act('increment');
  expect(changes).toEqual([1995]); // the last row: nothing further
  await act('decrement');
  expect(wheel().props.accessibilityValue).toEqual({ text: '1994 year' });
});

test('nor before the first row', async () => {
  await show({ start: 1990 });
  await act('decrement');
  expect(changes).toEqual([]);
});

test('a scroll that comes to rest picks the row in the middle, the nearest one if it stops between two', async () => {
  await show();
  const column = screen.getByTestId('wheel-Born');
  await fireEvent(column, 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: ROW * 4 } } });
  expect(changes).toEqual([1994]);
  await fireEvent(column, 'scrollEndDrag', { nativeEvent: { contentOffset: { y: ROW * 0.4 } } });
  expect(changes).toEqual([1994, 1990]);
  await fireEvent(column, 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: ROW * 40 } } });
  expect(changes).toEqual([1994, 1990, 1995]); // past the end: the last row
});

test('coming to rest on the row it shows changes nothing', async () => {
  await show();
  await fireEvent(screen.getByTestId('wheel-Born'), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: ROW * 2 } } });
  expect(changes).toEqual([]);
});

test('not set yet, the middle row is a suggestion: one step sets it', async () => {
  await show({ unset: true });
  await act('increment');
  expect(changes).toEqual([1993]);
});

test('not set yet, coming to rest on the suggested row sets it: the person looked and kept it', async () => {
  await show({ unset: true });
  await fireEvent(screen.getByTestId('wheel-Born'), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: ROW * 2 } } });
  expect(changes).toEqual([1992]);
});

describe('a fling coasts to its own row (review #463)', () => {
  const column = () => screen.getByTestId('wheel-Born');
  const offset = (rows: number) => ({ contentOffset: { y: ROW * rows } });

  test('lifted with speed, nothing is picked at the lift: the row it comes to rest on is', async () => {
    await show();
    await fireEvent(column(), 'scrollEndDrag', { nativeEvent: { ...offset(3), velocity: { x: 0, y: 1.8 } } });
    expect(changes).toEqual([]);
    await fireEvent(column(), 'momentumScrollEnd', { nativeEvent: offset(5) });
    expect(changes).toEqual([1995]);
  });

  test('lifted still, with nothing to coast, the row under the finger is picked', async () => {
    await show();
    await fireEvent(column(), 'scrollEndDrag', { nativeEvent: { ...offset(3), velocity: { x: 0, y: 0 } } });
    expect(changes).toEqual([1993]);
  });

  // iOS jumps to a new contentOffset at once: given at the lift, it cut the settling short and left the column a few points off (K-1591).
  test('lifted still between two rows, the row is picked, and the column is left alone until it has settled', async () => {
    await show();
    await fireEvent(column(), 'scrollEndDrag', { nativeEvent: { ...offset(3.3), velocity: { x: 0, y: 0 } } });
    expect(changes).toEqual([1993]);
    expect(column().props.contentOffset).toEqual({ x: 0, y: ROW * 2 });
    await fireEvent(column(), 'momentumScrollEnd', { nativeEvent: offset(3) });
    expect(changes).toEqual([1993]);
    expect(column().props.contentOffset).toEqual({ x: 0, y: ROW * 3 });
  });

  test('a step or a row tapped while it settles moves the column there', async () => {
    await show();
    await fireEvent(column(), 'scrollEndDrag', { nativeEvent: { ...offset(3.3), velocity: { x: 0, y: 0 } } });
    await act('increment');
    expect(changes).toEqual([1993, 1994]);
    expect(column().props.contentOffset).toEqual({ x: 0, y: ROW * 4 });
  });

  test('lifted still on a row there is nothing to settle, so no end is waited for', async () => {
    await show();
    await fireEvent(column(), 'scrollEndDrag', { nativeEvent: { ...offset(3), velocity: { x: 0, y: 0 } } });
    expect(column().props.contentOffset).toEqual({ x: 0, y: ROW * 3 });
  });

  test('a row picked by the column itself is not scrolled to again; a step from VoiceOver moves the column', async () => {
    const scrolls = jest.spyOn(ScrollView.prototype, 'scrollTo');
    try {
      await show();
      scrolls.mockClear();
      await fireEvent(column(), 'momentumScrollEnd', { nativeEvent: offset(4) });
      expect(changes).toEqual([1994]);
      expect(scrolls).not.toHaveBeenCalled();
      await act('decrement');
      expect(scrolls).toHaveBeenCalledWith({ y: ROW * 3, animated: false });
    } finally {
      scrolls.mockRestore();
    }
  });
});

describe('not set yet, VoiceOver says so (review #463)', () => {
  test('the value says it is not set, and the hint how to set it', async () => {
    await show({ unset: true });
    expect(wheel().props.accessibilityValue).toEqual({ text: t('onboarding.wheel.unset', { value: '1992 year' }) });
    expect(wheel().props.accessibilityHint).toBe(t('onboarding.wheel.unsetHint'));
  });

  test('once set, neither', async () => {
    await show();
    expect(wheel().props.accessibilityValue).toEqual({ text: '1992 year' });
    expect(wheel().props.accessibilityHint).toBeUndefined();
  });
});

test('the column is not a list: on the About you step it sits in a ScrollView, where a list warns it can break windowing (K-1057 #14)', async () => {
  const lists = jest.spyOn(VirtualizedList.prototype, 'render');
  const flatLists = jest.spyOn(FlatList.prototype, 'render');
  try {
    await show();
    expect(lists).not.toHaveBeenCalled();
    expect(flatLists).not.toHaveBeenCalled();
  } finally {
    lists.mockRestore();
    flatLists.mockRestore();
  }
});

test('every value is a row of the column, in order, the one it starts on at its place', async () => {
  await show({ start: 1993 });
  const column = screen.getByTestId('wheel-Born');
  expect(column.props.contentOffset).toEqual({ x: 0, y: ROW * 3 });
  expect(YEARS.map((year) => screen.getByText(String(year)))).toHaveLength(YEARS.length);
});

test('quiet: the label is not drawn (a row above names it), but VoiceOver still hears it (K-1058)', async () => {
  await show({ quiet: true });
  expect(screen.queryByText('Born')).toBeNull();
  expect(wheel()).toBeOnTheScreen();
  await show();
  expect(screen.getAllByText('Born')).toHaveLength(1);
});

describe('a row grows with the text (ADR-150 #2, K-1350)', () => {
  test('at the standard size a row is one touch target', () => {
    expect(wheelRow(1)).toBe(tokens.size.touch);
  });
  test("at iOS's larger sizes it holds the middle value's grown line, up to the text's own ceiling", () => {
    const largest = wheelRow(tokens.textScale.maxMultiplier);
    expect(largest).toBeGreaterThanOrEqual(tokens.type.heading * tokens.textScale.maxMultiplier * tokens.textScale.lineRatio);
    expect(wheelRow(3.1)).toBe(largest);
  });
  test('a row tapped is picked, the suggestion too while it is not set', async () => {
    changes.length = 0;
    await show({ unset: true });
    const tap = async (y: number) => {
      await fireEvent(screen.getByTestId('wheel-Born'), 'touchStart', { nativeEvent: { pageY: y } });
      await fireEvent(screen.getByTestId('wheel-Born'), 'touchEnd', { nativeEvent: { pageY: y } });
    };
    await tap(ROW * 2.5); // the middle row: the suggestion, confirmed
    expect(changes).toEqual([1992]);
    await tap(ROW * 4.5); // two rows under it
    expect(changes).toEqual([1992, 1994]);
  });

  test('a drag is not a tap: lifted after a drag, the row is the scroll\'s, not the finger\'s', async () => {
    changes.length = 0;
    await show({ unset: true });
    const column = screen.getByTestId('wheel-Born');
    await fireEvent(column, 'touchStart', { nativeEvent: { pageY: ROW * 4.5 } });
    await fireEvent(column, 'scrollBeginDrag', { nativeEvent: {} });
    await fireEvent(column, 'touchEnd', { nativeEvent: { pageY: ROW * 4.5 } });
    expect(changes).toEqual([]);
    // The page scrolled under a finger that started on the wheel: no drag of the column, but the finger moved.
    await fireEvent(column, 'touchStart', { nativeEvent: { pageY: ROW * 4.5 } });
    await fireEvent(column, 'touchEnd', { nativeEvent: { pageY: ROW * 1.5 } });
    expect(changes).toEqual([]);
  });
});

/**
 * react-native asks who takes the finger for every scroll event, from the view that scrolled up to the page, and the page says yes to any
 * finger on it (ScrollView, `_handleScrollShouldSetResponder`; Jest's ScrollView has no such handler, so a View says it here). Asked by a
 * wheel still settling, the page took the finger just put on the next wheel, and moved in its place (K-1591).
 */
test('a wheel still settling does not hand the page a finger that is on another wheel', async () => {
  const page = jest.fn(() => true);
  await render(
    <ThemeProvider scheme="light">
      <View {...{ onScrollShouldSetResponder: page }}>
        <Harness />
      </View>
    </ThemeProvider>,
  );
  // The question as React asks it: view by view, until one says yes or stops it.
  let stopped = false;
  const event = { stopPropagation: () => (stopped = true) };
  let view: ReturnType<typeof screen.getByTestId> | null = screen.getByTestId('wheel-Born');
  while (view !== null && !stopped && view.props.onScrollShouldSetResponder?.(event) !== true) view = view.parent;
  expect(stopped).toBe(true);
  expect(page).not.toHaveBeenCalled();
});
