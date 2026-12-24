import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ProblemText } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { haptics } from '@/train/haptics';

import { theFloor, useWallChoices } from './current';
import type { FloorItem } from './floor';
import { PaperNote, Words } from './PaperNote';
import { Chooser } from './WallSheet';

/**
 * One's own, from its dots on the floor (ADR-284): how many nodded, told to its owner only (ADR-282 #5), and the way to take it down.
 * A line can be changed, with the wall's chooser in the same sheet (iOS may not open a second one while the first is still closing);
 * a finish note goes by itself after a week, and says so.
 */
export function OwnSheet({ item, onClose }: { item: FloorItem; onClose: () => void }) {
  const { color } = useTheme();
  const choices = useWallChoices();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [changing, setChanging] = useState(false);
  const takeDown = async () => {
    setState('busy');
    if ((await theFloor()?.takeDown(item)) === true) {
      haptics.setDone();
      onClose();
    } else setState('failed');
  };
  if (changing && choices !== null) {
    return (
      <BottomSheet onClose={onClose} testID="floor-own-sheet">
        <Chooser choices={choices} onClose={onClose} />
      </BottomSheet>
    );
  }
  // Built outside the JSX (the raw-text guard reads what is inside it).
  // None yet says nothing: a zero beside one's own words reads as a score.
  const nods = item.nods === undefined || item.nods === 0 ? null : <Text style={[styles.small, { color: color.muted }]}>{tp('wall.nodCount', item.nods)}</Text>;
  const week = item.mine !== 'NOTE' ? null : <Text style={[styles.small, { color: color.muted }]}>{t('floor.own.week')}</Text>;
  const change = item.mine !== 'LINE' || choices === null ? null : <Button label={t('floor.own.change')} variant="text" size="sm" onPress={() => setChanging(true)} />;
  const failed = state !== 'failed' ? null : <ProblemText style={[styles.small, { color: color.text }]}>{t('wall.sheet.failed')}</ProblemText>;
  return (
    <BottomSheet onClose={onClose} testID="floor-own-sheet">
      <PaperNote>
        <Words>{item.text}</Words>
      </PaperNote>
      {nods}
      {week}
      <Button label={t('floor.own.takeDown')} variant="secondary" busy={state === 'busy'} disabled={state === 'busy'} onPress={() => void takeDown()} />
      {failed}
      {change}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: tokens.type.bodySmall },
});
