/**
 * Large text on a narrow phone (K-1591, seen on an iPhone SE): side-by-side texts left each other so little room that a word broke in
 * the middle ("Fini/sh", "Travelin/g"). From tokens.stackFromScale on, one goes under the other or keeps its width.
 */
import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Dimensions, StyleSheet } from 'react-native';

import StateScreen from '@/app/state';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { SessionHeader } from '@/train/SessionHeader';

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => ({ state: { current: async () => null }, consents: {}, api: {}, report: jest.fn() }),
}));

const flat = (node: { props: { style?: unknown } }) => (StyleSheet.flatten(node.props.style as never) ?? {}) as Record<string, unknown>;
async function at(fontScale: number, ui: ReactElement) {
  const size = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  await render(<ThemeProvider scheme="light">{ui}</ThemeProvider>);
  await act(async () => {});
  size.mockRestore();
}
const LARGE = tokens.stackFromScale;

describe('Finish in a workout', () => {
  const header = <SessionHeader since={0} onEnd={() => {}} pause={{ pausedAt: null, total: 0 } as never} onPause={null} />;
  const side = () => flat(screen.getByTestId('session-finish'));

  test.each([[LARGE, 0], [1, 1]])('at text size %s its side of the bar takes flex %s: large, the width of its word', async (fontScale, flex) => {
    await at(fontScale, header);
    expect(screen.getByRole('button', { name: t('workout.endLabel') })).toBeOnTheScreen();
    expect(side().flex).toBe(flex);
  });
});

test.each([[LARGE, '100%'], [1, '48%']])('the reasons to pause a week at text size %s are %s wide', async (fontScale, flexBasis) => {
  await at(fontScale, <StateScreen />);
  expect(flat(screen.getByRole('radio', { name: t('state.tile.traveling') })).flexBasis).toBe(flexBasis);
});
