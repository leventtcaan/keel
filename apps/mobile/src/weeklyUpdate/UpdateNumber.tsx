import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { ChangeRow } from '@/today/callChanges';

/** The old number and the new one (ADR-286): the one thing the update is about, so the largest on its page. One sentence to VoiceOver. */
export function UpdateNumber({ row }: { row: ChangeRow }) {
  const { color } = useTheme();
  // Built outside the JSX children (the raw-text guard reads them). A first target has no old number, and none is made up.
  const before =
    row.from === null ? null : (
      <View testID="update-old" style={styles.before}>
        <Text style={[styles.old, { color: color.muted }]}>{row.from}</Text>
        <SymbolView name="arrow.right" size={tokens.type.number} tintColor={color.muted} weight="bold" />
      </View>
    );
  return (
    <View testID="update-number" accessible accessibilityLabel={row.spoken} style={styles.box}>
      <Text style={[styles.label, { color: color.textSecondary }]}>{row.label}</Text>
      <View style={styles.values}>
        {before}
        <Text style={[styles.now, { color: color.text }]}>{row.to}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space.xs },
  label: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  values: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.space.sm },
  before: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  old: { ...tokens.face.display, fontSize: tokens.type.heading, fontVariant: ['tabular-nums'] },
  now: { ...tokens.face.display, fontSize: tokens.type.display, fontVariant: ['tabular-nums'] },
});
