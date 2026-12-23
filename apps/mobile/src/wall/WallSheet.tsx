import { useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { announce, ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { haptics } from '@/train/haptics';

import { theWall, useOwnLine } from './current';
import { type Chosen, another, sentence, withPattern } from './sentence';
import type { WallChoices } from './wall';

const nothing = () => () => undefined;

/**
 * One's own line (K-1552, ADR-282 #2, #4), and what can be done with the line it was opened from. Nobody types: the sentence is
 * dealt whole and Another deals the next, one look and one tap mid-rest; its words can be chosen by whoever wants to. One line a
 * person: this one takes the place of the one before, and says so. `line`: the other person's line it was opened from, to never see again.
 */
export function WallSheet({ line, onClose }: { line: string | null; onClose: () => void }) {
  const wall = theWall();
  const choices = useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.choices() ?? null);
  if (wall === null || choices === null) return null;
  return <Chooser choices={choices} line={line} onClose={onClose} />;
}

function Chooser({ choices, line, onClose }: { choices: WallChoices; line: string | null; onClose: () => void }) {
  const { color } = useTheme();
  const own = useOwnLine();
  const [chosen, setChosen] = useState<Chosen | null>(() => (own === null ? another(choices, null) : { pattern: own.pattern, word: own.word }));
  const [choosing, setChoosing] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const pattern = choices.patterns.find((p) => p.id === chosen?.pattern);
  if (chosen === null || pattern === undefined) return null;
  const word = choices.words.find((w) => w.id === chosen.word);
  const same = own !== null && own.pattern === chosen.pattern && own.word === chosen.word;
  const whole = !pattern.takesWord || word !== undefined;

  const change = (next: Chosen) => {
    setState('idle');
    setChosen(next);
  };
  /** Another, dealt and read aloud: the button is under the finger, the sentence is not. */
  const deal = () => {
    const next = another(choices, chosen) ?? chosen;
    const dealt = choices.patterns.find((p) => p.id === next.pattern);
    change(next);
    if (dealt !== undefined) announce(sentence(dealt, choices.words.find((w) => w.id === next.word)));
  };
  const act = async (doing: Promise<boolean> | undefined) => {
    setState('busy');
    if ((await doing) === true) {
      haptics.setDone();
      onClose();
    } else setState('failed');
  };

  // Built outside the JSX (the raw-text guard reads what is inside it).
  const words = !pattern.takesWord ? null : (
    <>
      <View style={styles.chips}>
        {choices.words.map((w) => (
          <Chip key={w.id} label={w.text} selected={w.id === chosen.word} onPress={() => change({ ...chosen, word: w.id })} />
        ))}
      </View>
      <View style={[styles.rule, { backgroundColor: color.line }]} />
    </>
  );
  const picker = !choosing ? (
    <Button label={t('wall.sheet.choose')} variant="text" size="sm" onPress={() => setChoosing(true)} />
  ) : (
    <>
      {words}
      <View style={styles.chips}>
        {choices.patterns.map((p) => (
          <Chip key={p.id} label={sentence(p, undefined)} selected={p.id === chosen.pattern} onPress={() => change(withPattern(choices, chosen, p.id))} />
        ))}
      </View>
    </>
  );
  const failed = state !== 'failed' ? null : <ProblemText style={[styles.small, { color: color.text }]}>{t('wall.sheet.failed')}</ProblemText>;
  const takeDown = own === null ? null : <Button label={t('wall.sheet.takeDown')} variant="text" size="sm" disabled={state === 'busy'} onPress={() => void act(theWall()?.takeDown())} />;
  const hide =
    line === null ? null : (
      <Button
        label={t('wall.sheet.hide')}
        variant="text"
        size="sm"
        onPress={() => {
          theWall()?.hide(line);
          onClose();
        }}
      />
    );
  return (
    <BottomSheet onClose={onClose} testID="wall-sheet">
      <Text style={[styles.title, { color: color.text }]}>{own === null ? t('wall.sheet.title') : t('wall.sheet.titleOwn')}</Text>
      <View style={[styles.note, { backgroundColor: color.raise, borderColor: color.line }]}>
        <Text testID="wall-preview" style={[styles.line, { color: color.text }]}>
          {sentence(pattern, word)}
        </Text>
      </View>
      <View style={styles.pair}>
        <View style={styles.grow}>
          <Button label={t('wall.sheet.another')} variant="secondary" onPress={deal} />
        </View>
        <View style={styles.grow}>
          <Button label={t('wall.sheet.leave')} busy={state === 'busy'} disabled={state === 'busy' || same || !whole} onPress={() => void act(theWall()?.leave(chosen.pattern, chosen.word))} />
        </View>
      </View>
      {failed}
      <Text style={[styles.small, { color: color.muted }]}>{t('wall.sheet.note')}</Text>
      {picker}
      {takeDown}
      {hide}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: tokens.type.heading, fontWeight: tokens.weight.bold },
  // Two rows of the hand at any time: another line never moves the buttons under the thumb.
  note: { borderWidth: tokens.border.hairline, minHeight: tokens.size.primaryButton * 2, justifyContent: 'center', padding: tokens.space.md, borderRadius: tokens.radius.card },
  line: { ...tokens.face.hand, fontSize: tokens.type.decisionTitle },
  small: { fontSize: tokens.type.bodySmall },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  grow: { flex: 1 },
  rule: { height: tokens.border.hairline },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
