import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { haptics } from '@/train/haptics';

import { theWall, useOwnLine, useWallCard } from './current';
import { type OthersLine, WallSheet } from './WallSheet';

/**
 * Under the rest's clock (K-1551, ADR-282): one line another member left, and a nod. It comes with the rest and goes with it: no
 * feed, no name, no count of nods. Nodding dips the card, as a head would, and only then offers to leave a line for the next
 * person. Nothing at all where there is no line to show.
 */
export function RestLine({ since }: { since: number }) {
  const { color } = useTheme();
  const card = useWallCard();
  const own = useOwnLine();
  const reduceMotion = useReduceMotion();
  const [dip] = useState(() => new Animated.Value(0));
  const [sheet, setSheet] = useState<{ line: OthersLine | null } | null>(null);
  useEffect(() => {
    theWall()?.rest(since);
  }, [since]);
  useEffect(() => () => theWall()?.rest(null), []);

  // The sheet outlives the card it was opened from: the line can be hidden, or the rest move on, while one's own is chosen.
  const open = sheet === null ? null : <WallSheet line={sheet.line} onClose={() => setSheet(null)} />;
  if (card === null) return open;

  const nod = (id: string) => {
    haptics.setDone();
    theWall()?.nod(id);
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(dip, { toValue: tokens.space.sm, duration: tokens.motion.nodMs, useNativeDriver: true }),
      Animated.timing(dip, { toValue: 0, duration: tokens.motion.nodMs, useNativeDriver: true }),
    ]).start();
  };
  const leave = (label: string) => <Button label={label} variant="text" size="sm" onPress={() => setSheet({ line: null })} />;

  // Built outside the JSX (the raw-text guard reads what is inside it).
  let body;
  if (card.kind === 'first')
    body = (
      <>
        <Text style={[styles.invite, { color: color.text }]}>{t('wall.first.title')}</Text>
        <Text style={[styles.small, { color: color.muted }]}>{t('wall.first.body')}</Text>
        {leave(t('wall.leave'))}
      </>
    );
  else if (card.kind !== 'line') {
    // Said aloud as it appears (VoiceOver hears only what it is on, K-815): the line is up, or someone nodded.
    const said = card.kind === 'nods' ? tp('wall.nods', card.count) : t('wall.left');
    body = (
      <>
        <Text style={[styles.line, { color: color.text }]}>{card.text}</Text>
        <ProblemText style={[styles.small, { color: color.muted }]}>{said}</ProblemText>
      </>
    );
  } else {
    const { id, text } = card;
    const age = card.daysAgo === 0 ? t('wall.today') : tp('wall.daysAgo', card.daysAgo);
    // Nodded at, the row turns to the next person in the same place: the card keeps its height, and what is under it its own.
    const asked = card.nodded && own === null;
    const said = asked ? leave(t('wall.leaveNext')) : <Text style={[styles.small, { color: color.muted }]}>{age}</Text>;
    // The dots are about this line, and stay for as long as it shows: hiding it is in their sheet (ADR-282 #6, K-1556).
    const more = (
      <Pressable accessibilityRole="button" accessibilityLabel={t('wall.more')} onPress={() => setSheet({ line: { id, text } })} style={styles.more}>
        <Icon name="ellipsis" size="small" tone="muted" />
      </Pressable>
    );
    body = (
      <>
        <Text style={[styles.line, { color: color.text }]}>{card.text}</Text>
        <View style={styles.foot}>
          <View style={styles.grow}>{said}</View>
          {more}
          <Button label={card.nodded ? t('wall.nodded') : t('wall.nod')} accessibilityLabel={card.nodded ? t('wall.nodded') : t('wall.nodLabel')} variant="secondary" size="touch" disabled={card.nodded} onPress={() => nod(id)} />
        </View>
      </>
    );
  }
  return (
    <>
      <Animated.View testID="wall-card" style={[styles.card, { backgroundColor: color.raise, borderColor: color.line, transform: [{ translateY: dip }, { rotate: '-1deg' }] }]}>
        {body}
      </Animated.View>
      {open}
    </>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', borderWidth: tokens.border.hairline, gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.card },
  line: { ...tokens.face.hand, fontSize: tokens.type.heading },
  invite: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
  foot: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  grow: { flex: 1, alignItems: 'flex-start' },
  more: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
});
