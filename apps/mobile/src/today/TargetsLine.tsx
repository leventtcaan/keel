import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { kcal: number | null; proteinG: number; steps: number };

/**
 * The daily targets in force, in one line under This week's numbers, and Edit (ADR-110 #2, K-1311): the page where the user sets
 * their own (Settings › You › Daily targets). The numbers are the server's, the ones the tiles above count against (U1); before the
 * plan has a calorie target the line has protein and steps only, never a calorie number made up.
 */
export function TargetsLine({ kcal, proteinG, steps }: Props) {
  const { color } = useTheme();
  const values =
    kcal === null
      ? t('thisWeek.targets.valuesNoKcal', { protein: formatNumber(proteinG), steps: formatNumber(steps) })
      : t('thisWeek.targets.values', { kcal: formatNumber(kcal), protein: formatNumber(proteinG), steps: formatNumber(steps) });
  return (
    <Pressable
      testID="targets-line"
      accessibilityRole="button"
      accessibilityLabel={t('thisWeek.targets.editLabel')}
      accessibilityHint={values}
      onPress={() => openDetail('targets')}
      style={({ pressed }) => [styles.line, { borderTopColor: color.line }, pressed && styles.dim]}>
      <Text style={[styles.small, styles.bold, { color: color.textSecondary }]}>{t('thisWeek.targets.label')}</Text>
      <View style={styles.grow}>
        <Text style={[styles.small, { color: color.text }]}>{values}</Text>
      </View>
      <Text style={[styles.small, styles.bold, { color: color.accent }]}>{t('thisWeek.targets.edit')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.space.sm,
    minHeight: tokens.size.touch,
    borderTopWidth: tokens.border.hairline,
    paddingTop: tokens.space.sm,
  },
  grow: { flexGrow: 1, flexShrink: 1 },
  small: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  bold: { fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
