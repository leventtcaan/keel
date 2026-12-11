import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { MoveDigest } from './sessionDigest';

/** "3 sets · best 75 kg × 10"; a move with no work set says its sets alone. */
export function moveLine(move: MoveDigest): string {
  const sets = t(`doneSession.moveSets.${move.sets === 1 ? 'one' : 'other'}`, { count: move.sets });
  return move.best === null ? sets : t('doneSession.moveLine', { sets, best: move.best });
}

/** The moves of a session as one sand card, a row per move (K-1513, K-1514); the rows split by hairlines. */
export function MoveFoldGroup({ testID, children }: { testID?: string; children: ReactNode }) {
  const { color } = useTheme();
  return (
    <View testID={testID} style={[styles.group, { backgroundColor: color.surface }]}>
      {children}
    </View>
  );
}

type Props = {
  move: MoveDigest;
  /** The first row has no line above it. */
  first?: boolean;
  /** Folded by default; the sets of the move show when it is unfolded. */
  initiallyOpen?: boolean;
  /** Told when the row is unfolded (the edit page opens its add form on the move unfolded last). */
  onOpen?: (id: string) => void;
  children: ReactNode;
};

/** One move: its name over one line of its numbers and a chevron; a tap unfolds its sets in place, another folds them (accessibilityState expanded). */
export function MoveFold({ move, first = false, initiallyOpen = false, onOpen, children }: Props) {
  const { color } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const line = moveLine(move);
  const toggle = () => {
    if (!open) onOpen?.(move.id);
    setOpen(!open);
  };
  const line1 = first ? null : <View style={[styles.separator, { backgroundColor: color.line }]} />;
  return (
    <View testID={`move-${move.id}`}>
      {line1}
      <Pressable
        testID={`move-${move.id}-toggle`}
        accessibilityRole="button"
        accessibilityLabel={`${move.name}, ${line}`}
        accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={({ pressed }) => [styles.row, pressed && styles.dim]}>
        <View style={styles.texts}>
          <Text style={[styles.name, { color: color.text }]}>{move.name}</Text>
          <Text style={[styles.line, { color: color.textSecondary }]}>{line}</Text>
        </View>
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size="small" tone="muted" />
      </Pressable>
      {open && <View style={styles.sets}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: tokens.radius.card, overflow: 'hidden' },
  separator: { height: tokens.border.hairline, marginHorizontal: tokens.space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md, minHeight: tokens.size.row, padding: tokens.space.md },
  texts: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  line: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  sets: { paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.md, gap: tokens.space.sm },
  dim: { opacity: tokens.opacity.dim },
});
