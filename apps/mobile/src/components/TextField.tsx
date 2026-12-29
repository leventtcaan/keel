import { StyleSheet, type TextInputProps, View } from 'react-native';

import { Text, TextInput } from '@/components/Text';
import { heldWords } from '@/components/heldWords';
import { isNumberPad, useDoneBar } from '@/components/KeyboardDone';
import { ProblemText } from '@/components/ProblemText';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** What an empty number field shows, faint: the empty table cell's dash (prototype `.fv.ghost`). */
const EMPTY = '-';

type Props = {
  /** Already translated; also what a screen reader calls the field. */
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  /** The unit after the number ("cm", "ft"), already translated. */
  suffix?: string;
  /** Shown under the field; `problem` replaces it when there is one (in the text colour: warn is for real warnings, ADR-016). */
  hint?: string;
  problem?: string | null;
  /** Which showing of the problem this is (`useProblem`): the same words shown again are said again (K-815). */
  problemOccurrence?: unknown;
  /**
   * False for a field checked as it is typed: its problem comes and goes with each key, and saying it would cut off VoiceOver's
   * own echo of the key. It is still in the field's hint, read when VoiceOver is on the field.
   */
  announceProblem?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  maxLength?: number;
  /** A few sentences rather than a short answer (a note). */
  multiline?: boolean;
  /** Words to look up rather than to write (a search): taken as typed, no capital, no autocorrect; the key searches; the words are the field's own (heldWords). */
  onSearch?: () => void;
  /** Opened to be typed in at once (a search panel the person just asked for): the keyboard comes up with it. */
  autoFocus?: boolean;
  onFocus?: () => void;
};

/** A labelled field for a short answer: a number, a year, a time — or, multiline, a note. */
export function TextField({ label, value, onChangeText, suffix, hint, problem, problemOccurrence, announceProblem = true, keyboardType, maxLength, multiline = false, onSearch, autoFocus = false, onFocus }: Props) {
  const { color } = useTheme();
  const note = problem ?? hint;
  const numeric = isNumberPad(keyboardType);
  // A number pad has no Return key and a note's Return starts a line: both get the Done bar over the keyboard (K-1065).
  const { id: doneId, bar } = useDoneBar(numeric || multiline);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: color.muted }]}>{label}</Text>
      <View style={[styles.box, multiline && styles.noteBox, { backgroundColor: color.surface, borderColor: problem ? color.text : color.edge }]}>
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={note ?? undefined}
          {...(onSearch === undefined ? { value } : heldWords(value))}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          maxLength={maxLength}
          multiline={multiline}
          autoFocus={autoFocus}
          onFocus={onFocus}
          // On a card (surface on surface) an empty field would not show at all (K-416, simulator).
          inputAccessoryViewID={doneId}
          {...(numeric ? { placeholder: EMPTY, placeholderTextColor: color.muted } : {})}
          {...(onSearch === undefined ? { returnKeyType: multiline ? 'default' : 'done' } : { autoCapitalize: 'none', autoCorrect: false, returnKeyType: 'search', onSubmitEditing: onSearch })}
          style={[styles.input, multiline && styles.multiline, { color: color.text }]}
        />
        {suffix !== undefined && <Text style={[styles.suffix, { color: color.muted }]}>{suffix}</Text>}
        {bar}
      </View>
      {problem && !announceProblem ? (
        <Text style={[styles.note, { color: color.text }]}>{problem}</Text>
      ) : problem ? (
        <ProblemText style={[styles.note, { color: color.text }]} occurrence={problemOccurrence}>
          {problem}
        </ProblemText>
      ) : (
        hint !== undefined && <Text style={[styles.note, { color: color.muted }]}>{hint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: tokens.space.xs, flex: 1 },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: tokens.radius.button,
    borderWidth: tokens.border.outline,
    paddingHorizontal: tokens.space.md,
  },
  input: { flex: 1, fontSize: tokens.type.number, paddingVertical: tokens.space.sm },
  // Words, not a number: body size.
  multiline: { fontSize: tokens.type.body, minHeight: tokens.size.note, textAlignVertical: 'top', paddingTop: tokens.space.md },
  // A few sentences sit in a card-like box, not a pill: the pill's round ends cut into the lines (simulator, ADR-230).
  noteBox: { alignItems: 'flex-start', borderRadius: tokens.radius.option },
  suffix: { fontSize: tokens.type.body },
  note: { fontSize: tokens.type.bodySmall },
});
