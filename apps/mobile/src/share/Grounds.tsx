import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';

export type Ground = 'dark' | 'light' | 'clear';
const GROUNDS: Ground[] = ['dark', 'light', 'clear'];

type Props = {
  /** The one chosen; null while a photo is behind the card. */
  ground: Ground | null;
  disabled: boolean;
  onGround: (ground: Ground) => void;
  /** Adds a photo, or takes away the one there is. */
  onPhoto: () => void;
};

/**
 * What is behind the card (ADR-288, K-1590): a dark or a light ground, nothing at all, or the user's own photo, each a small box that
 * looks like what it does. The photo's box is a picture sign, and says "Add a photo" or "Remove the photo" to a screen reader.
 */
export function Grounds({ ground, disabled, onGround, onPhoto }: Props) {
  const { color } = useTheme();
  const box = (chosen: boolean) => [styles.box, { borderColor: chosen ? color.accent : color.edge, borderWidth: chosen ? tokens.border.ring : tokens.border.hairline }];
  const fill = { dark: palettes.dark.surface, light: palettes.light.surface, clear: undefined };
  // The empty ground: a chequer, the sign every picture editor uses for "see-through".
  const chequer = (
    <View style={styles.chequer}>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.quarter, { backgroundColor: i === 0 || i === 3 ? color.track : color.surface }]} />
      ))}
    </View>
  );
  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const inside = { dark: null, light: null, clear: chequer };
  const held = ground === null;
  const photoLabel = t(held ? 'share.photo.remove' : 'share.photo.add');
  const photoSign = <SymbolView name={held ? 'xmark' : 'photo'} size={tokens.icon.small} tintColor={color.text} />;
  return (
    <View style={styles.row}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('share.ground.label')} style={styles.group}>
        {GROUNDS.map((key) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={t(`share.ground.${key}`)}
            accessibilityState={{ checked: ground === key, disabled }}
            disabled={disabled}
            onPress={() => onGround(key)}
            style={styles.choice}>
            <View style={[box(ground === key), { backgroundColor: fill[key] }]}>{inside[key]}</View>
            <Text style={[styles.word, { color: color.text }]}>{t(`share.ground.${key}`)}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={photoLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPhoto}
        style={styles.choice}>
        <View style={[box(held), styles.photo]}>{photoSign}</View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  group: { flex: 3, flexDirection: 'row', justifyContent: 'space-between' },
  choice: { flex: 1, alignItems: 'center', gap: tokens.space.xs },
  box: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.radius.card, overflow: 'hidden' },
  photo: { alignItems: 'center', justifyContent: 'center' },
  chequer: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  quarter: { width: '50%', height: '50%' },
  word: { fontSize: tokens.type.bodySmall },
});
