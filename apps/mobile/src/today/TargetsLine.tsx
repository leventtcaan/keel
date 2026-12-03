import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  kcal: number | null;
  proteinG: number | null;
  /** None on the Food page, which counts no steps: the line then says the food targets alone (ADR-270). */
  steps?: number | null;
  /** A row of Daily targets to open at once (K-1412: the Food page opens on Calories). */
  open?: 'calories';
};

/** The targets in force, as one line ("2,350 kcal · 150 g · 8,000 steps"), only those known; null when none is. */
export function targetsValues({ kcal, proteinG, steps = null }: Pick<Props, 'kcal' | 'proteinG' | 'steps'>): string | null {
  const parts = [
    kcal === null || kcal <= 0 ? null : t('thisWeek.targets.kcal', { kcal: formatNumber(kcal) }),
    proteinG === null || proteinG <= 0 ? null : t('thisWeek.targets.protein', { protein: formatNumber(proteinG) }),
    steps === null || steps <= 0 ? null : t('thisWeek.targets.steps', { steps: formatNumber(steps) }),
  ].filter((part): part is string => part !== null);
  return parts.length === 0 ? null : parts.join(t('thisWeek.targets.join'));
}

/**
 * The daily targets in force, in one line, and Edit (ADR-110 #2, K-1311): the page where the user sets their own (Settings › You ›
 * Daily targets). The numbers are the server's, the ones the numbers above count against (U1); one not known is left out, never made
 * up (before the plan has a calorie target the line has protein and steps). It is the one way to change a target from a screen
 * (ADR-270): the numbers above say what is left and what was eaten, never the target a second time with its own pencil. The button's
 * name carries the numbers, so a screen reader with hints off still hears the targets.
 */
export function TargetsLine({ kcal, proteinG, steps = null, open }: Props) {
  const { color } = useTheme();
  const values = targetsValues({ kcal, proteinG, steps });
  if (values === null) return null;
  return (
    <Pressable
      testID="targets-line"
      accessibilityRole="button"
      accessibilityLabel={t('thisWeek.targets.editLabel')}
      accessibilityValue={{ text: values }}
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
