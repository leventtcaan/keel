/**
 * One move of the open day on the one screen (K-1283, ADR-099 Ek 2, direction B): its name and how it was read, three
 * steppers for its sets and reps (or one button to fill what the line lacked), its own move's questions, a way up, down,
 * to another day or out. A row with nothing chosen asks which move, with a search of the catalog. A mark says what to look
 * at: a petrol ring for a loose reading, a coral ground for what is missing (never a warning, ADR-094 §1).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { exerciseName } from '@/train/program';
import { findMoves } from '@/train/moves';
import { workoutParams } from '@/train/params';
import { repCount } from '@/train/reps';
import type { Move } from '@/train/trainData';

import { DocumentOwnQuestions } from './DocumentOwnQuestions';
import { type DocumentProgram, type MoveRow, type ProgramDay, moveRow, nameRow, removeRow, setReps, setSets } from './documentProgram';
import { rowInferred, rowMissing } from './documentView';

type Props = {
  row: MoveRow;
  program: DocumentProgram;
  day: ProgramDay;
  catalog: Move[];
  byId: ReadonlyMap<string, Move>;
  onChange: (change: (p: DocumentProgram) => DocumentProgram) => void;
};

export function DocumentMoveRow({ row, program, day, catalog, byId, onChange }: Props) {
  const { color } = useTheme();
  const [moving, setMoving] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const choice = program.moves[row.key]?.value;
  const own = choice?.kind === 'own' ? choice.own : undefined;
  const named = choice === undefined ? undefined : choice.kind === 'own' ? choice.own.name : exerciseName(choice.exerciseId, byId);
  const shown = named ?? t('programDocument.whichMove');
  const missing = rowMissing(program, row);
  const kind = own !== undefined ? own.kind.value : choice?.kind === 'catalog' ? byId.get(choice.exerciseId)?.kind : undefined;
  const sets = row.sets.value;
  const reps = row.reps.value;
  const detail = [
    ...(row.effort
      ? [
          t('programDocument.rir', {
            rir: repCount({ min: row.effort.rirMin, max: row.effort.rirMax }),
          }),
        ]
      : []),
    ...(row.superset !== undefined ? [t('programDocument.superset')] : []),
    ...row.notes,
  ].join(' · ');
  const index = day.rows.findIndex((r) => r.id === row.id);
  const before = day.rows.findLastIndex((r, i) => i < index && r.kind === 'move');
  const after = day.rows.findIndex((r, i) => i > index && r.kind === 'move');
  const others = program.days.filter((d) => d.id !== day.id);
  const fill = () =>
    onChange((p) => {
      const range = workoutParams.programNewMoveReps[kind ?? 'COMPOUND'];
      const withSets = sets === undefined ? setSets(p, row.id, workoutParams.programNewMoveSets) : p;
      return reps === undefined ? setReps(withSets, row.id, { ...range }) : withSets;
    });
  const step = (field: string, label: string, value: number, change: (to: number) => (p: DocumentProgram) => DocumentProgram) => (
    <View style={styles.stepper}>
      <Text style={[styles.small, { color: color.muted }]}>{field}</Text>
      <View style={styles.stepLine}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('programDocument.stepDown', {
            field,
            move: label,
          })}
          onPress={() => onChange(change(value - 1))}
          style={[styles.tap, { backgroundColor: color.raise }]}
        >
          <Text style={[styles.value, { color: color.text }]}>{t('programEditor.less')}</Text>
        </Pressable>
        <Text style={[styles.value, { color: color.text }]}>{value}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('programDocument.stepUp', {
            field,
            move: label,
          })}
          onPress={() => onChange(change(value + 1))}
          style={[styles.tap, { backgroundColor: color.raise }]}
        >
          <Text style={[styles.value, { color: color.text }]}>{t('programEditor.more')}</Text>
        </Pressable>
      </View>
    </View>
  );
  const small = (name: Parameters<typeof Icon>[0]['name'], label: string, disabled: boolean, press: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={press}
      style={[styles.tap, disabled && styles.dim]}
    >
      <Icon name={name} size="small" tone="accent" />
    </Pressable>
  );
  const name =
    choice === undefined ? (
      <Button label={shown} variant="text" size="touch" onPress={() => setQuery(query === null ? '' : null)} />
    ) : (
      <Text style={[styles.name, { color: color.text }]}>{shown}</Text>
    );
  const search =
    query === null ? null : (
      <View style={styles.group}>
        <TextField label={t('programEditor.search')} value={query} onChangeText={setQuery} onSearch={() => undefined} /* live search: the key only closes the keyboard */ autoFocus />
        {findMoves(query, catalog).map((move) => {
          const label = exerciseName(move.id, byId);
          return (
            <Button
              key={move.id}
              label={label}
              variant="text"
              size="touch"
              onPress={() =>
                onChange((p) =>
                  nameRow(p, row.id, label, {
                    kind: 'catalog',
                    exerciseId: move.id,
                  }),
                )
              }
            />
          );
        })}
      </View>
    );
  const fillOrSteppers =
    sets === undefined || reps === undefined ? (
      <Button
        label={t('programDocument.fill')}
        accessibilityLabel={t('programDocument.fillLabel', { move: shown })}
        variant="secondary"
        size="touch"
        onPress={fill}
      />
    ) : (
      <View style={styles.steppers}>
        {step(t('programEditor.sets'), shown, sets, (to) => (p) => setSets(p, row.id, to))}
        {step(t('programEditor.repsMin'), shown, reps.min, (to) => (p) => setReps(p, row.id, { min: to, max: reps.max }))}
        {step(t('programEditor.repsMax'), shown, reps.max, (to) => (p) => setReps(p, row.id, { min: reps.min, max: to }))}
      </View>
    );
  const moveTo =
    others.length === 0 ? null : (
      <Button
        label={t('programDocument.moveTo')}
        accessibilityLabel={t('programDocument.moveToLabel', { move: shown })}
        variant="text"
        size="touch"
        onPress={() => setMoving(!moving)}
      />
    );
  const days = !moving ? null : (
    <View style={styles.line}>
      {others.map((other) => (
        <Button
          key={other.id}
          label={t('programDocument.moveToDay', {
            day: other.name.value ?? '',
          })}
          variant="secondary"
          size="touch"
          onPress={() => {
            setMoving(false);
            onChange((p) => moveRow(p, row.id, other.id, Number.MAX_SAFE_INTEGER));
          }}
        />
      ))}
    </View>
  );
  const readAs = row.read.trim() !== '' && row.read.trim().toLowerCase() !== shown.toLowerCase();
  return (
    <View style={[styles.row, { backgroundColor: missing ? color.tintSuggest : color.surface }]}>
      <View style={styles.line}>
        {rowInferred(program, row) && <View accessible accessibilityLabel={t('programDocument.lookAt')} style={[styles.ring, { borderColor: color.accent }]} />}
        {name}
        {own && <Text style={[styles.small, { color: color.accent }]}>{t('programDocument.ownTag')}</Text>}
      </View>
      {search}
      {readAs && <Text style={[styles.small, { color: color.muted }]}>{t('programDocument.readAs', { name: row.read })}</Text>}
      {detail !== '' && <Text style={[styles.small, { color: color.textSecondary }]}>{detail}</Text>}
      {own && <DocumentOwnQuestions moveKey={row.key} own={own} onChange={onChange} />}
      {fillOrSteppers}
      <View style={styles.line}>
        {small('chevron.up', t('programDocument.moveUpLabel', { move: shown }), before < 0, () => onChange((p) => moveRow(p, row.id, day.id, before)))}
        {small('chevron.down', t('programDocument.moveDownLabel', { move: shown }), after < 0, () => onChange((p) => moveRow(p, row.id, day.id, after)))}
        {moveTo}
        {small('xmark', t('programDocument.removeLabel', { move: shown }), false, () => onChange((p) => removeRow(p, row.id)))}
      </View>
      {days}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: tokens.space.sm,
    borderRadius: tokens.radius.card,
    padding: tokens.space.md,
  },
  group: { gap: tokens.space.sm },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  name: {
    fontSize: tokens.type.body,
    fontWeight: tokens.weight.semibold,
    flexShrink: 1,
  },
  small: { fontSize: tokens.type.bodySmall },
  ring: {
    width: tokens.space.sm,
    height: tokens.space.sm,
    borderRadius: tokens.space.sm / 2,
    borderWidth: tokens.border.outline,
  },
  stepper: { gap: tokens.space.xs },
  // One stepper never breaks between its buttons; the three share the row and wrap as a whole when the row is narrow.
  stepLine: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  steppers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: tokens.space.sm },
  tap: {
    minWidth: tokens.size.touch,
    minHeight: tokens.size.touch,
    borderRadius: tokens.radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
