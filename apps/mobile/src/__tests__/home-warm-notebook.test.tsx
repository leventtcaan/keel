/** Two shared drawings in ADR-094's language (9c-3, prototype gorsel-yon/y5-e1): where a decision block's mark sits, and the trend line. */
import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { DecisionBlock } from '@/components/DecisionBlock';
import { TrendLine } from '@/components/TrendLine';
import { ThemeProvider } from '@/theme/theme';
import { type ColorScheme } from '@/theme/tokens';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => ({ report: jest.fn() }) }));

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
