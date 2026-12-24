import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { theFloor, useFloor, useWallOn } from './current';
import type { FloorView } from './floor';
import { PaperNote } from './PaperNote';

/** The newest thing somebody else left, or the week's first where everything else is one's own. */
const othersIn = (floor: FloorView) => [...floor.items, ...floor.week].find((item) => item.mine === undefined);

/**
 * At the top of Train (K-1563, ADR-284 #1): one real line another member left, and the way to the floor. There from the first draw, at
 * the same height, so today's session under it does not move when the line arrives. Turned off in Settings, it is not here.
 */
export function FloorCard() {
  const { color } = useTheme();
  const on = useWallOn();
  const floor = useFloor();
  useFocusEffect(
    useCallback(() => {
      if (on) void theFloor()?.freshen();
    }, [on]),
  );
  if (!on || theFloor() === null) return null;

  const line = floor === null ? undefined : othersIn(floor);
  const empty = floor !== null && floor.items.length + floor.week.length === 0;
  const words = line?.text ?? t(floor === null ? 'floor.card.waiting' : empty ? 'floor.card.empty' : 'floor.card.onlyMine');
  // The hand is a person's words only; what the app says stays in the app's own face.
  const body = <Text style={[line === undefined ? styles.said : styles.line, { color: line === undefined ? color.muted : color.text }]}>{words}</Text>;
  return (
    <Pressable
      testID="floor-card"
      accessibilityRole="button"
      accessibilityLabel={t('floor.card.label', { line: words })}
      onPress={() => router.push('/floor')}
      style={({ pressed }) => pressed && styles.dim}>
      <PaperNote>
        <View style={styles.head}>
          <Text style={[styles.title, { color: color.accent }]}>{t('floor.title')}</Text>
          <Icon name="chevron.right" size="small" tone="muted" />
        </View>
        <View style={styles.body}>{body}</View>
      </PaperNote>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  // Room for two rows of the hand at any time: the longest line takes both, and nothing under the card moves when it comes.
  body: { minHeight: tokens.type.groupTitle * tokens.textScale.lineRatio * 2, justifyContent: 'center' },
  line: { ...tokens.face.hand, fontSize: tokens.type.groupTitle },
  said: { fontSize: tokens.type.body },
  dim: { opacity: tokens.opacity.dim },
});
