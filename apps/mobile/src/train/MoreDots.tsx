import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/Icon';
import { tokens } from '@/theme/tokens';

/** A move's menu, the three dots at the end of its name (ADR-288 §3): one small mark for everything a set does not need. */
export function MoreDots({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.touch, pressed && styles.dim]}>
      <Icon name="ellipsis" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: tokens.opacity.dim },
});
