import { type ReactNode, useEffect, useRef } from 'react';
import { type AccessibilityActionEvent, type LayoutChangeEvent, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text, TextInput } from '@/components/Text';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { decimalMark, formatDecimal } from '@/copy/format';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { type UnitSystem, loadInputDecimals, loadValue } from '@/units/units';

import type { Entry } from './boxEntry';
import { workoutParams } from './params';
import { restText, rirChoice, setText } from './session';
import type { ExercisePlan, SetRow } from './workout';

type Schemas = components['schemas'];
export type Field = 'load' | 'reps';
/** The box being typed in: its row and which number. */
export type OpenBox = { row: number; field: Field };

type Props = {
  /**
   * The move's name when it is not the one under way: its table stands on the same page (ADR-288 §3), its cells say whose they are, and
   * none of its rows is lit. Its first set to do can be ticked all the same.
   */
  of?: string;
  plan: ExercisePlan;
  move: Schemas['Exercise'];
  /** What the boxes of a row still to do hold: its suggestion, or what the person typed. */
  entryOf: (row: number) => Entry;
  onChange: (row: number, change: Partial<Entry>) => void;
  /** One step of a box, down or up: VoiceOver's swipe on it, the same as the pad's minus and plus. */
  onStep: (box: OpenBox, direction: 1 | -1) => void;
  /** The tick of the set to do now: it is saved as the boxes stand. */
  onLog: () => void;
  /** A set done tapped, to correct or delete it (K-972); its number (and side) as shown. */
  onEdit: (set: Schemas['NewSet'], number: string) => void;
  /** One more row; null where the move takes none. */
  onAddSet: (() => void) | null;
  box: OpenBox | null;
  onBox: (box: OpenBox) => void;
  busy: boolean;
  /** Where a row still to do stands in the table, as it changes: the screen keeps the one in use in view. */
  onRowLayout?: (row: number, event: LayoutChangeEvent) => void;
  /** Under the row of the set to do now: reps left, a note, what went wrong. */
  children?: ReactNode;
};

/** A box's text: a load the phone set in the language's own mark, what the person typed as typed. */
export function boxText(entry: Entry, field: Field, units: UnitSystem): string {
  if (field === 'reps') return entry.reps;
  return entry.loadKg === null ? entry.load : formatDecimal(loadValue(entry.loadKg, units), loadInputDecimals);
}

/** The set of last time in its narrow cell: "60 × 10" (the unit is the column's), a bodyweight set its reps alone. */
function previousText(last: NonNullable<SetRow['last']>, move: Schemas['Exercise'], units: UnitSystem): string {
  if (move.load === 'BODYWEIGHT') return String(last.reps);
  return t('workout.set', { load: formatDecimal(loadValue(last.loadKg, units), loadInputDecimals), reps: last.reps });
}

/** What a box takes: whole digits and at most one decimal mark; anything else typed or pasted leaves it as it was. */
const NUMBER = /^\d{0,4}([.,]\d*)?$/;
const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

/**
 * A move's sets as one table (ADR-288, K-1585): the set, last time's beside it, the weight, the reps and the tick on one row, filled in,
 * so a set done as planned is one tap. A set done is green with its tick and a tap corrects it; the one to do now has its numbers
 * inverted and an orange tick; one to come has an empty box, never a grey tick that reads as done. The boxes are text fields with the
 * phone's own keyboard kept down: the workout's pad types into them (Keypad), and a screen reader or a hardware keyboard still can.
 */
export function SetGrid({ of, plan, move, entryOf, onChange, onStep, onLog, onEdit, onAddSet, box, onBox, busy, onRowLayout, children }: Props) {
  const { color } = useTheme();
  const units = useUnits();
  // Larger Text: past this size five cells no longer fit one line, so the weight and the reps go under the set, each half as wide.
  const whose = (said: string) => (of === undefined ? said : t('workout.ofMove', { said, name: of }));
  const stacked = useWindowDimensions().fontScale > tokens.size.setStackedFrom;
  const inputs = useRef(new Map<string, TextInput | null>());
  // The pad's Next moves the box: the field it moves to takes the cursor.
  const wanted = box === null ? null : `${box.row}-${box.field}`;
  useEffect(() => {
    if (wanted !== null) inputs.current.get(wanted)?.focus();
  }, [wanted]);
  const sides = move.unilateral ? 2 : 1;
  const unit = t(units === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit');
  const weighed = move.load !== 'BODYWEIGHT';
  const added = move.load === 'BODYWEIGHT_PLUS_EXTERNAL';
  const loadLabel = t(added ? 'workout.addedLabel' : 'workout.loadLabel', { unit });
  const loadHead = added ? t('workout.head.added', { unit }) : unit;
  const setWidth = stacked ? styles.setCellGrown : move.unilateral ? styles.setCellSided : styles.setCell;

  // Built outside the JSX, as everywhere here (the raw-text guard reads what is inside it).
  const loadName = weighed ? <Text style={[styles.head, stacked ? styles.half : styles.loadCell, { color: color.muted }]}>{loadHead}</Text> : null;
  const repsName = <Text style={[styles.head, stacked ? styles.half : styles.repsCell, { color: color.muted }]}>{t('workout.repsLabel')}</Text>;
  const names = stacked ? null : (
    <>
      {loadName}
      {repsName}
    </>
  );
  const head = (
    // Each cell says its own column, so the line of names is the eye's only.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      <Text style={[styles.head, setWidth, { color: color.muted }]}>{t('workout.head.setName')}</Text>
      <Text style={[styles.head, styles.previousCell, { color: color.muted }]}>{t('workout.previous')}</Text>
      {names}
      <View style={styles.tickCell} />
    </View>
  );

  /** One set: its five cells on one line, or, stacked, the two numbers on a line of their own under their names. */
  const line = (lead: ReactNode, numbers: ReactNode, tick: ReactNode) =>
    stacked ? (
      <View style={styles.grid}>
        <View style={styles.row}>
          {lead}
          {tick}
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
          {loadName}
          {repsName}
        </View>
        <View style={styles.row}>{numbers}</View>
      </View>
    ) : (
      <View style={styles.row}>
        {lead}
        {numbers}
        {tick}
      </View>
    );

  const previous = (row: SetRow) => (row.last === null ? '-' : previousText(row.last, move, units));

  const doneRow = (row: SetRow, done: Schemas['NewSet'], number: string, key: string) => {
    const set = setText(done, move, units);
    const rir = done.rir === undefined ? null : rirChoice(done.rir);
    const left = rir === null ? null : rir === workoutParams.rirChoices.at(-1) ? t('workout.rir.more') : String(rir);
    const said = left === null ? t('workout.doneSetNoLeft', { number, set }) : t('workout.doneSet', { number, set, left });
    // The rest taken before this set (K-1214), quiet under its row and said with the set: read by no rule.
    const rested = done.restSeconds == null ? null : restText(done.restSeconds);
    const restNote = rested === null ? null : <Text style={[styles.rested, { color: color.muted }]}>{t('workout.rest.taken', { time: rested })}</Text>;
    const ground = { backgroundColor: color.done };
    const ink = { color: color.onDone };
    const long = weighed && boxText({ load: '', loadKg: done.loadKg, reps: '', rir: null, note: null }, 'load', units);
    const lead = (
      <>
        <View style={[styles.cell, setWidth, ground]}>
          <Text style={[styles.small, ink]}>{number}</Text>
        </View>
        <View style={[styles.cell, styles.previousCell, ground]}>
          <Text style={[styles.small, ink]}>{previous(row)}</Text>
        </View>
      </>
    );
    const load =
      long === false ? null : (
        <View style={[styles.cell, stacked ? styles.half : styles.loadCell, ground]}>
          <Text style={[styles.number, long.length > tokens.size.setNumberFitChars && styles.numberLong, ink]}>{long}</Text>
        </View>
      );
    const numbers = (
      <>
        {load}
        <View style={[styles.cell, stacked ? styles.half : styles.repsCell, ground]}>
          <Text style={[styles.number, ink]}>{done.reps}</Text>
        </View>
      </>
    );
    const mark = (
      <View style={[styles.cell, styles.tickCell, { backgroundColor: color.doneMark }]}>
        <Icon name="checkmark" tone="onDoneMark" />
      </View>
    );
    return (
      <Pressable
        key={key}
        testID={of === undefined ? 'set-done' : 'other-set-done'}
        accessibilityRole="button"
        accessibilityLabel={whose(rested === null ? said : `${said}, ${t('workout.rest.takenLabel', { time: rested })}`)}
        accessibilityHint={t('workout.editHint')}
        onPress={() => onEdit(done, number)}
        style={({ pressed }) => pressed && styles.dim}>
        {line(lead, numbers, mark)}
        {restNote}
      </Pressable>
    );
  };

  const field = (index: number, which: Field, now: boolean, number: string) => {
    const key = `${index}-${which}`;
    const lit = now && of === undefined;
    const text = boxText(entryOf(index), which, units);
    const name = which === 'load' ? loadLabel : t('workout.repsLabel');
    const picking = which === 'load' && move.load === 'EXTERNAL' && text.trim() === '';
    const said = which === 'load' ? (picking ? t('workout.pick.caption') : `${text} ${unit}`) : text;
    const open = box !== null && box.row === index && box.field === which;
    // A long number ("102.5" on a small phone) steps down, so none is cut at the box's edge.
    const long = text.length > tokens.size.setNumberFitChars;
    return (
      <TextInput
        ref={(input) => {
          inputs.current.set(key, input);
        }}
        accessibilityLabel={now && of === undefined ? name : whose(t('workout.boxOf', { number, name }))}
        // One adjustable control: a swipe up or down steps it, a double tap opens it (VoiceOver).
        accessibilityRole="adjustable"
        accessibilityValue={{ text: said }}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={({ nativeEvent: { actionName } }: AccessibilityActionEvent) => {
          if (actionName === 'increment' || actionName === 'decrement') onStep({ row: index, field: which }, actionName === 'increment' ? 1 : -1);
        }}
        value={text}
        placeholder={which === 'load' && !added ? (lit ? t('workout.pick.placeholder') : '-') : '0'}
        placeholderTextColor={lit ? color.background : color.muted}
        onChangeText={(typed) => {
          if (NUMBER.test(typed)) onChange(index, which === 'load' ? { load: typed, loadKg: null } : { reps: typed });
        }}
        onFocus={() => onBox({ row: index, field: which })}
        // Left, the number stands in the language's own mark ("62,5" typed is 62.5).
        onBlur={() => {
          const settled = which === 'load' && entryOf(index).loadKg === null ? text.replace(/[.,]/, decimalMark()) : text;
          if (settled !== text) onChange(index, { load: settled });
        }}
        showSoftInputOnFocus={false}
        selectTextOnFocus
        style={[
          styles.cell,
          styles.number,
          stacked ? styles.half : which === 'load' ? styles.loadCell : styles.repsCell,
          long && styles.numberLong,
          styles.field,
          lit ? { backgroundColor: color.text, color: color.background } : [styles.empty, { backgroundColor: color.raise, borderColor: color.edge, color: color.text }],
          open && [styles.open, { borderColor: color.cta }],
        ]}
      />
    );
  };

  const openRow = (row: SetRow, index: number, number: string, key: string) => {
    const now = index === plan.current;
    const entry = entryOf(index);
    // The weight to pick (K-973, Ek 8): a move of a weight with nothing in the box waits for one.
    const waits = move.load === 'EXTERNAL' && entry.load.trim() === '' && entry.loadKg === null;
    const quiet = { backgroundColor: color.raise };
    const at = Math.floor(index / sides) + 1;
    const off = busy || waits;
    const lit = now && of === undefined;
    const mark = waits || !lit ? null : <Icon name="checkmark" tone="onCta" />;
    const tick = now ? (
      <Pressable
        testID={of === undefined ? 'set-tick' : 'other-set-tick'}
        accessibilityRole="button"
        accessibilityLabel={whose(row.side === 'BOTH' ? t('workout.log', { number: at }) : t('workout.logSide', { number: at, side: t(`workout.sideName.${row.side}`) }))}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={onLog}
        style={({ pressed }) => [styles.cell, styles.tickCell, waits || !lit ? [styles.empty, { borderColor: color.edge }] : { backgroundColor: color.cta }, (pressed || busy) && styles.dim]}>
        {mark}
      </Pressable>
    ) : (
      <View accessible accessibilityLabel={whose(t('workout.setToDo', { number }))} style={[styles.cell, styles.tickCell, styles.empty, { borderColor: color.edge }]} />
    );
    const lead = (
      <>
        <View style={[styles.cell, setWidth, quiet]}>
          <Text style={[styles.small, { color: color.text }]}>{number}</Text>
        </View>
        <View
          accessible
          accessibilityLabel={whose(row.last === null ? t('workout.previousNone') : t('workout.previousLabel', { set: setText(row.last, move, units) }))}
          style={[styles.cell, styles.previousCell, quiet]}>
          <Text style={[styles.small, { color: color.muted }]}>{previous(row)}</Text>
        </View>
      </>
    );
    const load = weighed ? field(index, 'load', now, number) : null;
    const numbers = (
      <>
        {load}
        {field(index, 'reps', now, number)}
      </>
    );
    return (
      <View key={key} testID={of !== undefined ? 'other-set-to-do' : now ? 'set-now' : 'set-to-do'} onLayout={(event) => onRowLayout?.(index, event)}>
        {line(lead, numbers, tick)}
        {now ? children : null}
      </View>
    );
  };

  const rows = plan.rows.map((row, index) => {
    const at = Math.floor(index / sides) + 1;
    const number = row.side === 'BOTH' ? String(at) : t('workout.setSide', { number: at, side: t(`workout.side.${row.side}`) });
    const key = `${row.side}-${index}`;
    if (row.done !== null) return doneRow(row, row.done, number, key);
    // A move skipped leaves its sets to come unshown; a set skipped says so, no load, never "100 × 0" (K-972).
    if (plan.skippedMove === true) return null;
    if (row.skipped === true)
      return (
        <View key={key} accessible accessibilityLabel={whose(t('workout.skippedSet', { number }))} style={styles.row}>
          <View style={[styles.cell, setWidth, { backgroundColor: color.raise }]}>
            <Text style={[styles.small, { color: color.muted }]}>{number}</Text>
          </View>
          <View style={[styles.cell, styles.skipped, { backgroundColor: color.raise }]}>
            <Text style={[styles.words, { color: color.muted }]}>{t('workout.skipped')}</Text>
          </View>
        </View>
      );
    return openRow(row, index, number, key);
  });
  const add =
    onAddSet === null ? null : (
      <Pressable accessibilityRole="button" accessibilityLabel={whose(t('workout.addSet'))} onPress={onAddSet} style={({ pressed }) => [styles.add, pressed && styles.dim]}>
        <Icon name="plus" size="small" />
        <Text style={[styles.addText, { color: color.text }]}>{t('workout.addSet')}</Text>
      </Pressable>
    );
  return (
    <View testID={of === undefined ? 'set-rows' : 'other-set-rows'} style={styles.grid}>
      {head}
      {rows}
      {add}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: tokens.size.setGap },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: tokens.size.setGap },
  cell: { minHeight: tokens.size.setRow, borderRadius: tokens.radius.cell, alignItems: 'center', justifyContent: 'center' },
  setCell: { width: tokens.size.setNumberCell },
  setCellSided: { width: tokens.size.setNumberCellSided },
  setCellGrown: { minWidth: tokens.size.setTick },
  half: { flex: 1, minWidth: 0 },
  // The three share what the fixed cells leave; the previous set is the longest text, set smaller.
  previousCell: { flex: 6, minWidth: 0 },
  loadCell: { flex: 5, minWidth: 0 },
  repsCell: { flex: 4, minWidth: 0 },
  tickCell: { width: tokens.size.setTick },
  empty: { borderWidth: tokens.border.outline },
  skipped: { flex: 1, alignItems: 'flex-start', paddingHorizontal: tokens.space.md },
  head: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold, textAlign: 'center' },
  small: { ...tokens.face.displaySemiBold, fontSize: tokens.type.previousSet, fontVariant: ['tabular-nums'], textAlign: 'center' },
  words: { fontSize: tokens.type.body },
  number: { ...tokens.face.displayBold, fontSize: tokens.type.setNumber, fontVariant: ['tabular-nums'], textAlign: 'center' },
  numberLong: { fontSize: tokens.type.setNumberLong },
  field: { padding: 0 },
  open: { borderWidth: tokens.border.ring },
  rested: { fontSize: tokens.type.label, textAlign: 'right', paddingTop: tokens.space.xs },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  addText: { fontSize: tokens.type.button, fontWeight: tokens.weight.bold },
  dim: { opacity: tokens.opacity.dim },
});
