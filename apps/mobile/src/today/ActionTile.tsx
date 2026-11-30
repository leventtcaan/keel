import type { SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';

import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { testID: string; icon: SFSymbol; label: string; onPress: () => void };

/**
 * How narrow a tile may be before the two stack: three touch targets at the usual text size, growing with Larger Text, so at a
 * large size each takes the line and its words wrap between words, never inside one ("weig-h-in").
 */
export function useTileWidth(): number {
  const { fontScale, width } = useWindowDimensions();
  // Never wider than the page between its margins: a tile that takes the line fits it.
  return Math.min(tokens.size.touch * 3 * Math.max(1, fontScale), width - tokens.space.lg * 2);
}

/**
 * One of This week's everyday actions at its foot (ADR-111 #2): the weigh-in and "life got in the way", side by side. A tile on the
 * page's surface with its mark and its words, as tall as a list row: a door one sees, where two text links read as an afterthought.
 * Quiet next to the call (no petrol ground): the call is the hero, these are the week's small doors.
 */
export function ActionTile({ testID, icon, label, onPress }: Props) {
  const { color } = useTheme();
  const minWidth = useTileWidth();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { minWidth, backgroundColor: color.surface, borderColor: color.edge }, pressed && styles.dim]}>
      <SymbolView testID="week-action-mark" name={icon} size={tokens.icon.small} tintColor={color.accent} accessible={false} />
      <Text style={[styles.label, { color: color.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: tokens.size.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
    borderRadius: tokens.radius.option,
    borderWidth: tokens.border.hairline,
  },
  label: { flexShrink: 1, fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
