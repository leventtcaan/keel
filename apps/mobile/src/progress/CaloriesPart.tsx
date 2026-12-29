import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { shortDate } from '@/train/program';

import { ProgressPart } from './ProgressPart';
import type { CalorieWeek } from './weeks';

const kcal = (value: number) => t('progress.calories.kcal', { kcal: formatNumber(value) });

/**
 * Calories by week (K-1589): the latest week with food large, a bar for each week that has any, and today's target as a line, said to
 * be today's (an older week may have had another). A week with no food has no bar: not written is not zero.
 */
export function CaloriesPart({ weeks, target }: { weeks: CalorieWeek[]; target: number | null }) {
  const { color } = useTheme();
  const eaten = weeks.filter((week): week is { weekOf: string; kcal: number } => week.kcal !== null);
  if (eaten.length === 0) {
    return (
      <ProgressPart testID="section-calories" title={t('progress.calories.title')}>
        <Text style={[styles.text, { color: color.muted }]}>{t('progress.calories.empty')}</Text>
      </ProgressPart>
    );
  }
  const latest = eaten[eaten.length - 1];
  const targetText = target === null ? null : t('progress.calories.target', { kcal: formatNumber(target) });
  const top = Math.max(...eaten.map((week) => week.kcal), target ?? 0);
  const height = (value: number) => (top === 0 ? 0 : (value / top) * (tokens.size.callChartHeight - tokens.space.md)); // room above the target line
  const spoken = [...eaten.map((week) => t('progress.calories.week', { date: shortDate(week.weekOf), kcal: formatNumber(week.kcal) })), ...(targetText === null ? [] : [targetText])].join('. ');
  // Built outside the JSX children (the raw-text guard reads them).
  const bars = weeks.map((week) => {
    const bar = week.kcal === null ? null : <View testID="calorie-bar" style={[styles.bar, { height: height(week.kcal), backgroundColor: color.progress }]} />;
    return (
      <View key={week.weekOf} style={styles.slot}>
        {bar}
      </View>
    );
  });
  const when = latest.weekOf === weeks[weeks.length - 1].weekOf ? t('progress.calories.thisWeek') : shortDate(latest.weekOf);
  const line = target === null ? null : <View testID="calorie-target" style={[styles.target, { bottom: height(target), backgroundColor: color.text }]} />;
  const targetLine = 
    targetText === null ? null : (
      <View style={styles.legend}>
        <View style={[styles.key, { backgroundColor: color.text }]} />
        <Text style={[styles.small, { color: color.textSecondary }]}>{targetText}</Text>
      </View>
    );
  return (
    <ProgressPart testID="section-calories" title={t('progress.calories.title')} aside={when}>
      <Text style={[styles.big, { color: color.text }]}>{kcal(latest.kcal)}</Text>
      <Text style={[styles.small, { color: color.muted }]}>{t('progress.calories.average')}</Text>
      <View testID="calorie-chart" accessible accessibilityRole="image" accessibilityLabel={spoken}>
        <View style={styles.bars}>
          {bars}
          {line}
        </View>
        <View style={[styles.ends, { borderTopColor: color.line }]}>
          <Text style={[styles.day, { color: color.muted }]}>{shortDate(weeks[0].weekOf)}</Text>
          <Text style={[styles.day, { color: color.muted }]}>{shortDate(weeks[weeks.length - 1].weekOf)}</Text>
        </View>
      </View>
      {targetLine}
    </ProgressPart>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  big: { ...tokens.face.display, fontSize: tokens.type.display, fontVariant: ['tabular-nums'] },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: tokens.space.sm, height: tokens.size.callChartHeight },
  slot: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderRadius: tokens.radius.cell },
  target: { position: 'absolute', left: 0, right: 0, height: tokens.border.outline },
  ends: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.xs },
  day: { fontSize: tokens.type.label },
  legend: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  key: { width: tokens.space.md, height: tokens.border.outline },
});
