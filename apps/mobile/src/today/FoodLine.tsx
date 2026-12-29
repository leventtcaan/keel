import { Text } from '@/components/Text';
import { formatNumber } from '@/copy/format';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ProgressBar } from '@/components/ProgressBar';
import { t } from '@/copy';
import { budgetLine, kcalShown } from '@/food/budget';
import { EatenLine } from '@/food/EatenLine';
import { mid, rangeText } from '@/food/single';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { Loaded } from './today';
import { openDetail } from '@/settings/detail';

type Schemas = components['schemas'];

/**
 * The food line on This week (ADR-077 #1, prototype `#home`): what is left of today's food as ONE number, the middle of the
 * server's range (K-409; ADR-090 #5, as the food day screen shows it), the range itself under "Details"; and "Log"; the line opens the day's food (the meals, to correct or delete, ADR-086), "Log" the meal. Without the health data consent, the lock line in its place:
 * "Needs your OK for health data · Allow" (ADR-072 Ek 1, user test 8 Oct), Allow leading to the consent in Settings,
 * where its text is read before it is given. `footer`: the other numbers of today (K-1206), in the same card under the food row. The first week (no call yet): the server works the budget out from the target
 * the plan will start with (K-997, ADR-072 Ek 2), so the same range comes back. One name for the number whether or not a
 * meal is logged, "Food left" (K-1013: it flipped from "Food today" to "Food left" at the first meal, as if the number
 * were two things; the Food page says "Food left today" too). No budget (404): no line.
 */
export function FoodLine({ budget, footer = null }: { budget: Loaded<Schemas['DayBudget']>; footer?: ReactNode }) {
  const { color } = useTheme();
  const [detail, setDetail] = useState(false);
  if (budget.state === 'consent') {
    return (
      <View testID="food-locked" style={[styles.card, styles.line, { backgroundColor: color.surface }]}>
        <SymbolView name="lock.fill" size={tokens.type.body} tintColor={color.muted} />
        <Text style={[styles.text, styles.grow, { color: color.textSecondary }]}>{t('thisWeek.food.locked')}</Text>
        <Button label={t('thisWeek.food.allow')} accessibilityLabel={t('thisWeek.food.allowLabel')} variant="text" size="sm" onPress={() => openDetail('consent')} />
      </View>
    );
  }
  const unit = t('food.budget.kcalUnit');
  const single = (value: number) => t('food.budget.single', { value: formatNumber(value), unit });
  let lead: string;
  let amount: string | null;
  let detailLine: string | null = null;
  if (budget.state === 'ready') {
    const { kcal } = budgetLine(budget.value.left);
    [lead, amount] =
      kcal.kind === 'left'
        ? [t('thisWeek.food.left'), single(kcalShown(kcal))]
        : kcal.kind === 'over'
          ? [t('thisWeek.food.over'), single(kcalShown(kcal))]
          : [t('thisWeek.food.around'), null];
    // A range only where the number is an estimate: nothing eaten yet, the target itself is exact (K-409 review).
    if (kcal.kind !== 'around' && kcal.low !== kcal.high) detailLine = t('thisWeek.food.range', { range: rangeText(kcal, unit) });
  } else {
    return null;
  }
  // Built outside the JSX children (the raw-text guard reads them).
  const info =
    detailLine === null ? null : (
      <Pressable
        testID="food-line-detail"
        accessibilityRole="button"
        accessibilityState={{ expanded: detail }}
        accessibilityLabel={t(detail ? 'thisWeek.food.hideRange' : 'thisWeek.food.showRange')}
        hitSlop={tokens.space.sm}
        onPress={() => setDetail((now) => !now)}
        style={styles.info}>
        <SymbolView name={detail ? 'chevron.up.circle' : 'info.circle'} size={tokens.type.body} tintColor={color.muted} />
      </Pressable>
    );
  // Built outside the JSX children (the raw-text guard reads them). What was eaten of the target, as a bar: the card says how the day is going.
  const eatenKcal = budget.state === 'ready' ? mid(budget.value.eaten.kcal) : 0;
  const targetKcal = budget.state === 'ready' ? budget.value.targetKcal : 0;
  const bar =
    targetKcal > 0 ? (
      <ProgressBar value={eatenKcal / targetKcal} label={t('food.totals.barLabel', { eaten: formatNumber(eatenKcal), target: formatNumber(targetKcal), unit })} />
    ) : null;
  const amountText = amount === null ? null : <Text style={[styles.amount, { color: color.text }]}>{amount}</Text>;
  // What was eaten, as the Food page writes it (K-1412). The target stands once, in the Targets line under the numbers, the one way to
  // change it (ADR-270).
  const split = targetKcal > 0 && eatenKcal > 0 ? <EatenLine testID="food-line-eaten" value={eatenKcal} unit={unit} /> : null;
  return (
    <View testID="food-line" style={[styles.card, { backgroundColor: color.surface }]}>
      <View style={styles.line}>
        {/* The whole left part of the card is the way to Today's food (Evre 7 review §7); no chevron beside Log, which read as a second action (ADR-111 Ek 1 #3). */}
        <Pressable
          testID="food-line-open"
          accessibilityRole="button"
          accessibilityLabel={amount === null ? t('thisWeek.food.lineLabelAround', { lead }) : t('thisWeek.food.lineLabel', { lead, amount })}
          onPress={() => router.navigate('/food')}
          style={({ pressed }) => [styles.grow, styles.open, pressed && styles.dim]}>
          <View style={styles.grow}>
            <Text style={[styles.text, { color: color.textSecondary }]}>{lead}</Text>
            {amountText}
            {bar}
          </View>
        </Pressable>
        {info}
        <Button label={t('thisWeek.food.log')} accessibilityLabel={t('thisWeek.food.logLabel')} variant="secondary" size="touch" onSurface onPress={() => router.push('/meal')} />
      </View>
      {split}
      {detail && detailLine !== null && <Text style={[styles.small, { color: color.textSecondary }]}>{detailLine}</Text>}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.xs },
  // No gutter for the "+" (gezinti, Durak 1: a patch, not a design): it floats over content while scrolling, as iOS's do,
  // and the screen's PLUS_CLEARANCE keeps the last row clear of it at rest.
  line: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  info: { minHeight: tokens.size.touch, minWidth: tokens.size.touch / 2, alignItems: 'center', justifyContent: 'center' },
  small: { fontSize: tokens.type.bodySmall },
  grow: { flex: 1 },
  open: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch, paddingVertical: tokens.space.xs },
  text: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  amount: { ...tokens.face.displayBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  dim: { opacity: tokens.opacity.dim },
});
