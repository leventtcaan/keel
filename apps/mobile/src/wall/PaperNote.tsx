import { type ReactNode, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';

/** Which way a note leans: they alternate down a list, as if put up by different hands. */
export type Lean = 'left' | 'right';

const TURN = { left: '-1deg', right: '1deg' } as const;

/** What a nod does to a note: it dips and comes back, as a head would. Still under Reduce Motion. */
export function useDip(): { dip: Animated.Value; nodded: () => void } {
  const reduceMotion = useReduceMotion();
  const [dip] = useState(() => new Animated.Value(0));
  const nodded = () => {
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(dip, { toValue: tokens.space.sm, duration: tokens.motion.nodMs, useNativeDriver: true }),
      Animated.timing(dip, { toValue: 0, duration: tokens.motion.nodMs, useNativeDriver: true }),
    ]).start();
  };
  return { dip, nodded };
}

/** The paper a person's words stand on, wherever they show (ADR-282, ADR-284): under a rest, on the floor, after a workout. */
export function PaperNote({ lean = 'left', dip, testID, children }: { lean?: Lean; dip?: Animated.Value; testID?: string; children: ReactNode }) {
  const { color } = useTheme();
  const turn = { rotate: TURN[lean] };
  return (
    <Animated.View testID={testID} style={[styles.card, { backgroundColor: color.raise, borderColor: color.line, transform: dip === undefined ? [turn] : [{ translateY: dip }, turn] }]}>
      {children}
    </Animated.View>
  );
}

/** A person's words, in the hand (ADR-284). No last word is left alone on a second row: the joke is often in it. */
export function Words({ size = 'heading', testID, children }: { size?: 'groupTitle' | 'heading' | 'decisionTitle'; testID?: string; children: string }) {
  const { color } = useTheme();
  return (
    <Text testID={testID} lineBreakStrategyIOS="push-out" style={[styles.words, { fontSize: tokens.type[size], color: color.text }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  words: { ...tokens.face.hand },
  card: { alignSelf: 'stretch', borderWidth: tokens.border.hairline, gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.card },
});
