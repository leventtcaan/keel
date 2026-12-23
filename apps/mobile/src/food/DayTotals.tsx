import { Text } from '@/components/Text';
import { formatNumber } from '@/copy/format';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import { ProgressBar } from '@/components/ProgressBar';
import { AnimatedFill } from '@/motion/AnimatedFill';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { Loaded } from '@/today/today';

import { budgetLine } from './budget';
import { TargetsLine } from '@/today/TargetsLine';

import { EatenLine } from './EatenLine';
import { useStacked } from './useStacked';
import { mid, rangeText } from './single';

type Schemas = components['schemas'];

type Props = {
  budget: Loaded<Schemas['DayBudget']>;
  targets: Loaded<Schemas['Targets']>;
  /** The day's own totals (GET /v1/days), for a day with no target to measure against. */
  summary?: Schemas['DaySummary'];
  /** One line under the numbers, small: what a meal of the user's day is about (the target over the slots they use). */
  hint?: string | null;
  /** Today's protein target when there is no budget yet (K-1459): protein leads without calories too. */
  proteinTargetG?: number | null;
  /** The shown day is before today (K-1524): a closed day, said as under or over target, never as "left". */
  past?: boolean;
};

/**
 * What the day came to, as single numbers (ADR-090 #5, K-1063). Protein leads where it has a target (K-1451, ADR-250): the call reads
 * protein days and the scale, never the calories logged, so the one number asked of the day is protein; one line under the card says so.
 * Then the calories left. Each of the two says what is left, its bar and what was eaten (K-1412); the targets stand once, in the
 * Targets line at the foot of the card, the one way to change them (ADR-270, ADR-110 #2). Carbs and fat as eaten over target, where a
 * target exists. A day with no target shows what was eaten. "Details" opens the ranges the numbers are the
 * middle of (U5). Past days read the same way; the target is the one in force.
 */
export function DayTotals({ budget, targets, summary, hint, proteinTargetG = null, past = false }: Props) {
  const { color } = useTheme();
  const [detail, setDetail] = useState(false);
  const stacked = useStacked();
  const targetKnown = budget.state === 'ready';
  const eaten = targetKnown ? budget.value.eaten : summary?.eaten;
  const unit = t('food.budget.kcalUnit');
  const grams = t('food.totals.gramsShort');
  const split = targets.state === 'ready' ? targets.value : null;

  // A day whose budget could not be read, with nothing of its own to show, is not 0 (K-1524): no numbers, one line.
  const unread = budget.state === 'failed' && summary === undefined;
  let headline: string;
  let caption: string | null = null;
  if (targetKnown) {
    // The same three states as before (budget.ts): a range that reaches zero or crosses it is neither "left" nor "past" (U7).
    const { kcal } = budgetLine(budget.value.left);
    if (kcal.kind === 'left') headline = t(past ? 'food.totals.past.under' : 'food.totals.left', { value: formatNumber(mid(kcal)), unit });
    else if (kcal.kind === 'over') {
      if (past) headline = t('food.totals.past.over', { value: formatNumber(mid(kcal)), unit });
      else {
        caption = t('food.budget.over');
        headline = t('food.budget.single', { value: formatNumber(mid(kcal)), unit });
      }
    } else headline = t(past ? 'food.budget.pastAround' : 'food.budget.around');
  } else {
    headline = t('food.totals.eaten', { value: formatNumber(eaten === undefined ? 0 : mid(eaten.kcal)), unit });
  }

  // Each macro by its name, "eaten / target g", and a coral bar where a target exists: how far the day came is progress (ADR-094 §1, Ek 5 #3).
  const macro = (key: 'protein' | 'carbs' | 'fat', value: number | undefined, target: number | undefined) => {
    const share = target === undefined || target <= 0 ? null : ((value ?? 0) / target) * 100;
    // Built outside the JSX children (the raw-text guard reads them).
    const bar =
      share === null ? null : (
        <View style={[styles.track, { backgroundColor: color.track, borderColor: color.edge }]}>
          <AnimatedFill testID={`macro-fill-${key}`} percent={share} style={[styles.fill, { backgroundColor: color.progress }]} />
        </View>
      );
    return (
      <View key={key} style={styles.macro} testID={`macro-${key}`}>
        <Text style={[styles.macroLabel, { color: color.muted }]}>{t(`food.totals.${key}`)}</Text>
        <Text style={[styles.macroValue, { color: color.text }]}>
          {target === undefined ? t('food.totals.of', { eaten: value ?? 0, unit: grams }) : t('food.totals.ofTarget', { eaten: value ?? 0, target, unit: grams })}
        </Text>
        {bar}
      </View>
    );
  };
  // Protein first (ADR-250): what is left of its target, or done; the macros row then holds carbs and fat.
  // The budget's target; without a budget yet, Daily targets' own (K-1459): protein does not wait for a calorie number.
  const ownProtein = proteinTargetG !== null && proteinTargetG > 0 ? proteinTargetG : null;
  const proteinTarget = targetKnown ? (budget.value.targetProteinG > 0 ? budget.value.targetProteinG : null) : ownProtein;
  const proteinEaten = eaten === undefined ? 0 : mid(eaten.proteinG);
  // Reached on the middle itself, as the week's count reads it (WeekTallies, ADR-098); only the number shown is rounded, up, so a day
  // half a gram short never reads as done.
  const proteinMiddle = eaten === undefined ? 0 : (eaten.proteinG.low + eaten.proteinG.high) / 2;
  const proteinReached = proteinTarget !== null && proteinMiddle >= proteinTarget;
  const proteinLeft = proteinTarget === null || proteinReached ? 0 : Math.ceil(proteinTarget - proteinMiddle);
  // What was eaten under the bar (K-1412), none at nothing eaten (ADR-270); built outside the JSX children (the raw-text guard reads them).
  const proteinEatenLine = proteinEaten > 0 ? <EatenLine testID="protein-eaten" value={Math.round(proteinEaten)} unit={grams} /> : null;
  const proteinLead =
    proteinTarget === null ? null : (
      <View testID="protein-lead" style={styles.lead}>
        <Text accessibilityRole="header" style={[styles.big, { color: color.text }]}>
          {proteinReached ? t('food.totals.proteinDone') : t(past ? 'food.totals.past.proteinUnder' : 'food.totals.proteinLeft', { value: formatNumber(proteinLeft), unit: grams })}
        </Text>
        <View
          accessible
          accessibilityLabel={t('food.totals.proteinBar', { eaten: formatNumber(Math.round(proteinEaten)), target: formatNumber(proteinTarget), unit: grams })}
          style={[styles.track, { backgroundColor: color.track, borderColor: color.edge }]}
        >
          <AnimatedFill testID="macro-fill-protein" percent={(proteinEaten / proteinTarget) * 100} style={[styles.fill, { backgroundColor: color.progress }]} />
        </View>
        {proteinEatenLine}
      </View>
    );
  // What the call reads, said once under the numbers (ADR-250); built outside the JSX children (the raw-text guard reads them).
  const readsLine =
    proteinLead === null ? null : (
      <Text testID="totals-reads" style={[styles.small, { color: color.muted }]}>
        {t('food.totals.reads')}
      </Text>
    );
  const target = targetKnown ? budget.value.targetKcal : undefined;
  const eatenKcal = eaten === undefined ? 0 : mid(eaten.kcal);
  const kcalBar =
    target === undefined || target <= 0 ? null : <ProgressBar value={eatenKcal / target} label={t('food.totals.barLabel', { eaten: formatNumber(eatenKcal), target: formatNumber(target), unit })} />;
  // What was eaten, under the bar (K-1412); nothing eaten yet, no "Eaten 0": the number left is the target itself (ADR-270).
  const kcalEaten = target === undefined || target <= 0 || eatenKcal <= 0 ? null : <EatenLine testID="kcal-eaten" value={eatenKcal} unit={unit} />;
  // The targets in force, once, and the one way to change them (ADR-270): Daily targets, opened on Calories (K-1412).
  const targetsLine = <TargetsLine kcal={target ?? null} proteinG={proteinTarget} open="calories" />;
  const rangeLines =
    eaten === undefined
      ? t('food.totals.nothing')
      : [
          t('food.totals.rangeEaten', {
            kcal: rangeText(eaten.kcal, unit),
            protein: rangeText(eaten.proteinG, grams),
            carbs: rangeText(eaten.carbsG, grams),
            fat: rangeText(eaten.fatG, grams),
          }),
          ...(targetKnown ? [t('food.totals.rangeLeft', { kcal: rangeText(budget.value.left.kcal, unit) })] : []),
          ...(proteinTarget !== null && targetKnown ? [t('food.totals.rangeProteinLeft', { protein: rangeText(budget.value.left.proteinG, grams) })] : []),
        ].join('\n');
  if (unread) {
    return (
      <Card testID="totals">
        <Text testID="totals-unread" style={[styles.small, { color: color.textSecondary }]}>
          {t('food.totals.unread')}
        </Text>
      </Card>
    );
  }
  return (
    <Card testID="totals" key={stacked ? 'stacked' : 'row'}>
      {proteinLead}
      {caption !== null && <Text style={[styles.small, { color: color.muted }]}>{caption}</Text>}
      <Text
        testID="headline"
        {...(proteinLead === null ? { accessibilityRole: 'header' as const } : {})}
        style={[proteinLead === null ? styles.big : styles.second, { color: color.text }]}
      >
        {headline}
      </Text>
      {kcalBar}
      {kcalEaten}
      <View testID="macros" style={[styles.macros, stacked && styles.stacked]}>
        {proteinLead === null && macro('protein', eaten === undefined ? 0 : mid(eaten.proteinG), targetKnown ? budget.value.targetProteinG : undefined)}
        {macro('carbs', eaten === undefined ? 0 : mid(eaten.carbsG), split?.carbsG)}
        {macro('fat', eaten === undefined ? 0 : mid(eaten.fatG), split?.fatG)}
      </View>
      {hint != null && <Text style={[styles.small, { color: color.muted }]}>{hint}</Text>}
      <Pressable testID="totals-detail" accessibilityRole="button" accessibilityState={{ expanded: detail }} onPress={() => setDetail((now) => !now)} style={styles.detailsRow}>
        <Text style={[styles.small, { color: color.accent }]}>{t(detail ? 'meal.item.detailHide' : 'meal.item.detail')}</Text>
      </Pressable>
      {detail && <Text style={[styles.small, { color: color.textSecondary }]}>{rangeLines}</Text>}
      {targetsLine}
      {readsLine}
    </Card>
  );
}

const styles = StyleSheet.create({
  big: { ...tokens.face.displayBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  // The calories under protein's lead: a number still, one step down (ADR-250).
  second: { ...tokens.face.displayBold, fontSize: tokens.type.body, fontVariant: ['tabular-nums'], marginTop: tokens.space.sm },
  lead: { gap: tokens.space.xs },
  macros: { flexDirection: 'row', gap: tokens.space.md },
  // The largest text sizes: one macro under the other, never a digit per line (K-1341).
  stacked: { flexDirection: 'column' },
  macro: { flex: 1, gap: 2 },
  // The outline tells the bar's extent, as the calorie bar's between them (ProgressBar): the track's own fill is all but lost on the card.
  track: { height: tokens.size.track, borderRadius: tokens.radius.track, borderWidth: tokens.border.hairline, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.track },
  macroLabel: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  macroValue: { fontSize: tokens.type.body, fontVariant: ['tabular-nums'] },
  small: { fontSize: tokens.type.bodySmall },
  detailsRow: { minHeight: tokens.size.touch / 2, justifyContent: 'center' },
});
