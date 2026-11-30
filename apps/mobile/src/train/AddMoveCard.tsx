/**
 * The move picked, ready to add (K-1382, ADR-180 #4; direction A "one sheet, three taps", 1.0.2/hareket-ekleme/yon/): no
 * technical question. Its name, what it trains and on what; its sets and reps as the program's pattern starts them, with
 * the reason in one line (the suggestion tint: the app suggests, the user changes it); where it goes in the day; and the way
 * to add it. In a session two buttons say the scope: every time this day comes (the program changes, undone from Edit) or
 * just today. Sıcak defter (ADR-094): petrol only on the action, the coral tint only on the suggestion.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type Placement, type Planned, type RepRange, suggestion } from './addMove';
import { CountStepper } from './CountStepper';
import { workoutParams as P } from './params';
import { subtitleOf } from './pickerSections';
import { exerciseName } from './program';
import { repsText } from './reps';
import type { Move } from './trainData';

export type Choice = { sets: number; reps: RepRange; placement: Placement };
export type Scope = 'every' | 'today';

type Props = {
  move: Move;
  dayName: string;
  /** The day's moves in order: the pattern first, and where the move can follow. */
  day: Planned[];
  /** Every move of the program: the pattern when the day has none of the move's kind. */
  program: Planned[];
  byId: ReadonlyMap<string, Move>;
  /** A session's scope buttons (every time the day comes, just today); a program edit adds to the day only. */
  session: boolean;
  onAdd: (choice: Choice, scope: Scope) => void;
  onBack: () => void;
};

const within = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function AddMoveCard({ move, dayName, day, program, byId, session, onAdd, onBack }: Props) {
  const { color } = useTheme();
  const start = suggestion(move.kind, day, program, byId);
  const [sets, setSets] = useState(start.sets);
  const [reps, setReps] = useState<RepRange>(start.reps);
  const [after, setAfter] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const name = exerciseName(move.id, byId);
  const last = day.at(-1);
  const why = t(`addMove.why.${start.basis}`, { sets: start.sets, reps: repsText(start.reps), kind: t(`addMove.kinds.${move.kind}`) });
  const choice: Choice = { sets, reps, placement: { after } };

  // Each number named over it, as the program editor's: three bare numbers in a row do not say which is the sets.
  const stepper = (label: string, value: number, low: number, high: number, set: (n: number) => void) => (
    <View style={styles.stepped}>
      <Text style={[styles.small, { color: color.textSecondary }]}>{t(label)}</Text>
      <CountStepper label={t(label)} value={String(value)} less={value > low} more={value < high} onStep={(by) => set(within(value + by, low, high))} />
    </View>
  );
  const placeRow = (label: string, on: boolean, pick: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={pick}
      style={({ pressed }) => [styles.place, { borderColor: color.edge }, pressed && styles.dim]}>
      <Icon name={on ? 'checkmark.circle.fill' : 'circle'} tone={on ? 'accent' : 'muted'} />
      <Text style={[styles.text, { color: color.text }]}>{label}</Text>
    </Pressable>
  );
  const others = choosing ? (
    <View style={styles.chips}>
      {day.map((m) => (
        <Chip
          key={m.exerciseId}
          label={exerciseName(m.exerciseId, byId)}
          accessibilityLabel={t('addMove.atEndAfter', { move: exerciseName(m.exerciseId, byId) })}
          selected={after === m.exerciseId}
          touch
          onPress={() => setAfter(m.exerciseId)}
        />
      ))}
    </View>
  ) : null;
  const atEnd = last === undefined ? t('addMove.atEnd') : `${t('addMove.atEnd')} · ${t('addMove.atEndAfter', { move: exerciseName(last.exerciseId, byId) })}`;
  const buttons = session ? (
    <View style={styles.buttons}>
      <Button label={t('addMove.toEvery', { day: dayName })} onPress={() => onAdd(choice, 'every')} />
      <Button label={t('addMove.justToday')} variant="secondary" onPress={() => onAdd(choice, 'today')} />
    </View>
  ) : (
    <Button label={t('addMove.toDay', { day: dayName })} onPress={() => onAdd(choice, 'every')} />
  );

  return (
    <View style={styles.card} testID="add-move-card">
      <View style={[styles.suggest, { backgroundColor: color.tintSuggest }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {name}
        </Text>
        <Text style={[styles.small, { color: color.textSecondary }]}>{subtitleOf(move)}</Text>
        <View style={styles.steppers}>
          {stepper('addMove.sets', sets, 1, P.programMoveSetsMax, setSets)}
          {stepper('addMove.fewest', reps.min, 1, reps.max, (min) => setReps({ ...reps, min }))}
          {stepper('addMove.most', reps.max, reps.min, P.maxReps, (max) => setReps({ ...reps, max }))}
        </View>
        <Text style={[styles.small, { color: color.text }]}>{why}</Text>
      </View>
      {day.length > 0 && (
        <View style={styles.group}>
          <Text style={[styles.label, { color: color.text }]}>{t('addMove.placeTitle')}</Text>
          {placeRow(atEnd, !choosing && after === null, () => {
            setChoosing(false);
            setAfter(null);
          })}
          {placeRow(after === null ? t('addMove.afterPick') : t('addMove.atEndAfter', { move: exerciseName(after, byId) }), choosing, () => setChoosing(true))}
          {others}
        </View>
      )}
      {buttons}
      <Button label={t('addMove.back')} variant="text" size="touch" onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: tokens.space.lg },
  suggest: { gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.card },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  steppers: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  stepped: { flex: 1, minWidth: tokens.size.touch * 2, gap: tokens.space.xs },
  group: { gap: tokens.space.sm },
  label: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  place: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch, borderBottomWidth: tokens.border.hairline },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  buttons: { gap: tokens.space.sm },
  text: { flex: 1, fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  dim: { opacity: tokens.opacity.dim },
});
