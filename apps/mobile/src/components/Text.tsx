import { forwardRef } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { tokens } from '@/theme/tokens';

/** The size a text without one is set in: the system's body, as react-native draws it. */
const SYSTEM_BODY = tokens.type.body;

/**
 * The most iOS's text size may multiply a text of `fontSize` by (tokens.textScale): `maxMultiplier` for a reading text,
 * `titleMultiplier` for a screen's title (`titlePt` or more), 1 (no growth) for one of `largestPt` or more. (0 would mean no
 * ceiling at all.)
 */
export function textScaleCap(fontSize: number | undefined): number {
  const { maxMultiplier, titleMultiplier, titlePt, largestPt } = tokens.textScale;
  const size = fontSize ?? SYSTEM_BODY;
  if (size >= largestPt) return 1;
  return size >= titlePt ? titleMultiplier : maxMultiplier;
}

const capOf = (style: StyleProp<TextStyle>) => textScaleCap(StyleSheet.flatten(style)?.fontSize);

/**
 * The app's Text: react-native's, with the ceiling on iOS's text size for its own size, so every screen still reads, and still
 * fits, at the largest accessibility sizes. A caller's own `maxFontSizeMultiplier` or `allowFontScaling={false}` wins.
 */
export const Text = forwardRef<NativeText, TextProps>(function Text(props, ref) {
  return <NativeText maxFontSizeMultiplier={capOf(props.style)} {...props} ref={ref} />;
});

/** The app's TextInput, with the same ceiling as Text. */
export const TextInput = forwardRef<NativeTextInput, TextInputProps>(function TextInput(props, ref) {
  return <NativeTextInput maxFontSizeMultiplier={capOf(props.style)} {...props} ref={ref} />;
});

/** The instance a ref to either holds, under the same name, so `useRef<Text>` reads as it did with react-native's. */
// eslint-disable-next-line @typescript-eslint/no-redeclare -- a type beside the component of its name, on purpose
export type Text = NativeText;
// eslint-disable-next-line @typescript-eslint/no-redeclare -- the same, for TextInput
export type TextInput = NativeTextInput;
