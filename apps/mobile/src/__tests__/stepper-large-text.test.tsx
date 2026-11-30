/**
 * The stepper's number at the largest text sizes (K-1341, walk-through of 30 Nov): its box is fitted to the number at the number's own
 * size (fitValue), but iOS's text size grows the number (up to tokens.textScale's ceiling), so "160" in a box made for 36 pt showed as
 * "1". The box is at least as wide as the grown number.
 */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Stepper } from '@/components/Stepper';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('expo-symbols', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return { SymbolView: (props: object) => createElement('SymbolView', props) };
});

async function boxAt(fontScale: number): Promise<{ width: number; minWidth: number }> {
  mockFontScale = fontScale;
  await render(
    <ThemeProvider scheme="light">
      <Stepper label="Amount" value={160} onChange={() => {}} step={10} unit="g" />
    </ThemeProvider>,
  );
  return StyleSheet.flatten(screen.getByLabelText('Amount').props.style) as { width: number; minWidth: number };
}

test('at the ordinary size the box is the one the number was fitted for', async () => {
  const box = await boxAt(1);
  expect(box.minWidth).toBe(box.width);
});

test('at a larger size the box is at least as wide as the grown number, up to the ceiling', async () => {
  const { width } = await boxAt(1);
  expect((await boxAt(1.5)).minWidth).toBe(Math.ceil(width * 1.5));
  expect((await boxAt(3.1)).minWidth).toBe(Math.ceil(width * tokens.textScale.maxMultiplier));
});
