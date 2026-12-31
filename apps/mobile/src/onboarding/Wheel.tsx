/**
 * A scroll wheel (prototype `.wheel`, #ob-about): a column of values that snaps to a row; the row in the middle is the
 * value. VoiceOver reaches the whole wheel as one adjustable control and steps it with a swipe up or down (Apple: the
 * adjustable trait). `unset`: the middle row is only a suggestion, drawn quietly, until the person moves the wheel or
 * comes to rest on it; VoiceOver hears that it is not set, and how to set it. The column is a plain ScrollView, not a list:
 * its screen is a ScrollView itself, and a list inside one warns that it can break windowing (K-1057 #14). The rows are
 * a few hundred small views at most (the weight's), mounted once. A row tapped is picked (ADR-150 #2): the suggestion, when it is
 * right, is confirmed with one tap. With iOS's larger text sizes the rows grow with the text, so a value is never cut.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** Already translated: "Height". */
  label: string;
  /** Already translated, shown under the wheel and read after the value: "cm". */
  unit?: string;
  values: readonly number[];
  value: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  unset?: boolean;
  /** The label is not drawn (the wheel sits under a row that already names it); VoiceOver still hears it. */
  quiet?: boolean;
};

/** Five rows show, the value in the middle. */
const ROWS_SHOWN = 5;
const AROUND = Math.floor(ROWS_SHOWN / 2);

/**
 * One row is a touch target high, or the middle value's line at iOS's text size if that is taller (the text grows up to
 * tokens.textScale's ceiling, Text.tsx): the value is never cut.
 */
export function wheelRow(fontScale: number): number {
  const scale = Math.min(Math.max(1, fontScale), tokens.textScale.maxMultiplier);
  return Math.max(tokens.size.touch, Math.ceil(tokens.type.heading * scale * tokens.textScale.lineRatio));
}

/** One row, drawn again only when it changes: a step changes two of a few hundred (K-1591). */
const Row = memo(function Row({ text, middle, ink, height }: { text: string; middle: boolean; ink: string; height: number }) {
  return (
    <View style={[styles.row, { height }]}>
      <Text style={[middle ? styles.middle : styles.value, { color: ink }]}>{text}</Text>
    </View>
  );
});

/**
 * While a wheel settles after a lift, react-native asks who takes the finger for each of its scroll events, from the wheel up to the page.
 * The page says yes to any finger on it, one just put on the next wheel too, and a ScrollView inside a page that has the finger does not
 * scroll: the page moved instead (K-1591). So the question stops at the wheel. A wheel under the finger has said yes by then.
 */
const KEEPS_THE_PAGE_OUT = {
  onScrollShouldSetResponder: (event: GestureResponderEvent) => {
    event.stopPropagation();
    return false;
  },
};

export function Wheel({ label, unit, values, value, format, onChange, unset = false, quiet = false }: Props) {
  const { color } = useTheme();
  const ROW = wheelRow(useWindowDimensions().fontScale);
  const list = useRef<ScrollView>(null);
  const index = Math.max(0, values.indexOf(value));
  // A row the column came to rest on is already in place: moving it there again would stop a list still coasting.
  const fromColumn = useRef(false);
  // Where the column was while iOS settles it on the row just picked, null when it is not settling. iOS jumps to a new contentOffset at
  // once, so the new place given then would cut the settling short and leave the column a few points off its row (K-1591).
  const [settlingFrom, setSettlingFrom] = useState<number | null>(null);

  // A value set from outside (a VoiceOver step, other units) moves the column to it. A jump, not a scroll: no motion.
  useEffect(() => {
    if (fromColumn.current) {
      fromColumn.current = false;
      return;
    }
    list.current?.scrollTo({ y: index * ROW, animated: false });
  }, [index, ROW]);

  const pick = (at: number, byColumn = false, settles = false) => {
    setSettlingFrom(settles ? (settlingFrom ?? index * ROW) : null);
    const next = values[Math.min(values.length - 1, Math.max(0, at))];
    if (next === value && !unset) return;
    fromColumn.current = byColumn && next !== value;
    onChange(next);
  };
  const rest = (event: NativeSyntheticEvent<NativeScrollEvent>) => pick(Math.round(event.nativeEvent.contentOffset.y / ROW), true);
  // A lift with speed coasts on (and snaps); its row comes with the momentum's end. A still lift picks at once;
  // between two rows iOS settles the column after it, and that has an end too.
  const lift = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if ((event.nativeEvent.velocity?.y ?? 0) !== 0) return;
    const at = event.nativeEvent.contentOffset.y / ROW;
    pick(Math.round(at), true, Math.abs(at - Math.round(at)) * ROW >= StyleSheet.hairlineWidth);
  };
  // A tap, not a drag (ADR-150 #2): the row under the finger is picked, the middle one confirming a suggestion. Five rows show,
  // the value's in the middle, so the row is counted from the window's top, measured as the finger lands (the page around the
  // wheel may have scrolled since it was laid out).
  const top = useRef(0);
  const frame = useRef<View>(null);
  const measure = () => frame.current?.measureInWindow((_x, y) => (top.current = y));
  // A finger that moved (the column dragged, or the page under it scrolled) did not tap.
  const dragged = useRef(false);
  const startY = useRef(0);
  const touchStart = (event: GestureResponderEvent) => {
    dragged.current = false;
    startY.current = event.nativeEvent.pageY;
    measure();
  };
  const touchEnd = (event: GestureResponderEvent) => {
    const { pageY } = event.nativeEvent;
    if (dragged.current || Math.abs(pageY - startY.current) > tokens.space.sm) return;
    pick(index + Math.floor((pageY - top.current) / ROW) - AROUND);
  };
  const step = (by: number) => {
    const at = index + by;
    if (at >= 0 && at < values.length) pick(at);
  };

  const shown = unit === undefined ? format(value) : `${format(value)} ${unit}`;
  const spoken = unset ? t('onboarding.wheel.unset', { value: shown }) : shown;
  return (
    <View style={styles.box} {...KEEPS_THE_PAGE_OUT}>
      {!quiet && <Text style={[styles.label, { color: color.muted }]}>{label}</Text>}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: spoken }}
        accessibilityHint={unset ? t('onboarding.wheel.unsetHint') : undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
        ref={frame}
        onLayout={measure}
        style={[styles.window, { height: ROW * ROWS_SHOWN, backgroundColor: color.surface }]}>
        <View style={[styles.band, { top: ROW * AROUND, height: ROW, backgroundColor: color.background }]} />
        <ScrollView
          ref={list}
          testID={`wheel-${label}`}
          contentOffset={{ x: 0, y: settlingFrom ?? index * ROW }}
          snapToInterval={ROW}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          nestedScrollEnabled
          contentContainerStyle={{ paddingVertical: ROW * AROUND }}
          onMomentumScrollEnd={rest}
          onScrollBeginDrag={() => (dragged.current = true)}
          onScrollEndDrag={lift}
          onTouchStart={touchStart}
          onTouchEnd={touchEnd}>
          {values.map((item) => {
            const middle = item === value;
            return <Row key={item} text={format(item)} middle={middle} ink={middle && !unset ? color.text : color.muted} height={ROW} />;
          })}
        </ScrollView>
      </View>
      {unit !== undefined && <Text style={[styles.unit, { color: color.muted }]}>{unit}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', gap: tokens.space.xs },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.bold },
  window: { width: '100%', borderRadius: tokens.radius.option, overflow: 'hidden' },
  band: {
    pointerEvents: 'none',
    position: 'absolute',
    left: tokens.space.xs,
    right: tokens.space.xs,
    borderRadius: tokens.radius.button,
  },
  row: { alignItems: 'center', justifyContent: 'center' },
  value: { ...tokens.face.displayBold, fontSize: tokens.type.number },
  middle: { ...tokens.face.display, fontSize: tokens.type.heading },
  unit: { fontSize: tokens.type.label, fontWeight: tokens.weight.bold },
});
