/**
 * The top of the one screen (K-1283, ADR-099 Ek 2, direction B): the strip that counts what was read, and a chip per day.
 * A coral dot on a day says something there is missing, a petrol ring that something was read by a loose rule. Pressing the
 * strip opens the day to look at first; a last chip adds a day.
 */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { workoutParams } from '@/train/params';

import { type DocumentProgram, addDay, blockers, summary } from './documentProgram';
import { blockerDay, dayToLookAt, moveRowsOf, rowInferred } from './documentView';

type Props = {
  program: DocumentProgram;
  openId: string;
  onOpen: (dayId: string) => void;
  onChange: (change: (p: DocumentProgram) => DocumentProgram) => void;
  newId: () => string;
};

export function DocumentDayTabs({ program, openId, onOpen, onChange, newId }: Props) {
  const { color } = useTheme();
  const blocked = new Set(blockers(program).flatMap((b) => blockerDay(program, b)?.id ?? []));
  const toLookAt = dayToLookAt(program);
  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const addChip =
    program.days.length >= workoutParams.programDaysMax ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('programEditor.addDay')}
            onPress={() => {
              const id = newId();
              onChange((p) => addDay(p, id, t('programEditor.defaultName', { number: p.days.length + 1 })));
              onOpen(id);
            }}
            style={[styles.chip, styles.add, { borderColor: color.edge }]}
          >
            <Text style={[styles.name, { color: color.accent }]}>{t('programEditor.addDay')}</Text>
          </Pressable>
    );
  return (
    <View style={styles.group}>
      <Pressable
        accessibilityRole="button"
        disabled={toLookAt === undefined}
        onPress={() => toLookAt && onOpen(toLookAt.id)}
        style={[styles.strip, { backgroundColor: color.accentSoft }]}
      >
        <Text style={[styles.stripText, { color: color.accent }]}>{t('programDocument.strip', summary(program))}</Text>
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {program.days.map((day) => {
          const selected = day.id === openId;
          const moves = tp('programEditor.moves', moveRowsOf(day).length, {
            count: moveRowsOf(day).length,
          });
          const name = day.name.value ?? '';
          const looked = moveRowsOf(day).some((row) => rowInferred(program, row));
          return (
            <Pressable
              key={day.id}
              accessibilityRole="button"
              accessibilityLabel={t('programDocument.dayChipLabel', {
                day: name,
                moves,
              })}
              accessibilityState={{ selected }}
              accessibilityHint={blocked.has(day.id) ? t('programDocument.chipMissing') : looked ? t('programDocument.chipLook') : undefined}
              onPress={() => onOpen(day.id)}
              style={[
                styles.chip,
                selected
                  ? {
                      backgroundColor: color.accentSoft,
                      borderColor: color.accent,
                      borderWidth: tokens.border.outline,
                    }
                  : {
                      backgroundColor: color.surface,
                      borderColor: color.edge,
                      borderWidth: tokens.border.hairline,
                    },
              ]}
            >
              <View style={styles.line}>
                <Text style={[styles.name, { color: selected ? color.accent : color.text }]}>{name}</Text>
                {blocked.has(day.id) ? (
                  <View style={[styles.dot, { backgroundColor: color.progress }]} />
                ) : looked ? (
                  <View style={[styles.dot, styles.ring, { borderColor: color.accent }]} />
                ) : null}
              </View>
              <Text style={[styles.count, { color: color.muted }]}>{moves}</Text>
            </Pressable>
          );
        })}
        {addChip}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.md },
  strip: {
    alignSelf: 'flex-start',
    minHeight: tokens.size.touch,
    justifyContent: 'center',
    borderRadius: tokens.radius.chip,
    paddingHorizontal: tokens.space.md,
  },
  stripText: {
    fontSize: tokens.type.bodySmall,
    fontWeight: tokens.weight.semibold,
  },
  chips: { gap: tokens.space.sm },
  chip: {
    minHeight: tokens.size.touch,
    borderRadius: tokens.radius.option,
    paddingVertical: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    gap: tokens.space.xs,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  count: { fontSize: tokens.type.label },
  dot: {
    width: tokens.space.sm,
    height: tokens.space.sm,
    borderRadius: tokens.space.sm / 2,
  },
  ring: { borderWidth: tokens.border.outline },
  add: { justifyContent: 'center', borderWidth: tokens.border.hairline, borderStyle: 'dashed' },
});
