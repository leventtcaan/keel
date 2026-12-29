import { router } from 'expo-router';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { budgetLine, kcalShown } from '@/food/budget';
import { mid } from '@/food/single';
import { AnimatedFill } from '@/motion/AnimatedFill';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { FoodLine } from './FoodLine';
import type { Loaded } from './today';

type Schemas = components['schemas'];

/**
 * Today's food (ADR-286, ADR-288): the calories left as the one big number, the bar, the three macros, and Log food. Every number is the
 * server's (the middle of its range, ADR-090 #5; the range is on the Food page). Without the health data consent the lock line stands here
 * instead; with no budget to read, only the way to log.
 */
export function TodayFood({ budget, targets }: { budget: Loaded<Schemas['DayBudget']>; targets: Loaded<Schemas['Targets']> }) {
  const { color } = useTheme();
  const stacked = useWindowDimensions().fontScale >= tokens.size.setStackedFrom;
  if (budget.state === 'consent') return <FoodLine budget={budget} />;
  const log = <Button label={t('thisWeek.food.logFood')} accessibilityLabel={t('thisWeek.food.logLabel')} size="touch" onPress={() => router.push('/meal')} />;
  if (budget.state !== 'ready') return <Card testID="food-line">{log}</Card>;

  const { left, eaten, targetKcal, targetProteinG } = budget.value;
  const { kcal } = budgetLine(left);
  const amount = kcal.kind === 'around' ? null : formatNumber(kcalShown(kcal));
  const words = kcal.kind === 'around' ? t('thisWeek.food.around') : t(kcal.kind === 'left' ? 'thisWeek.food.kcalLeft' : 'thisWeek.food.kcalOver');
  const number = amount === null ? null : <Text style={[styles.amount, { color: color.text }]}>{amount}</Text>;
  const unit = t('food.budget.kcalUnit');
  const eatenKcal = mid(eaten.kcal);
  const bar =
    targetKcal > 0 ? <ProgressBar value={eatenKcal / targetKcal} label={t('food.totals.barLabel', { eaten: formatNumber(eatenKcal), target: formatNumber(targetKcal), unit })} /> : null;

  const split = targets.state === 'ready' ? targets.value : null;
  const grams = t('food.totals.gramsShort');
  const macro = (key: 'protein' | 'carbs' | 'fat', value: number, goal: number | undefined) => {
    const known = goal !== undefined && goal > 0;
    const phrase = known ? t('food.totals.ofTarget', { eaten: value, target: goal, unit: grams }) : t('food.totals.of', { eaten: value, unit: grams });
    const fill = known ? (
      <View style={[styles.track, { backgroundColor: color.track }]}>
        <AnimatedFill testID={`today-fill-${key}`} percent={(value / goal) * 100} style={[styles.fill, { backgroundColor: color.progress }]} />
      </View>
    ) : null;
    return (
      <View key={key} testID={`today-${key}`} style={stacked ? null : styles.macro}>
        <Text style={[styles.grams, { color: color.text }]}>{phrase}</Text>
        <Text style={[styles.name, { color: color.muted }]}>{t(`food.totals.${key}`)}</Text>
        {fill}
      </View>
    );
  };
  return (
    <Card testID="food-line">
      <View style={styles.top}>
        <Pressable
          testID="food-line-open"
          accessibilityRole="button"
          accessibilityLabel={amount === null ? t('thisWeek.food.lineLabelAround', { lead: words }) : t('thisWeek.food.lineLabel', { lead: amount, amount: words })}
          onPress={() => router.navigate('/food')}
          style={({ pressed }) => [styles.left, pressed && styles.dim]}>
          {number}
          <Text style={[styles.words, { color: color.text }]}>{words}</Text>
        </Pressable>
        <View>{log}</View>
      </View>
      {bar}
      <View style={stacked ? styles.column : styles.row}>
        {macro('protein', mid(eaten.proteinG), targetProteinG)}
        {macro('carbs', mid(eaten.carbsG), split?.carbsG)}
        {macro('fat', mid(eaten.fatG), split?.fatG)}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  left: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', flexShrink: 1, gap: tokens.space.sm, minHeight: tokens.size.touch },
  amount: { ...tokens.face.displayBold, fontSize: tokens.type.dayNumber, fontVariant: ['tabular-nums'] },
  words: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  row: { flexDirection: 'row', gap: tokens.space.md },
  column: { gap: tokens.space.sm },
  macro: { flex: 1, minWidth: 0 },
  grams: { ...tokens.face.displaySemiBold, fontSize: tokens.type.body, fontVariant: ['tabular-nums'] },
  name: { fontSize: tokens.type.bodySmall },
  track: { height: tokens.size.track / 2, borderRadius: tokens.radius.track, overflow: 'hidden', marginTop: tokens.space.xs },
  fill: { height: '100%', borderRadius: tokens.radius.track },
  dim: { opacity: tokens.opacity.dim },
});
