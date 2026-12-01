import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** The move's name as the card shows it. */
  name: string;
  clean: boolean;
  onMark: (clean: boolean) => void;
  /** In a list of moves (the finish): the line says the move's name too. */
  named?: boolean;
};

/**
 * A move's form, once its last set is done (9b; K-1440, ADR-240): one quiet line, never a question that waits. Clean is what the
 * engine assumes, so only the other answer is a tap: "Form wasn't clean", a box ticked and unticked by the same tap. A move whose
 * form was not clean keeps its weight and reps next time (G6 K-31, K-217); dropping the line would take that away from the person.
 */
export function FormCheck({ name, clean, onMark, named = false }: Props) {
  const { color } = useTheme();
  const mark = clean ? null : <Text style={[styles.mark, { color: color.onAccent }]}>{t('workout.doneMark')}</Text>;
  return (
    <Pressable
      testID="form-check"
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !clean }}
      accessibilityLabel={`${name}: ${t('workout.form.notClean')}`}
      accessibilityHint={t('workout.form.note')}
      onPress={() => onMark(!clean)}
      style={styles.row}>
      <View style={[styles.box, { borderColor: clean ? color.edge : color.accent, backgroundColor: clean ? 'transparent' : color.accent }]}>{mark}</View>
      <Text style={[styles.label, { color: named ? color.text : color.muted }]}>{named ? t('workout.form.notCleanNamed', { name }) : t('workout.form.notClean')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch, paddingHorizontal: tokens.space.xs },
  box: { width: tokens.size.check, height: tokens.size.check, borderRadius: tokens.radius.check, borderWidth: tokens.border.selected, alignItems: 'center', justifyContent: 'center' },
  mark: { fontSize: tokens.type.label, fontWeight: tokens.weight.bold },
  // The rest of the row, wrapping under a long name or a large text size (Codex review of K-1445).
  label: { flex: 1, flexShrink: 1, fontSize: tokens.type.body },
});
