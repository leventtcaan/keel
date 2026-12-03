import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  kcal: number | null;
  proteinG: number;
  /** None on the Food page, which counts no steps: the line then says the food targets alone (ADR-270). */
  steps?: number | null;
  /** A row of Daily targets to open at once (K-1412: the Food page opens on Calories). */
  open?: 'calories';
};

/**
 * The daily targets in force, in one line under This week's numbers, and Edit (ADR-110 #2, K-1311): the page where the user sets
 * their own (Settings › You › Daily targets). The numbers are the server's, the ones the tiles above count against (U1); before the
 * plan has a calorie target the line has protein and steps only, never a calorie number made up. It is the one way to change a target
 * from a screen (ADR-270): the numbers above say what is left and what was eaten, never the target a second time with its own pencil.
 */
export function TargetsLine({ kcal, proteinG, steps = null, open }: Props) {
  const { color } = useTheme();
  const protein = formatNumber(proteinG);
  const values =
    steps === null
      ? kcal === null
        ? t('thisWeek.targets.valuesProtein', { protein })
        : t('thisWeek.targets.valuesNoSteps', { kcal: formatNumber(kcal), protein })
      : kcal === null
        ? t('thisWeek.targets.valuesNoKcal', { protein, steps: formatNumber(steps) })
        : t('thisWeek.targets.values', { kcal: formatNumber(kcal), protein, steps: formatNumber(steps) });
  return (
    <Pressable
      testID="targets-line"
      accessibilityRole="button"
      accessibilityLabel={t('thisWeek.targets.editLabel')}
      accessibilityHint={values}
      onPress={() => (open === undefined ? openDetail('targets') : openDetail('targets', { open }))}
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
