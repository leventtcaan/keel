import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { ProgressPart } from './ProgressPart';

type Props = { training: { workouts: number; sets: number } | null; kcal: number | null };

/** This week in up to three numbers: workouts, sets, and the average calories of its days with food. One not known is left out. */
export function ThisWeek({ training, kcal }: Props) {
  const figures = [
    ...(training === null
      ? []
      : [
          { value: formatNumber(training.workouts), label: tp('progress.week.workouts', training.workouts) },
          { value: formatNumber(training.sets), label: tp('progress.week.sets', training.sets) },
        ]),
    ...(kcal === null ? [] : [{ value: formatNumber(kcal), label: t('progress.week.calories') }]),
  ];
  if (figures.length === 0) return null;
  return (
    <ProgressPart testID="section-week" title={t('progress.week.title')}>
      <View style={styles.row}>
        {figures.map((figure) => (
          <Figure key={figure.label} {...figure} />
        ))}
      </View>
    </ProgressPart>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  const { color } = useTheme();
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={styles.figure}>
      <Text style={[styles.value, { color: color.text }]}>{value}</Text>
      <Text style={[styles.label, { color: color.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.md },
  figure: { flexGrow: 1 },
  value: { ...tokens.face.display, fontSize: tokens.type.display, fontVariant: ['tabular-nums'] },
  label: { fontSize: tokens.type.bodySmall },
});
