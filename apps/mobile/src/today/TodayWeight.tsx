import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { TrendLine } from '@/components/TrendLine';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { type UnitSystem, formatWeight } from '@/units/units';

import type { WeightNumber } from './numbers';

/**
 * Weight, in one row (ADR-286): the trend's number, what it moved and its line, then Log. Until the server has a trend, how many weigh-ins it
 * has; one morning's reading is never the number (U8). Not read (offline): the row's name alone, never "none". Today's steps are on the same row where the phone counts them, never a zero made up.
 */
export function TodayWeight({ weight, steps, units }: { weight: WeightNumber | null; steps: { steps: number | null; target: number } | null; units: UnitSystem }) {
  const { color } = useTheme();
  const trend = weight?.kind === 'trend' ? weight : null;
  const none = t(weight?.kind === 'unread' ? 'thisWeek.weight.title' : 'thisWeek.weight.none');
  const shown = trend !== null ? formatWeight(trend.kg, units) : weight?.kind === 'waiting' && weight.count > 0 ? t('thisWeek.weight.first', { count: weight.count, min: weight.min }) : none;
  const change = trend?.change ?? null;
  const way = change === null ? null : change.direction === 'down' ? 'Down' : change.direction === 'up' ? 'Up' : 'Steady';
  const moved = change === null ? null : <Text style={[styles.note, { color: color.muted }]}>{t(`thisWeek.numbers.change${way}`, { size: change.size, span: change.span })}</Text>;
  const walked =
    steps === null || steps.steps === null ? null : (
      <Text testID="today-steps" style={[styles.note, { color: color.muted }]}>
        {t('thisWeek.weight.stepsOf', { steps: formatNumber(steps.steps), target: formatNumber(steps.target) })}
      </Text>
    );
  const label =
    trend === null
      ? shown
      : change === null
        ? t('thisWeek.numbers.weightLabel', { weight: shown })
        : t('thisWeek.numbers.weightLabelChange', { weight: shown, change: t(`thisWeek.numbers.spoken${way}`, { size: change.size, span: change.span }) });
  const line = trend === null ? null : <TrendLine points={trend.points} />;
  return (
    <Card testID="weight-row">
      <View style={styles.row}>
        <Pressable
          testID="number-weight"
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('thisWeek.numbers.weightHint')}
          onPress={() => router.navigate('/progress')}
          style={({ pressed }) => [styles.words, pressed && styles.dim]}>
          <View style={styles.text}>
            <Text style={[trend === null ? styles.none : styles.number, { color: color.text }]}>{shown}</Text>
            {moved}
          </View>
          {line}
        </Pressable>
        <Button label={t('thisWeek.weight.log')} accessibilityLabel={t('thisWeek.weight.logLabel')} variant="text" onPress={() => router.push('/weigh-in')} />
      </View>
      {walked}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'space-between', gap: tokens.space.sm, minHeight: tokens.size.touch },
  text: { flexShrink: 1 },
  number: { ...tokens.face.displaySemiBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  none: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  note: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  dim: { opacity: tokens.opacity.dim },
});
