import { forwardRef, useSyncExternalStore } from 'react';
import {
  Dimensions,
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

const onTextSize = (tell: () => void) => {
  const listening = Dimensions.addEventListener('change', tell);
  return () => listening.remove();
};
const textSize = () => Dimensions.get('window').fontScale;

/**
 * A hair of room under a text (K-1591). A text whose height is a whole number of pixels could lose one of them when the page's positions
 * are rounded, and iOS then leaves out its last line and cuts the line before it at the edge ("herhangi bir gününü baş"). A height that is
 * not whole is always rounded up, so the last line stays.
 */
function wholeLastLine(style: StyleProp<TextStyle>): TextStyle {
  const own = StyleSheet.flatten(style);
  const bottom = own?.paddingBottom ?? own?.paddingVertical ?? own?.padding ?? 0;
  return typeof bottom === 'number' ? { paddingBottom: bottom + tokens.textScale.lastLineRoom } : {};
}

/**
 * The app's Text: react-native's, with the ceiling on iOS's text size for its own size, so every screen still reads, and still
 * fits, at the largest accessibility sizes. A caller's own `maxFontSizeMultiplier` or `allowFontScaling={false}` wins.
 * When the phone's text size changes while the app is open, a text already on the screen keeps the box measured for the old size and is
 * cut to it (K-1591); its key is the text size, so it is made anew and measured again.
 */
export const Text = forwardRef<NativeText, TextProps>(function Text(props, ref) {
  const scale = useSyncExternalStore(onTextSize, textSize);
  return <NativeText key={scale} maxFontSizeMultiplier={capOf(props.style)} {...props} style={[props.style, wholeLastLine(props.style)]} ref={ref} />;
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
