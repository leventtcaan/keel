/** Parts of Progress (K-979, ADR-078): the lock line without the consent, a best set in words, the weigh-ins toward the trend. */
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { setText } from '@/train/session';
import type { Move } from '@/train/trainData';
import { type UnitSystem, formatLoad } from '@/units/units';

import type { DotsNote } from './sections';
import { openDetail } from '@/settings/detail';

import { ProgressPart } from './ProgressPart';

/** "Needs your OK for health data · Allow" (ADR-072 Ek 1): in place of what needs the consent; Allow leads to Settings. */
export function LockLine() {
  const { color } = useTheme();
  return (
    <View testID="progress-locked" style={[styles.lock, { backgroundColor: color.surface }]}>
      <SymbolView name="lock.fill" size={tokens.type.body} tintColor={color.muted} />
      <Text style={[styles.grow, styles.fine, { color: color.textSecondary }]}>{t('thisWeek.food.locked')}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('thisWeek.food.allowLabel')} onPress={() => openDetail('consent')} hitSlop={tokens.space.sm} style={styles.allow}>
        <Text style={[styles.strong, { color: color.accent }]}>{t('thisWeek.food.allow')}</Text>
      </Pressable>
    </View>
  );
}

/**
 * A best set as the user reads it (K-1028): "100 kg × 8", "+10 kg × 6" for a weighted move, "Bodyweight × 6" when the body is
 * the load (0 kg is not a weight to beat). The workout's own wording, from the move's load model; a move the catalog did not
 * give is written as an outside load, the only thing the phone can say of it.
 */
export function liftSet(set: { loadKg: number; reps: number }, move: Move | undefined, units: UnitSystem): string {
  return move === undefined ? t('progress.strength.set', { load: formatLoad(set.loadKg, units), reps: set.reps }) : setText(set, move, units);
}

/** The weigh-ins toward the trend (ADR-078 #1, U8): which of the 7 are in; the trend itself shows only when it is ready. `action`: the card's own way on (the weigh-ins list, ADR-160 #4). */
export function WeighInDots({ count, min, note, action }: { count: number; min: number; note: DotsNote; action?: ReactNode }) {
  const { color } = useTheme();
  const line = note === null ? null : t(note === 'stale' ? 'progress.weight.stale' : 'progress.weight.after', { min });
  const dots = Array.from({ length: min }, (_, i) => (
    <View key={i} testID={i < count ? 'weight-dot-filled' : 'weight-dot-empty'} style={[styles.dot, i < count ? { backgroundColor: color.accent } : { backgroundColor: color.track, borderColor: color.edge, borderWidth: tokens.border.hairline }]} />
  ));
  return (
    <ProgressPart testID="section-weight" title={t('progress.weight.title')} aside={t('progress.weight.count', { count, min })}>
      <View testID="weight-dots" accessible accessibilityLabel={t('progress.weight.spoken', { count, min })} style={styles.dots}>
        {dots}
      </View>
      {line === null ? null : <Text style={[styles.fine, { color: color.muted }]}>{line}</Text>}
      {action}
    </ProgressPart>
  );
}

const styles = StyleSheet.create({
  fine: { fontSize: tokens.type.bodySmall },
  strong: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.bold },
  grow: { flex: 1 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, borderRadius: tokens.radius.card, padding: tokens.space.md, minHeight: tokens.size.touch },
  allow: { minHeight: tokens.size.touch, justifyContent: 'center', paddingHorizontal: tokens.space.sm },
  // The weigh-ins toward the trend as one segmented bar across the card (K-1054), a segment for each; one not yet made keeps
  // the control edge (WCAG 1.4.11, K-816).
  dots: { flexDirection: 'row', gap: tokens.space.xs },
  dot: { flex: 1, height: tokens.space.sm, borderRadius: tokens.radius.track },
});
