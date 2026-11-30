import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { eaten: number; target: number };

/**
 * What the day's food came to, written: eaten and the target, one line under the number left (K-1412; the owner saw only "left", the two
 * numbers it is made of were a screen reader's alone). The same line on the Food page and on This week. The target is the way to change
 * it: Daily targets, opened on Calories (ADR-110 #2), where the page says what the coach does with the user's own number. Both numbers
 * are the server's (U1); eaten is the middle of its range, as the number left is (ADR-090 #5).
 */
export function KcalSplit({ eaten, target }: Props) {
  const { color } = useTheme();
  return (
    <View testID="kcal-split" style={styles.line}>
      <Text style={[styles.text, { color: color.textSecondary }]}>{t('food.kcalSplit.eaten', { value: formatNumber(eaten) })}</Text>
      <Pressable
        testID="kcal-split-target"
        accessibilityRole="button"
        accessibilityLabel={t('food.kcalSplit.targetLabel', { value: formatNumber(target) })}
        hitSlop={tokens.space.sm}
        onPress={() => openDetail('targets', { open: 'calories' })}
        style={({ pressed }) => [styles.target, pressed && styles.dim]}>
        <Text style={[styles.text, styles.bold, { color: color.accent }]}>{t('food.kcalSplit.target', { value: formatNumber(target) })}</Text>
        <Icon name="pencil" size="small" tone="accent" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  target: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.size.touch / 2 },
  text: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  bold: { fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
