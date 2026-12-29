import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ProblemText, announce } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { phoneFinish } from './doneSessions';
import { workoutParams } from './params';
import { noteOf } from './session';

/**
 * The session's note (K-422), on the workout's end (K-1585): one tap away, never a field that waits (ADR-244). The finish is kept
 * already, so the note goes as the same finish once more with the note in it: the server keeps one finish, and the last note given.
 */
export function SessionNote({ workout }: { workout: string }) {
  const services = useAppServices();
  const { color } = useTheme();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<object | null>(null);

  const save = async () => {
    const note = noteOf(text);
    if (note === null) return setWriting(false);
    setBusy(true);
    setFailed(null);
    try {
      const finish = phoneFinish(await services.workoutRecords(), workout);
      if (finish === undefined) throw new Error('no finish of this workout on the phone');
      const body = { ...(finish.body as components['schemas']['WorkoutFinish']), note };
      await services.queue.record({ kind: 'finish', clientId: newClientId(), workoutClientId: workout, body });
      setSaved(note);
      setWriting(false);
      announce(t('workoutEnd.noteSaved'));
    } catch (error) {
      services.report({ name: error instanceof Error ? error.name : 'Unknown' });
      setFailed({});
    } finally {
      setBusy(false);
    }
  };

  if (!writing) {
    const words = saved === null ? null : <Text style={[styles.text, { color: color.textSecondary }]}>{saved}</Text>;
    return (
      <View style={styles.block}>
        {words}
        <Button label={t(saved === null ? 'workout.note.sessionAdd' : 'workoutEnd.editNote')} variant="text" onPress={() => setWriting(true)} />
      </View>
    );
  }
  const problem = failed === null ? null : <ProblemText style={[styles.text, { color: color.text }]} occurrence={failed}>{t('workoutEnd.noteFailed')}</ProblemText>;
  return (
    <View style={styles.block}>
      <TextField label={t('workout.note.session')} value={text} onChangeText={setText} maxLength={workoutParams.noteMaxChars} multiline autoFocus />
      {problem}
      <Button label={t(busy ? 'workout.saving' : 'workoutEnd.saveNote')} variant="secondary" onPress={() => void save()} disabled={busy} busy={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
});
