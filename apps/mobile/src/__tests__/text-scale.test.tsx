/**
 * iOS's text size (Dynamic Type) has a ceiling in the app (tokens.textScale): every reading text may double (Apple's Larger Text
 * asks at least 200 %), a screen's title (`titlePt` or more) grows less, a text of `largestPt` or more keeps its size. Every text of the app goes through components/Text, never react-native's
 * Text or TextInput straight (the source scan below), so the ceiling holds everywhere.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';

import { createRef } from 'react';
import { Dimensions, StyleSheet } from 'react-native';

import { act, render, screen } from '@testing-library/react-native';

import { ScreenTitle } from '@/components/ScreenTitle';
import { Text, TextInput, textScaleCap } from '@/components/Text';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

const { maxMultiplier, titleMultiplier, titlePt, largestPt } = tokens.textScale;

describe('the phone\'s text size changed while the app is open', () => {
  const window = Dimensions.get('window');
  const larger = window.fontScale + 1; // (the test environment's own is 2)
  const sized = (fontScale: number) => act(async () => Dimensions.set({ window: { ...window, fontScale }, screen: Dimensions.get('screen') }));
  afterEach(() => sized(window.fontScale));

  test('a text is drawn anew, so it is measured at the new size and not cut to its old box', async () => {
    const ref = createRef<Text>();
    await render(<Text ref={ref}>Workout</Text>);
    const before = ref.current;
    await sized(larger);
    expect(ref.current).not.toBeNull();
    expect(ref.current).not.toBe(before);
    const after = ref.current;
    await sized(larger); // the same size told again (a rotation): nothing is drawn anew
    expect(ref.current).toBe(after);
  });
});

describe('the room under the last line of a text', () => {
  const bottom = () => (StyleSheet.flatten(screen.getByTestId('text').props.style) as { paddingBottom?: number }).paddingBottom;

  test('a hair of it, less than a pixel of any phone, so the height is never rounded down and the last line never cut', async () => {
    await render(<Text testID="text">Start any day of the week below.</Text>);
    expect(bottom()).toBe(tokens.textScale.lastLineRoom);
    expect(tokens.textScale.lastLineRoom).toBeGreaterThan(0);
    expect(tokens.textScale.lastLineRoom).toBeLessThan(1 / 3);
  });

  test.each([[{ padding: 8 }], [{ paddingVertical: 8 }], [{ padding: 2, paddingBottom: 8 }]])('comes on top of the padding a text has of its own (%j)', async (style) => {
    await render(<Text testID="text" style={style}>Upper</Text>);
    expect(bottom()).toBeCloseTo(8 + tokens.textScale.lastLineRoom);
  });
});

describe('textScaleCap', () => {
  test('a body line may grow to maxMultiplier times its size', () => {
    expect(textScaleCap(tokens.type.body)).toBe(maxMultiplier);
    expect(textScaleCap(tokens.type.label)).toBe(maxMultiplier);
  });

  test("a screen's title is large already: it grows less; everything smaller may double", () => {
    expect(titlePt).toBe(tokens.type.screenTitle);
    expect(textScaleCap(tokens.type.screenTitle)).toBe(titleMultiplier);
    expect(textScaleCap(largestPt - 1)).toBe(titleMultiplier);
    expect(textScaleCap(titlePt - 1)).toBe(maxMultiplier);
    expect(textScaleCap(tokens.type.heading)).toBe(maxMultiplier);
    expect(textScaleCap(largestPt)).toBe(1);
  });

  test('at the largest text size a title still grows, and stays larger than the text under it', () => {
    expect(titleMultiplier).toBeGreaterThan(1);
    expect(titleMultiplier).toBeLessThan(maxMultiplier);
    expect(tokens.type.screenTitle * titleMultiplier).toBeGreaterThan(tokens.type.body * maxMultiplier);
  });

  test('a text already past largestPt keeps its size; one without a size is the system body', () => {
    expect(textScaleCap(tokens.type.restClock)).toBe(1);
    expect(textScaleCap(undefined)).toBe(maxMultiplier);
  });
});

describe('the components', () => {
  test('a Text carries the ceiling of its own size, and a caller can still turn scaling off', async () => {
    await render(
      <>
        <Text testID="title" style={{ fontSize: tokens.type.screenTitle }}>Title</Text>
        <Text testID="fixed" allowFontScaling={false}>Fixed</Text>
      </>,
    );
    expect(screen.getByTestId('title').props.maxFontSizeMultiplier).toBe(titleMultiplier);
    expect(screen.getByTestId('fixed').props.maxFontSizeMultiplier).toBe(maxMultiplier);
    expect(screen.getByTestId('fixed').props.allowFontScaling).toBe(false);
  });

  // A Text inside a Text without a size of its own would carry the reading text's ceiling, and the inner one would win.
  test("both lines of a screen's title carry the title's ceiling", async () => {
    await render(
      <ThemeProvider>
        <ScreenTitle accent="for 2 weeks">Try it free</ScreenTitle>
      </ThemeProvider>,
    );
    expect(screen.getByRole('header').props.maxFontSizeMultiplier).toBe(titleMultiplier);
    expect(screen.getByText('for 2 weeks').props.maxFontSizeMultiplier).toBe(titleMultiplier);
  });

  test('a TextInput carries it too', async () => {
    await render(<TextInput testID="field" style={[{ fontSize: tokens.type.body }]} />);
    expect(screen.getByTestId('field').props.maxFontSizeMultiplier).toBe(maxMultiplier);
  });
});

describe('the source', () => {
  const SRC = path.resolve(__dirname, '..');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(full);
      return /\.tsx?$/.test(entry.name) ? [full] : [];
    });

  test("no file takes Text or TextInput from react-native but components/Text", () => {
    const own = path.join(SRC, 'components', 'Text.tsx');
    const straight = files(SRC).filter((file) => {
      if (file === own) return false;
      const source = fs.readFileSync(file, 'utf8');
      return [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]react-native['"]/g)].some(([, names]) =>
        names.split(',').map((name) => name.trim()).some((name) => name === 'Text' || name === 'TextInput'),
      );
    });
    expect(straight.map((file) => path.relative(SRC, file))).toEqual([]);
  });
});
