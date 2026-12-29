/**
 * The open day of the one screen (K-1283, ADR-099 Ek 2, direction B): its name to change, its weekday to pick (or none), a
 * way to take the day away and to add a move (from the catalog, or the user's own by the name typed); its rows in the order
 * the document had them, each a move to change or a note that was no move (muted, with a rule beside it, and a way to make
 * it a move), and what the effort, superset and note words on a line become.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { newClientId } from '@/sync/send';
import { findMoves } from '@/train/moves';
import { exerciseName } from '@/train/program';
import { WEEKDAYS } from '@/train/programEdit';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { Move } from '@/train/trainData';

import { DocumentMoveRow } from './DocumentMoveRow';
import { type DocumentProgram, type ProgramDay, addMove, removeDay, setDayName, setWeekday, unusedToMove } from './documentProgram';
import { guessOwnMove } from './ownMoveGuess';
import { moveRowsOf } from './documentView';

type Props = {
  program: DocumentProgram;
  day: ProgramDay;
  catalog: Move[];
  byId: ReadonlyMap<string, Move>;
  onChange: (change: (p: DocumentProgram) => DocumentProgram) => void;
  newId: () => string;
};
type Weekday = components['schemas']['Weekday'];

export function DocumentDay({ program, day, catalog, byId, onChange, newId }: Props) {
  const { color } = useTheme();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const dayName = day.name.value ?? '';
  const weekdayWords = (weekday: Weekday | undefined) => (weekday ? t(`programEditor.weekdayName.${weekday}`) : t('programEditor.anyDay'));
  const pickWeekday = (weekday: Weekday | undefined) => {
    setPicking(false);
    onChange((p) => setWeekday(p, day.id, weekday));
  };
  const add = (name: string, choice: Parameters<typeof addMove>[3]) => {
    setQuery(null);
    onChange((p) => addMove(p, day.id, name, choice, newId()));
  };
  const found = query === null ? [] : findMoves(query, catalog);
  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const ownAdd =
    query === null || query.trim() === '' ? null : (
      <Button label={t('programEditor.addOwn')} variant="text" size="touch" onPress={() => add(query.trim(), { kind: 'own', clientId: newClientId(), own: guessOwnMove(query) })} />
    );
  const remove =
    program.days.length < 2 ? null : (
      <Button
        label={t('programEditor.removeDay')}
        accessibilityLabel={t('programEditor.removeDayLabel', { day: dayName })}
        variant="text"
        size="touch"
        onPress={() => onChange((p) => removeDay(p, day.id))}
      />
    );
  const adding =
    query === null ? (
      <Button label={t('programEditor.addMove')} variant="secondary" size="touch" onPress={() => setQuery('')} />
    ) : (
      <View style={styles.group}>
        <TextField label={t('programEditor.search')} value={query} onChangeText={setQuery} onSearch={() => undefined} /* live search: the key only closes the keyboard */ autoFocus />
        {found.map((move) => {
          const label = exerciseName(move.id, byId);
          return (
            <Button
              key={move.id}
              label={label}
              accessibilityLabel={t('programDocument.addLabel', { move: label, day: dayName })}
              variant="text"
              size="touch"
              onPress={() => add(label, { kind: 'catalog', exerciseId: move.id })}
            />
          );
        })}
        {ownAdd}
        <Button label={t('programEditor.close')} variant="text" size="touch" onPress={() => setQuery(null)} />
      </View>
    );
  const explained = moveRowsOf(day).some((row) => row.effort !== undefined || row.superset !== undefined || row.notes.length > 0);
  return (
    <View style={styles.group}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <TextField label={t('programEditor.dayName')} value={dayName} onChangeText={(name) => onChange((p) => setDayName(p, day.id, name))} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('programDocument.weekdayPick', { day: dayName })}
          accessibilityValue={{ text: weekdayWords(day.weekday) }}
          onPress={() => setPicking(!picking)}
          style={[styles.weekday, { backgroundColor: color.surface }]}
        >
          <Text style={[styles.small, { color: color.textSecondary }]}>{weekdayWords(day.weekday)}</Text>
        </Pressable>
      </View>
      {picking && (
        <View style={styles.head}>
          {[undefined, ...WEEKDAYS].map((weekday) => (
            <Button key={weekday ?? 'any'} label={weekdayWords(weekday)} variant={weekday === day.weekday ? 'primary' : 'secondary'} size="touch" onPress={() => pickWeekday(weekday)} />
          ))}
        </View>
      )}
      {day.rows.map((row) =>
        row.kind === 'move' ? (
          <DocumentMoveRow key={row.id} row={row} program={program} day={day} catalog={catalog} byId={byId} onChange={onChange} />
        ) : (
          <View key={row.id} style={[styles.unused, { borderLeftColor: color.edge }]}>
            <Text style={[styles.note, { color: color.muted }]}>{t('programDocument.unused')}</Text>
            <Text style={[styles.note, { color: color.muted }]}>{row.text}</Text>
            <Button
              label={t('programDocument.addAsMove')}
              accessibilityLabel={t('programDocument.addAsMoveLabel', {
                text: row.text,
              })}
              variant="text"
              size="touch"
              onPress={() => onChange((p) => unusedToMove(p, row.id))}
            />
          </View>
        ),
      )}
      {explained && <Text style={[styles.small, { color: color.muted }]}>{t('programDocument.effortNote')}</Text>}
      {adding}
      {remove}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: tokens.space.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  weekday: {
    minHeight: tokens.size.touch,
    justifyContent: 'center',
    borderRadius: tokens.radius.chip,
    paddingHorizontal: tokens.space.sm,
    paddingVertical: tokens.space.xs,
  },
  small: { fontSize: tokens.type.bodySmall },
  unused: {
    gap: tokens.space.xs,
    borderLeftWidth: tokens.border.outline,
    paddingLeft: tokens.space.md,
  },
  note: { fontSize: tokens.type.bodySmall, fontStyle: 'italic' },
});
