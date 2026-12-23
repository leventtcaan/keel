import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { workoutParams } from './params';
import { FormCheck } from './FormCheck';
import { exerciseName } from './program';
import type { Move } from './trainData';

type Props = {
  /** The moves with a set done this session that were left before their last set: a move done was asked on its card (9b, FormCheck). */
  moves: string[];
  /** The catalog's moves and the user's own: an own move by the name they gave it. */
  named: ReadonlyMap<string, Move>;
  unclean: Set<string>;
  onMark: (exerciseId: string, clean: boolean) => void;
  /** The session's note (K-422), optional. */
  note: string;
  onNote: (text: string) => void;
  onFinish: () => void;
  onBack: () => void;
  busy: boolean;
  /** The finish is being kept: its button says so. */
  saving?: boolean;
};

/**
 * Before the workout ends: the session's note, and, for a move left before its last set (the others were asked on their card, 9b;
 * ADR-094 Ek 2 › Uygulama #5), was its form clean? A move that was not keeps its weight and reps next time (G6 K-31, K-217). Clean is
 * the default: the question is asked, never assumed against the user.
 */
export function FinishForm({ moves, named, unclean, onMark, note, onNote, onFinish, onBack, busy, saving = false }: Props) {
  // The session's note (K-422), there to write on a tap, not a field waiting at every finish (K-1445): open once written in.
  // Opened by a tap (the keyboard comes with it); a draft kept from before shows its field, no keyboard until touched.
  const [writing, setWriting] = useState<'tapped' | 'draft' | null>(note !== '' ? 'draft' : null);
  const { color } = useTheme();
  const noteField = writing !== null ? (
    <TextField label={t('workout.note.session')} value={note} onChangeText={onNote} maxLength={workoutParams.noteMaxChars} multiline autoFocus={writing === 'tapped'} />
  ) : (
    <Pressable accessibilityRole="button" onPress={() => setWriting('tapped')} style={styles.add}>
      <Text style={[styles.text, styles.link, { color: color.accent }]}>{t('workout.note.sessionAdd')}</Text>
    </Pressable>
  );
  return (
    <View testID="finish-form" style={styles.form}>
      {/* What this second sheet is (K-1558): the form line and the note, both optional; a title, not a question that waits (ADR-244). */}
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('workout.beforeFinish')}
      </Text>
      {/* K-1445 (ADR-244): the same one line as on the move's card, per move left before its last set; no question that waits. */}
      {moves.map((id) => (
        <FormCheck key={id} named name={exerciseName(id, named)} clean={!unclean.has(id)} onMark={(clean) => onMark(id, clean)} />
      ))}
      {noteField}
      <Button label={t(saving ? 'workout.saving' : 'workout.finishNow')} onPress={onFinish} disabled={busy} busy={saving} />
      <Button label={t('workout.keepGoing')} variant="secondary" onPress={onBack} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: tokens.space.md },
  // In the serif (ADR-094 §2), as every sheet's title.
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  add: { minHeight: tokens.size.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { textDecorationLine: 'underline' },
  text: { fontSize: tokens.type.body },
});
