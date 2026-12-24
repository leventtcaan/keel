import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { haptics } from '@/train/haptics';

import { theFloor } from './current';
import type { FloorItem } from './floor';
import { type Lean, PaperNote, useDip } from './PaperNote';

/**
 * One line or finish note on the floor (ADR-284): the sentence in the hand, how many days ago, a nod, and the dots to what can be
 * done about it. One of the week's three is larger and says how many nodded; no other says so. One's own says "Yours" and has no nod.
 */
export function FloorNote({ item, lean, ofTheWeek = false, onMore }: { item: FloorItem; lean: Lean; ofTheWeek?: boolean; onMore: (item: FloorItem) => void }) {
  const { color } = useTheme();
  const { dip, nodded } = useDip();
  const mine = item.mine !== undefined;
  const age = item.daysAgo === 0 ? t('floor.today') : tp('floor.daysAgo', item.daysAgo);
  const nods = ofTheWeek && item.nods !== undefined ? tp('wall.nodCount', item.nods) : null;
  const facts = [mine ? t('floor.mine') : null, nods, age].filter((fact) => fact !== null).join(' · ');
  const nod = () => {
    haptics.setDone();
    nodded();
    theFloor()?.nod(item.id);
  };
  // The sentence is in each button's name: fifty "Nod"s in a row say nothing to someone who hears them.
  const nodButton = mine ? null : (
    <Button
      label={item.nodded ? t('wall.nodded') : t('wall.nod')}
      accessibilityLabel={item.nodded ? t('wall.nodded') : t('floor.nodLabel', { line: item.text })}
      variant="secondary"
      size="touch"
      disabled={item.nodded}
      onPress={nod}
    />
  );
  return (
    <PaperNote testID={ofTheWeek ? 'floor-week-note' : 'floor-note'} lean={lean} dip={dip}>
      <Text style={[ofTheWeek ? styles.large : styles.line, { color: color.text }]}>{item.text}</Text>
      <View style={styles.foot}>
        <Text style={[styles.facts, { color: color.muted }]}>{facts}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('floor.moreLabel', { line: item.text })} onPress={() => onMore(item)} style={styles.more}>
          <Icon name="ellipsis" size="small" tone="muted" />
        </Pressable>
        {nodButton}
      </View>
    </PaperNote>
  );
}

const styles = StyleSheet.create({
  line: { ...tokens.face.hand, fontSize: tokens.type.heading },
  large: { ...tokens.face.hand, fontSize: tokens.type.decisionTitle },
  foot: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  facts: { flex: 1, fontSize: tokens.type.bodySmall },
  more: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
});
