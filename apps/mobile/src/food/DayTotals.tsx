import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { AnimatedFill } from '@/motion/AnimatedFill';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { targetsValues } from '@/today/TargetsLine';
import type { Loaded } from '@/today/today';

import { budgetLine, kcalShown } from './budget';
import { mid, rangeText } from './single';
import { useStacked } from './useStacked';

type Schemas = components['schemas'];

type Props = {
  budget: Loaded<Schemas['DayBudget']>;
  targets: Loaded<Schemas['Targets']>;
  /** The day's own totals (GET /v1/days), for a day with no target to measure against. */
  summary?: Schemas['DaySummary'];
  /** One line in Details: what a meal of the user's day is about (the target over the slots they use). */
  hint?: string | null;
  /** Today's protein target when there is no calorie budget yet (K-1459): protein is measured without calories too. */
  proteinTargetG?: number | null;
  /** The shown day is before today (K-1524): a closed day, said as under or over target, never as "left". */
  past?: boolean;
};

/** A phrase cut around its number, so the number can be set large wherever the language puts it. */
function around(phrase: string, value: string): [string, string] {
  const at = phrase.indexOf(value);
  return at < 0 ? [phrase, ''] : [phrase.slice(0, at), phrase.slice(at + value.length)];
}

/**
 * What the day came to (ADR-286, ADR-288; K-1587): the calories left as the page's one big number with the goal beside it, over its bar,
 * what was eaten under the bar, then protein, carbs and fat alike, each eaten over target with its bar. The goal is the one way to change a target
 * here (ADR-270). Single numbers (ADR-090 #5); "Details" opens the ranges they are the middle of (U5), and says that the weekly update
 * does not read the calories logged (ADR-250, still true). A day with no target shows what was eaten.
 */
export function DayTotals({ budget, targets, summary, hint, proteinTargetG = null, past = false }: Props) {
  const { color } = useTheme();
  const [detail, setDetail] = useState(false);
  const stacked = useStacked();
  const ready = budget.state === 'ready' ? budget.value : null;
  const eaten = ready === null ? summary?.eaten : ready.eaten;
  const unit = t('food.budget.kcalUnit');
  const grams = t('food.totals.gramsShort');
  const split = targets.state === 'ready' ? targets.value : null;

  // A day whose budget could not be read, with nothing of its own to show, is not 0 (K-1524): no numbers, one line.
  if (budget.state === 'failed' && summary === undefined) {
    return (
      <Card testID="totals">
        <Text testID="totals-unread" style={[styles.small, { color: color.textSecondary }]}>
          {t('food.totals.unread')}
        </Text>
      </Card>
    );
  }

  const eatenKcal = eaten === undefined ? 0 : mid(eaten.kcal);
  let headline = t('food.totals.eaten', { value: formatNumber(eatenKcal), unit });
  let number: string | null = formatNumber(eatenKcal);
  let caption: string | null = null;
  if (ready !== null) {
    // A range that reaches zero or crosses it is neither "left" nor "past" (budget.ts, U7).
    const { kcal } = budgetLine(ready.left);
    if (kcal.kind === 'around') {
      number = null;
      headline = t(past ? 'food.budget.pastAround' : 'food.budget.around');
    } else {
      number = formatNumber(kcalShown(kcal));
      if (kcal.kind === 'left') headline = t(past ? 'food.totals.past.under' : 'food.totals.left', { value: number, unit });
      else if (past) headline = t('food.totals.past.over', { value: number, unit });
      else {
        caption = t('food.budget.over');
        headline = t('food.budget.single', { value: number, unit });
      }
    }
  }

  const target = ready !== null && ready.targetKcal > 0 ? ready.targetKcal : null;
  // The budget's own; without one yet, Daily targets' (K-1459). 0 is no target.
  const proteinTarget = (ready === null ? proteinTargetG : ready.targetProteinG) || null;
  const proteinMiddle = eaten === undefined ? 0 : (eaten.proteinG.low + eaten.proteinG.high) / 2;
  // Reached on the middle itself, as the week's count reads it (ADR-098); a day half a gram short never reads as done.
  const proteinReached = proteinTarget !== null && proteinMiddle >= proteinTarget;
  const proteinShown = proteinTarget !== null && !proteinReached ? Math.min(Math.round(proteinMiddle), proteinTarget - 1) : Math.round(proteinMiddle);

  const macro = (key: 'protein' | 'carbs' | 'fat', value: number, goal: number | undefined, reached = false) => {
    const phrase = goal === undefined ? t('food.totals.of', { eaten: value, unit: grams }) : t('food.totals.ofTarget', { eaten: value, target: goal, unit: grams });
    const [before, after] = around(phrase, String(value));
    // Built outside the JSX children (the raw-text guard reads them).
    const tick = reached ? <Icon name="checkmark" size="small" tone="doneMark" label={t('food.totals.proteinDone')} testID={`macro-done-${key}`} /> : null;
    const bar =
      goal === undefined || goal <= 0 ? null : (
        <View style={[styles.track, { backgroundColor: color.track, borderColor: color.edge }]}>
          <AnimatedFill testID={`macro-fill-${key}`} percent={(value / goal) * 100} style={[styles.fill, { backgroundColor: color.progress }]} />
        </View>
      );
    return (
      <View key={key} style={!stacked && styles.macro} testID={`macro-${key}`}>
        <Text style={[styles.macroRest, { color: color.muted }]}>
          {before}
          <Text style={[styles.macroValue, { color: color.text }]}>{value}</Text>
          {after}
        </Text>
        <View style={styles.macroName}>
          <Text style={[styles.small, { color: color.muted }]}>{t(`food.totals.${key}`)}</Text>
          {tick}
        </View>
        {bar}
      </View>
    );
  };

  const [before, after] = number === null ? [headline, ''] : around(headline, number);
  const big =
    number === null ? null : (
      <Text testID="headline-number" style={[styles.big, { color: color.text }]}>
        {number}
      </Text>
    );
  // Nothing eaten yet, no "Eaten 0": the number left is the goal itself (ADR-270).
  const eatenLine =
    target === null || eatenKcal <= 0 ? null : (
      <Text testID="kcal-eaten" style={[styles.side, { color: color.muted }]}>
        {t('food.eatenLine.text', { value: formatNumber(eatenKcal), unit })}
      </Text>
    );
  const values = targetsValues({ kcal: target, proteinG: proteinTarget });
  const goal =
    values === null ? null : (
      <Pressable
        testID="goal"
        accessibilityRole="button"
        accessibilityLabel={t('thisWeek.targets.editLabel')}
        accessibilityValue={{ text: values }}
        onPress={() => openDetail('targets', { open: 'calories' })}
        style={({ pressed }) => [styles.goal, pressed && styles.dim]}>
        <Text style={[styles.side, styles.bold, { color: color.accent }]}>{target === null ? t('food.totals.goals') : t('food.totals.goal', { kcal: formatNumber(target) })}</Text>
      </Pressable>
    );
  const kcalBar = target === null ? null : <ProgressBar value={eatenKcal / target} label={t('food.totals.barLabel', { eaten: formatNumber(eatenKcal), target: formatNumber(target), unit })} />;

  const ranges =
    eaten === undefined
      ? [t('food.totals.nothing')]
      : [
          t('food.totals.rangeEaten', {
            kcal: rangeText(eaten.kcal, unit),
            protein: rangeText(eaten.proteinG, grams),
            carbs: rangeText(eaten.carbsG, grams),
            fat: rangeText(eaten.fatG, grams),
          }),
          ...(ready === null ? [] : [t('food.totals.rangeLeft', { kcal: rangeText(ready.left.kcal, unit) })]),
          ...(ready === null || proteinTarget === null ? [] : [t('food.totals.rangeProteinLeft', { protein: rangeText(ready.left.proteinG, grams) })]),
        ];
  const reads =
    proteinTarget === null ? null : (
      <Text testID="totals-reads" style={[styles.small, { color: color.textSecondary }]}>
        {t('food.totals.reads')}
      </Text>
    );
  const detailLines = !detail ? null : (
    <View style={styles.details}>
      <Text style={[styles.small, { color: color.textSecondary }]}>{ranges.join('\n')}</Text>
      {hint != null && <Text style={[styles.small, { color: color.textSecondary }]}>{hint}</Text>}
      {reads}
    </View>
  );
  return (
    <Card testID="totals" key={stacked ? 'stacked' : 'row'}>
      {caption !== null && <Text style={[styles.small, { color: color.muted }]}>{caption}</Text>}
      <View style={styles.top} testID="totals-top">
        <Text testID="headline" accessibilityRole="header" style={[number === null ? styles.words : styles.unit, { color: color.text }]}>
          {before}
          {big}
          {after}
        </Text>
        <View style={styles.beside}>{goal}</View>
      </View>
      {kcalBar}
      {eatenLine}
      <View testID="macros" style={[styles.macros, stacked && styles.stacked]}>
        {macro('protein', proteinShown, proteinTarget ?? undefined, proteinReached)}
        {macro('carbs', eaten === undefined ? 0 : mid(eaten.carbsG), split?.carbsG)}
        {macro('fat', eaten === undefined ? 0 : mid(eaten.fatG), split?.fatG)}
      </View>
      <Pressable testID="totals-detail" accessibilityRole="button" accessibilityState={{ expanded: detail }} onPress={() => setDetail((now) => !now)} style={styles.detailsRow}>
        <Text style={[styles.small, { color: color.accent }]}>{t(detail ? 'meal.item.detailHide' : 'meal.item.detail')}</Text>
      </Pressable>
      {detailLines}
    </Card>
  );
}

const styles = StyleSheet.create({
  // The number and what is beside it share a line while they fit; a longer language or larger text puts the goal under it.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: tokens.space.xs },
  big: { ...tokens.face.displayBold, fontSize: tokens.type.dayNumber, fontVariant: ['tabular-nums'] },
  unit: { flexShrink: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  words: { ...tokens.face.display, flexShrink: 1, fontSize: tokens.type.heading },
  beside: { marginLeft: 'auto', alignItems: 'flex-end' },
  side: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  bold: { fontWeight: tokens.weight.semibold },
  goal: { minHeight: tokens.size.touch, minWidth: tokens.size.touch, alignItems: 'flex-end', justifyContent: 'center' },
  dim: { opacity: tokens.opacity.dim },
  macros: { flexDirection: 'row', gap: tokens.space.md, marginTop: tokens.space.xs },
  // The largest text sizes: one macro under the other, never a digit per line (K-1341).
  stacked: { flexDirection: 'column' },
  macro: { flex: 1, minWidth: 0 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, marginBottom: tokens.space.xs },
  macroValue: { ...tokens.face.displayBold, fontSize: tokens.type.displaySmall },
  macroRest: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  // The outline tells the bar's extent, as the calorie bar's between them (ProgressBar): the track's own fill is all but lost on the card.
  track: { height: tokens.size.track, borderRadius: tokens.radius.track, borderWidth: tokens.border.hairline, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: tokens.radius.track },
  small: { fontSize: tokens.type.bodySmall },
  details: { gap: tokens.space.sm },
  detailsRow: { minHeight: tokens.size.touch, justifyContent: 'center' },
});
