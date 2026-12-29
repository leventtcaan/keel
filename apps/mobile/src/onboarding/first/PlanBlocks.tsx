import { StyleSheet, View, useWindowDimensions } from 'react-native';

import type { components } from '@/api/schema';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { exerciseName } from '@/train/program';
import { repCount } from '@/train/reps';

/** The first workout shows this many moves; the rest are counted, not listed. */
const SHOWN = 3;

/** The two blocks of the plan (K-1588): the first workout and the day's food, each only when the server worked it out. */
export function PlanBlocks({ plan }: { plan: components['schemas']['PlanPreview'] }) {
  const { color } = useTheme();
  // With large text the sets go under the move's name, so the name never breaks inside a word.
  const largeText = useWindowDimensions().fontScale >= tokens.stackFromScale;
  const { firstWorkout, startingTarget } = plan;
  const label = (words: string) => <Text style={[styles.label, { color: color.muted }]}>{words}</Text>;
  const figure = (value: number, unit: string) => (
    <View accessible accessibilityLabel={`${formatNumber(value)} ${unit}`} style={styles.figure}>
      <Text style={[styles.number, { color: color.text }]}>{formatNumber(value)}</Text>
      <Text style={[styles.unit, { color: color.text }]}>{unit}</Text>
    </View>
  );
  const rest = (firstWorkout?.exercises.length ?? 0) - SHOWN;
  const workout =
    firstWorkout === undefined ? null : (
      <View style={[styles.block, { backgroundColor: color.surface }]}>
        {label(t('onboarding.first.ready.workout'))}
        <Text accessibilityRole="header" style={[styles.name, { color: color.text }]}>
          {t(firstWorkout.nameKey)}
        </Text>
        {firstWorkout.exercises.slice(0, SHOWN).map(({ exerciseId, sets, reps }) => (
          <View key={exerciseId} testID="plan-move" style={[styles.move, largeText && styles.moveStacked, { borderTopColor: color.line }]}>
            <Text style={[styles.moveName, { color: color.text }]}>{exerciseName(exerciseId)}</Text>
            <Text style={[styles.sets, { color: color.text }]}>{t('onboarding.first.ready.sets', { sets, reps: repCount(reps) })}</Text>
          </View>
        ))}
        {rest > 0 && <Text style={[styles.more, { color: color.muted }]}>{tp('onboarding.first.ready.more', rest)}</Text>}
      </View>
    );
  const food =
    startingTarget === undefined ? null : (
      <View style={[styles.block, { backgroundColor: color.surface }]}>
        {label(t('onboarding.first.ready.food'))}
        <View style={styles.figures}>
          {figure(startingTarget.targetKcal, t('onboarding.first.ready.kcal'))}
          {figure(startingTarget.proteinG, t('onboarding.first.ready.protein'))}
        </View>
      </View>
    );
  return (
    <>
      {workout}
      {food}
    </>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  name: { ...tokens.face.display, fontSize: tokens.type.heading },
  move: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: tokens.space.md, borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm },
  moveStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: tokens.space.xs },
  moveName: { flexShrink: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  sets: { ...tokens.face.displaySemiBold, fontSize: tokens.type.displaySmall },
  more: { fontSize: tokens.type.bodySmall },
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: tokens.space.xl, rowGap: tokens.space.sm },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: tokens.space.xs },
  number: { ...tokens.face.display, fontSize: tokens.type.display },
  unit: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
});
