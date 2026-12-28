import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatDecimal, formatPlain } from '@/copy/format';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { exerciseName } from '@/train/program';

/** An example day, not anyone's: the numbers of the picture chosen for the welcome (prototip/gorsel-yon/demir/karsilama). */
const MOVE = 'bench_press';
const LOAD = { METRIC: { now: 62.5, last: 60 }, IMPERIAL: { now: 140, last: 135 } } as const;
const SETS = [{ reps: 9, done: true }, { reps: 8, done: true }, { reps: 8, done: false }] as const;
const LAST_REPS = 10;
const KCAL_LEFT = 929;
const KCAL_SHARE = 0.55;
const MACROS = [
  { name: 'protein', eaten: 84, target: 160 },
  { name: 'carbs', eaten: 131, target: 195 },
  { name: 'fat', eaten: 29, target: 70 },
] as const;

/**
 * The welcome's picture (K-1588): the app's own two screens in a phone, the set table with two sets done and the calories left. One
 * image to a screen reader, with its own words; its text keeps the picture's size, as a picture does.
 */
export function SampleDay() {
  const { color } = useTheme();
  const units = useUnits();
  const load = LOAD[units];
  const words = (text: string, style: object, ink: string = color.text) => (
    <Text allowFontScaling={false} style={[style, { color: ink }]}>
      {text}
    </Text>
  );
  const cell = (key: string, style: object, ground: string, content: ReactNode) => (
    <View key={key} style={[styles.cell, style, { backgroundColor: ground }]}>
      {content}
    </View>
  );
  const bar = (share: number, style: object) => (
    <View style={[styles.track, style, { backgroundColor: color.track }]}>
      <View style={[styles.fill, { width: `${Math.round(share * 100)}%`, backgroundColor: color.progress }]} />
    </View>
  );
  const heads = [
    { key: 'set', style: styles.set, text: t('workout.head.setName') },
    { key: 'previous', style: styles.previous, text: t('workout.previous') },
    { key: 'load', style: styles.load, text: t(units === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit') },
    { key: 'reps', style: styles.reps, text: t('workout.repsLabel') },
    { key: 'tick', style: styles.tick, text: '' },
  ].map(({ key, style, text }) => (
    <View key={key} style={style}>
      {words(text, styles.head, color.muted)}
    </View>
  ));
  const rows = SETS.map(({ reps, done }, i) => {
    const quiet = done ? color.done : color.raise;
    const box = done ? color.done : color.text;
    const ink = done ? color.onDone : color.background;
    const last = t('start.sample.set', { load: formatDecimal(load.last, 1), reps: LAST_REPS });
    return (
      <View key={i} style={styles.row}>
        {cell('set', styles.set, quiet, words(String(i + 1), styles.small, done ? color.onDone : color.text))}
        {cell('previous', styles.previous, quiet, words(last, styles.small, done ? color.onDone : color.muted))}
        {cell('load', styles.load, box, words(formatDecimal(load.now, 1), styles.number, ink))}
        {cell('reps', styles.reps, box, words(String(reps), styles.number, ink))}
        {cell('tick', styles.tick, done ? color.doneMark : color.cta, <Icon name="checkmark" size="small" tone={done ? 'onDoneMark' : 'onCta'} />)}
      </View>
    );
  });
  const macros = MACROS.map(({ name, eaten, target }) => (
    <View key={name} style={styles.macro}>
      <View style={styles.amount}>
        {words(String(eaten), styles.eaten)}
        {words(t('start.sample.of', { target }), styles.target, color.muted)}
      </View>
      {words(t(`food.budget.${name}`), styles.target, color.muted)}
      {bar(eaten / target, styles.thin)}
    </View>
  ));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('start.sample.label', { move: exerciseName(MOVE), kcal: KCAL_LEFT })}
      style={[styles.phone, { borderColor: color.text, backgroundColor: color.background }]}>
      <View style={[styles.block, { backgroundColor: color.surface }]}>
        {words(exerciseName(MOVE), styles.move)}
        <View style={styles.row}>{heads}</View>
        {rows}
      </View>
      <View style={[styles.block, styles.card, { backgroundColor: color.surface }]}>
        <View style={styles.amount}>
          {words(formatPlain(KCAL_LEFT), styles.kcal)}
          {words(t('start.sample.kcalLeft'), styles.unit)}
        </View>
        {bar(KCAL_SHARE, styles.thick)}
        <View style={styles.macros}>{macros}</View>
      </View>
    </View>
  );
}

/** The drawn phone's corner. */
const PHONE_CORNER = 40;
const styles = StyleSheet.create({
  phone: { borderWidth: tokens.space.sm, borderBottomWidth: 0, borderTopLeftRadius: PHONE_CORNER, borderTopRightRadius: PHONE_CORNER, paddingTop: tokens.space.xl, gap: tokens.space.sm },
  block: { padding: tokens.space.sm, gap: tokens.size.setGap },
  card: { marginHorizontal: tokens.space.sm, borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  move: { ...tokens.face.display, fontSize: tokens.type.displaySmall },
  row: { flexDirection: 'row', gap: tokens.size.setGap },
  cell: { minHeight: tokens.size.control, borderRadius: tokens.radius.cell, alignItems: 'center', justifyContent: 'center' },
  set: { width: tokens.space.xl },
  previous: { flex: 6 },
  load: { flex: 5 },
  reps: { flex: 4 },
  tick: { width: tokens.size.touch },
  head: { fontSize: tokens.type.min, fontWeight: tokens.weight.semibold, textAlign: 'center' },
  small: { ...tokens.face.displaySemiBold, fontSize: tokens.type.body },
  number: { ...tokens.face.display, fontSize: tokens.type.decisionTitle },
  amount: { flexDirection: 'row', alignItems: 'baseline', gap: tokens.space.xs },
  kcal: { ...tokens.face.display, fontSize: tokens.type.display },
  unit: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  eaten: { ...tokens.face.display, fontSize: tokens.type.body },
  target: { fontSize: tokens.type.min },
  macros: { flexDirection: 'row', gap: tokens.space.md },
  macro: { flex: 1, gap: tokens.space.xs },
  track: { overflow: 'hidden', borderRadius: tokens.radius.track },
  thick: { height: tokens.space.sm },
  thin: { height: tokens.space.xs },
  fill: { height: '100%' },
});
