import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatDecimal } from '@/copy/format';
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
  const heads = [
    { style: styles.set, text: t('workout.head.setName') },
    { style: styles.previous, text: t('workout.previous') },
    { style: styles.load, text: t(units === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit') },
    { style: styles.reps, text: t('workout.repsLabel') },
  ];
  const last = t('start.sample.set', { load: formatDecimal(load.last, 1), reps: LAST_REPS });
  const rows = SETS.map(({ reps, done }, i) => ({
    set: i + 1,
    reps,
    quiet: { backgroundColor: done ? color.done : color.raise },
    box: { backgroundColor: done ? color.done : color.text },
    ink: { color: done ? color.onDone : color.background },
    small: { color: done ? color.onDone : color.text },
    before: { color: done ? color.onDone : color.muted },
    tick: { backgroundColor: done ? color.doneMark : color.cta },
    tone: done ? ('onDoneMark' as const) : ('onCta' as const),
  }));
  const filled = (share: number) => ({ width: `${Math.round(share * 100)}%` as const, backgroundColor: color.progress });
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('start.sample.label', { move: exerciseName(MOVE), kcal: KCAL_LEFT })}
      style={[styles.phone, { borderColor: color.text, backgroundColor: color.background }]}>
      <View style={[styles.block, { backgroundColor: color.surface }]}>
        <Text allowFontScaling={false} style={[styles.move, { color: color.text }]}>{exerciseName(MOVE)}</Text>
        <View style={styles.row}>
          {heads.map(({ style, text }) => (
            <View key={text} style={style}>
              <Text allowFontScaling={false} style={[styles.head, { color: color.muted }]}>{text}</Text>
            </View>
          ))}
          <View style={styles.tick} />
        </View>
        {rows.map((row) => (
          <View key={row.set} style={styles.row}>
            <View style={[styles.cell, styles.set, row.quiet]}>
              <Text allowFontScaling={false} style={[styles.small, row.small]}>{row.set}</Text>
            </View>
            <View style={[styles.cell, styles.previous, row.quiet]}>
              <Text allowFontScaling={false} style={[styles.small, row.before]}>{last}</Text>
            </View>
            <View style={[styles.cell, styles.load, row.box]}>
              <Text allowFontScaling={false} style={[styles.number, row.ink]}>{formatDecimal(load.now, 1)}</Text>
            </View>
            <View style={[styles.cell, styles.reps, row.box]}>
              <Text allowFontScaling={false} style={[styles.number, row.ink]}>{row.reps}</Text>
            </View>
            <View style={[styles.cell, styles.tick, row.tick]}>
              <Icon name="checkmark" size="small" tone={row.tone} />
            </View>
          </View>
        ))}
      </View>
      <View style={[styles.block, styles.card, { backgroundColor: color.surface }]}>
        <View style={styles.amount}>
          <Text allowFontScaling={false} style={[styles.kcal, { color: color.text }]}>{KCAL_LEFT}</Text>
          <Text allowFontScaling={false} style={[styles.unit, { color: color.text }]}>{t('start.sample.kcalLeft')}</Text>
        </View>
        <View style={[styles.track, styles.thick, { backgroundColor: color.track }]}>
          <View style={[styles.fill, filled(KCAL_SHARE)]} />
        </View>
        <View style={styles.macros}>
          {MACROS.map(({ name, eaten, target }) => (
            <View key={name} style={styles.macro}>
              <View style={styles.amount}>
                <Text allowFontScaling={false} style={[styles.eaten, { color: color.text }]}>{eaten}</Text>
                <Text allowFontScaling={false} style={[styles.target, { color: color.muted }]}>{t('start.sample.of', { target })}</Text>
              </View>
              <Text allowFontScaling={false} style={[styles.target, { color: color.muted }]}>{t(`food.totals.${name}`)}</Text>
              <View style={[styles.track, styles.thin, { backgroundColor: color.track }]}>
                <View style={[styles.fill, filled(eaten / target)]} />
              </View>
            </View>
          ))}
        </View>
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
