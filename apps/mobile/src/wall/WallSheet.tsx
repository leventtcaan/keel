import { useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { announce, ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { haptics } from '@/train/haptics';

import { theWall, useFloor, useOwnLine } from './current';
import { PaperNote, Words } from './PaperNote';
import { type Chosen, another, notUpYet, sentence, withPattern } from './sentence';
import type { WallChoices } from './wall';

const nothing = () => () => undefined;

/** Another member's line, as the rest showed it. */
export type OthersLine = { id: string; text: string };

/** The choices' share of the screen's height: with the title, the sentence and the buttons above them, the sheet stays under its own limit. */
const CHOICES_SHARE = 0.4;

/**
 * The wall's sheet: about someone else's line (`line`, opened from its three dots), or one's own. From the first there is a quiet way
 * to the second, in the same sheet (K-1556); not on the floor (`aboutOnly`), which has its own way to it.
 */
export function WallSheet({ line, aboutOnly = false, onClose }: { line: OthersLine | null; aboutOnly?: boolean; onClose: () => void }) {
  const wall = theWall();
  const choices = useSyncExternalStore(wall?.subscribe ?? nothing, () => wall?.choices() ?? null);
  const [about, setAbout] = useState(line);
  if (wall === null) return null;
  // Hiding someone never waits for the sentences one's own line can be: only the chooser needs them.
  let body;
  if (about !== null) body = <AboutLine line={about} onOwn={choices === null || aboutOnly ? null : () => setAbout(null)} onClose={onClose} />;
  else if (choices !== null) body = <Chooser choices={choices} onClose={onClose} />;
  else return null;
  return (
    <BottomSheet onClose={onClose} testID="wall-sheet">
      {body}
    </BottomSheet>
  );
}

/**
 * Someone else's line, in its own words, and what can be done about it: never see anything by whoever left it again (ADR-284 #6: the
 * block and the report). What it does is said before the tap, and it is said as done only once the server did it.
 */
function AboutLine({ line, onOwn, onClose }: { line: OthersLine; onOwn: (() => void) | null; onClose: () => void }) {
  const { color } = useTheme();
  const own = useOwnLine();
  const [state, setState] = useState<'idle' | 'busy' | 'gone' | 'failed'>('idle');
  const hide = async () => {
    setState('busy');
    const answer = (await theWall()?.hidePerson(line.id)) ?? 'failed';
    if (answer !== 'done') return setState(answer);
    haptics.setDone();
    announce(t('wall.sheet.hidden'));
    onClose();
  };
  const problem = state === 'gone' ? t('wall.sheet.gone') : state === 'failed' ? t('wall.sheet.failed') : null;
  const said = problem === null ? null : <ProblemText style={[styles.small, { color: color.text }]}>{problem}</ProblemText>;
  const toOwn = onOwn === null ? null : <Button label={own === null ? t('wall.leave') : t('wall.sheet.titleOwn')} variant="text" size="sm" onPress={onOwn} />;
  return (
    <>
      <PaperNote>
        <Words>{line.text}</Words>
      </PaperNote>
      <Text style={[styles.small, { color: color.muted }]}>{t('wall.sheet.hideBody')}</Text>
      <Button label={t('wall.sheet.hide')} variant="secondary" busy={state === 'busy'} disabled={state === 'busy' || state === 'gone'} onPress={() => void hide()} />
      {said}
      {toOwn}
    </>
  );
}

/**
 * One's own line (K-1552, ADR-282 #2, #4). Nobody types: the sentence is dealt whole and Another deals the next, one look and one tap
 * mid-rest; its words can be chosen by whoever wants to. One line a person: this one takes the place of the one before, and says so.
 */
export function Chooser({ choices, onClose }: { choices: WallChoices; onClose: () => void }) {
  const { color } = useTheme();
  const { height } = useWindowDimensions();
  const own = useOwnLine();
  // Dealt from what nobody has up, as far as this phone has read the floor; any sentence can still be chosen.
  const free = { ...choices, patterns: notUpYet(choices.patterns, useFloor()) };
  // A sentence the server no longer offers cannot be shown as chosen: another is dealt.
  const offered = own !== null && choices.patterns.some((p) => p.id === own.pattern);
  const [chosen, setChosen] = useState<Chosen | null>(() => (offered ? { pattern: own.pattern, word: own.word } : another(free, null)));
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
    const next = another(free, chosen) ?? chosen;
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
      <View style={[styles.rule, { backgroundColor: color.line }]} />
      <View style={styles.chips}>
        {choices.words.map((w) => (
          <Chip key={w.id} label={w.text} selected={w.id === chosen.word} onPress={() => change({ ...chosen, word: w.id })} />
        ))}
      </View>
    </>
  );
  const picker = !choosing ? (
    <Button label={t('wall.sheet.choose')} variant="text" size="sm" onPress={() => setChoosing(true)} />
  ) : (
    <>
      <View style={styles.chips}>
        {choices.patterns.map((p) => (
          <Chip key={p.id} label={sentence(p, undefined)} selected={p.id === chosen.pattern} onPress={() => change(withPattern(choices, chosen, p.id))} />
        ))}
      </View>
      {words}
    </>
  );
  const failed = state !== 'failed' ? null : <ProblemText style={[styles.small, { color: color.text }]}>{t('wall.sheet.failed')}</ProblemText>;
  const takeDown = own === null ? null : <Button label={t('wall.sheet.takeDown')} variant="text" size="sm" disabled={state === 'busy'} onPress={() => void act(theWall()?.takeDown())} />;
  const below = (
    <>
      <Text style={[styles.small, { color: color.muted }]}>{t('wall.sheet.note')}</Text>
      {picker}
      {takeDown}
    </>
  );
  // With the words open, only what is under the buttons scrolls: the sentence being made and its action stay in view (K-1556).
  const rest = !choosing ? (
    below
  ) : (
    <ScrollView testID="wall-choices" nestedScrollEnabled style={{ maxHeight: height * CHOICES_SHARE }} contentContainerStyle={styles.choices}>
      {below}
    </ScrollView>
  );
  return (
    <>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>{own === null ? t('wall.sheet.title') : t('wall.sheet.titleOwn')}</Text>
      <PaperNote>
        <View style={styles.words}>
          <Words testID="wall-preview" size="decisionTitle">
            {sentence(pattern, word)}
          </Words>
        </View>
      </PaperNote>
      <View style={styles.pair}>
        <View style={styles.grow}>
          <Button label={t('wall.sheet.another')} variant="secondary" onPress={deal} />
        </View>
        <View style={styles.grow}>
          <Button label={t('wall.sheet.leave')} busy={state === 'busy'} disabled={state === 'busy' || same || !whole} onPress={() => void act(theWall()?.leave(chosen.pattern, chosen.word))} />
        </View>
      </View>
      {failed}
      {rest}
    </>
  );
}

const styles = StyleSheet.create({
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  // Two rows of the hand at any time: another line never moves the buttons under the thumb.
  words: { minHeight: tokens.type.decisionTitle * tokens.textScale.lineRatio * 2, justifyContent: 'center' },
  small: { fontSize: tokens.type.bodySmall },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  grow: { flex: 1 },
  choices: { gap: tokens.space.sm },
  rule: { height: tokens.border.hairline },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
