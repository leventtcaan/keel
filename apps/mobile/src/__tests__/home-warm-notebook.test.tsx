/**
 * This week in ADR-094's language (9c-2, prototype gorsel-yon/y5-e1): the week is a path on the soft ground of time, the
 * walked part and today in coral, a day done a petrol tick. The trend line's drawing. Today's numbers: today-numbers.test.tsx.
 */
import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { DecisionBlock } from '@/components/DecisionBlock';
import { TrendLine } from '@/components/TrendLine';
import { ThemeProvider } from '@/theme/theme';
import { type ColorScheme, palettes } from '@/theme/tokens';
import { WeekStrip } from '@/today/WeekStrip';
import type { StripDay } from '@/today/week';


jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => ({ report: jest.fn() }) }));

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
/** Monday trained, Tuesday today (a rest day), Wednesday, Friday and Saturday planned. */
const DAYS: StripDay[] = WEEKDAYS.map((weekday, i) => {
  const date = `2026-11-${String(23 + i).padStart(2, '0')}`;
  return { weekday, date, trained: i === 0, logged: false, planned: [2, 4, 5].includes(i), today: i === 1 };
});
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

describe.each(['light', 'dark'] as ColorScheme[])('%s theme', (scheme) => {
  const p = palettes[scheme];

  describe('the week path', () => {
    const show = () =>
      render(
        <ThemeProvider scheme={scheme}>
          <WeekStrip head={{ week: null, record: { onTrack: 9, counted: 11 }, countedByWeek: false }} days={DAYS} />
        </ThemeProvider>,
      );

    test('lies on the soft ground of time', async () => {
      await show();
      expect(flat('week-path')).toMatchObject({ backgroundColor: p.tintTime });
    });

    test('the line runs through the days; the walked part, Monday to today, is coral', async () => {
      await show();
      // The line still to walk reads on the ground (3:1, WCAG 1.4.11): the control edge, whose contrast contrast.test.ts holds.
      expect(flat('week-line')).toMatchObject({ backgroundColor: p.edge });
      // Seven equal columns: Monday's centre is at 1/14, today (Tuesday, the second) one column on.
      expect(flat('week-walked')).toMatchObject({ backgroundColor: p.progress, left: `${100 / 14}%`, width: `${100 / 7}%` });
    });

    test.each([0, 1, 2, 3, 4, 5, 6])('today the day at %i: the walked part ends at its centre', async (at) => {
      await render(
        <ThemeProvider scheme={scheme}>
          <WeekStrip head={{ week: null, record: null, countedByWeek: true }} days={DAYS.map((day, i) => ({ ...day, today: i === at }))} />
        </ThemeProvider>,
      );
      expect(flat('week-walked')).toMatchObject({ left: `${100 / 14}%`, width: `${(at * 100) / 7}%` });
    });

    test('no day is today (a week shown that is not this one): no walked part', async () => {
      await render(
        <ThemeProvider scheme={scheme}>
          <WeekStrip head={{ week: null, record: null, countedByWeek: true }} days={DAYS.map((day) => ({ ...day, today: false }))} />
        </ThemeProvider>,
      );
      expect(screen.queryByTestId('week-walked')).toBeNull();
      expect(screen.getByTestId('week-line')).toBeOnTheScreen();
    });

    test("today is ringed in coral and its letter is coral; no other day has a ring", async () => {
      await show();
      expect(flat('ring-2026-11-24')).toMatchObject({ borderColor: p.progress });
      expect(StyleSheet.flatten(within(screen.getByTestId('day-2026-11-24')).getByText(/./).props.style).color).toBe(p.progressText);
      expect(screen.queryByTestId('ring-2026-11-23')).toBeNull();
    });

    test('a day done is a petrol tick, a day planned a petrol ring on the path ground', async () => {
      await show();
      expect(flat('mark-2026-11-23')).toMatchObject({ backgroundColor: p.accent });
      expect(within(screen.getByTestId('day-2026-11-23')).getByTestId('tick')).toBeOnTheScreen();
      expect(flat('mark-2026-11-25')).toMatchObject({ borderColor: p.accent, backgroundColor: p.tintTime });
    });
  });

});

// 9c-3 (prototype gorsel-yon/y5-e1): the call's arrow sits on the call's own line, no empty band above it.
describe.each(['light', 'dark'] as ColorScheme[])('%s theme, 9c-3', (scheme) => {

  test("the call's arrow is on the title's line, not on a band of its own", async () => {
    await render(
      <ThemeProvider scheme={scheme}>
        <DecisionBlock title="Daha çok hareket" aside={<Text testID="mark">›</Text>} onPress={() => {}} />
      </ThemeProvider>,
    );
    // The nearest row around the arrow holds the title too.
    let row = screen.getByTestId('mark').parent;
    while (row !== null && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
    expect(row).not.toBeNull();
    expect(within(row!).getByText('Daha çok hareket')).toBeOnTheScreen();
  });

});

describe('9c-3 edges', () => {
  test("a block that does not open keeps its mark on a row of its own (the paywall's tag, v2 approved)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <DecisionBlock title="Pro" aside={<Text testID="mark">Yours</Text>} />
      </ThemeProvider>,
    );
    let row = screen.getByTestId('mark').parent;
    while (row !== null && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row') row = row.parent;
    expect(within(row!).queryByText('Pro')).toBeNull();
  });

  test.each([
    ['flat', [80, 80, 80]],
    ['two points', [81, 80.4]],
  ])('the trend line draws a %s series inside its box', async (_, points) => {
    await render(
      <ThemeProvider scheme="light">
        <TrendLine points={points} />
      </ThemeProvider>,
    );
    const d = String(screen.getByTestId('trend-line', { includeHiddenElements: true }).props.d);
    expect(d.match(/[ML]/g)).toHaveLength(points.length);
    expect(d).not.toMatch(/NaN|Infinity/);
  });

  test('one point is no line', async () => {
    await render(
      <ThemeProvider scheme="light">
        <TrendLine points={[80]} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId('trend-line', { includeHiddenElements: true })).toBeNull();
  });

});
