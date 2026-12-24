import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { announce, ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { haptics } from '@/train/haptics';

import { theFloor, useFloor, useWallOn } from './current';
import { PaperNote } from './PaperNote';
import { anotherNote } from './sentence';

/**
 * After a workout, last on its page (ADR-284 #4): one sentence for the floor, dealt whole; Another deals the next, and only the tap on
 * Share puts it up. It says what others will see before it is shared. Nothing here waits or is waited for: without the server's
 * sentences (offline, turned off) it is not there.
 */
export function FinishNote() {
  const { color } = useTheme();
  const on = useWallOn();
  const notes = useFloor()?.notes ?? null;
  const [chosen, setChosen] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'up'>('idle');
  useEffect(() => {
    if (on) void theFloor()?.read();
  }, [on]);
  // Dealt once the sentences are here, and kept while the floor is read again.
  const [dealt] = useState(() => Math.random());
  const first = notes?.[Math.floor(dealt * notes.length)];
  const note = notes?.find((one) => one.id === chosen) ?? first;
  if (!on || notes === null || note === undefined) return null;

  const deal = () => {
    const next = anotherNote(notes, note.id);
    setState('idle');
    setChosen(next.id);
    // The button is under the finger, the sentence is not.
    announce(next.text);
  };
  const share = async () => {
    setChosen(note.id);
    setState('busy');
    const stands = (await theFloor()?.share(note.id)) ?? null;
    if (stands === null) return setState('failed');
    // Another of theirs, shared from another phone at the same moment, may be the one that is up: then it is the one shown.
    if (stands !== note.id) {
      setChosen(stands);
      announce(notes.find((one) => one.id === stands)?.text ?? '');
    }
    haptics.setDone();
    setState('up');
  };

  // Built outside the JSX (the raw-text guard reads what is inside it).
  const open = <Button label={t('floor.finish.open')} variant="text" size="sm" onPress={() => router.push('/floor')} />;
  const failed = state !== 'failed' ? null : <ProblemText style={[styles.small, { color: color.text }]}>{t('floor.finish.failed')}</ProblemText>;
  const below =
    state === 'up' ? (
      <ProblemText style={[styles.small, { color: color.muted }]}>{t('floor.finish.up')}</ProblemText>
    ) : (
      <>
        <View style={styles.pair}>
          <View style={styles.grow}>
            <Button label={t('wall.sheet.another')} variant="secondary" disabled={state === 'busy'} onPress={deal} />
          </View>
          <View style={styles.wide}>
            <Button label={t('floor.finish.share')} variant="secondary" busy={state === 'busy'} disabled={state === 'busy'} onPress={() => void share()} />
          </View>
        </View>
        {failed}
        <Text style={[styles.small, { color: color.muted }]}>{t('floor.finish.note')}</Text>
      </>
    );
  return (
    <View testID="finish-note" style={styles.block}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('floor.finish.title')}
      </Text>
      <PaperNote>
        <View style={styles.words}>
          <Text testID="finish-note-words" style={[styles.line, { color: color.text }]}>
            {note.text}
          </Text>
        </View>
      </PaperNote>
      {below}
      {open}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: tokens.space.sm, paddingTop: tokens.space.md },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  // Two rows of the hand at any time: another sentence never moves the buttons under the thumb.
  words: { minHeight: tokens.type.heading * tokens.textScale.lineRatio * 2, justifyContent: 'center' },
  line: { ...tokens.face.hand, fontSize: tokens.type.heading },
  small: { fontSize: tokens.type.bodySmall },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  grow: { flex: 1 },
  wide: { flex: 2 },
});
