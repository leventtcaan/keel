import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** The steps, each already translated: two or three short ones. */
  steps: string[];
  /** The privacy line, already translated. */
  privacy: string;
  /** "This replaces your current program": only where it applies, already translated. */
  replaces?: string | null;
  /** Under the lines: what the catalog is doing, say. */
  children?: ReactNode;
};

/**
 * The start of an import, before any file is picked (K-1517): a "How it works" card with its numbered steps, the privacy line in ink,
 * and, where the import replaces the program, that said as a plain line with an info symbol (ink: nothing is deleted yet, so not the warning colour).
 * The button that picks the file is the page's dock, not here.
 */
export function ImportStart({ steps, privacy, replaces = null, children }: Props) {
  const { color } = useTheme();
  // Built outside the JSX children (the raw-text guard reads them).
  const rows = steps.map((step, at) => (
    <View key={step} style={styles.step} accessible accessibilityLabel={t('demo.stepLabel', { number: at + 1, text: step })}>
      <Text style={[styles.number, { color: color.accent }]}>{t('demo.stepNumber', { number: at + 1 })}</Text>
      <Text style={[styles.text, styles.grow, { color: color.text }]}>{step}</Text>
    </View>
  ));
  const replacing =
    replaces === null ? null : (
      <View style={styles.step}>
        <Icon name="info.circle" size="small" />
        <Text style={[styles.text, styles.grow, { color: color.text }]}>{replaces}</Text>
      </View>
    );
  return (
    <>
      <Panel title={t('import.howItWorks')}>{rows}</Panel>
      <Text style={[styles.text, { color: color.text }]}>{privacy}</Text>
      {replacing}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm },
  number: { minWidth: 20, fontSize: tokens.type.body, fontWeight: tokens.weight.bold, fontVariant: ['tabular-nums'] },
  text: { fontSize: tokens.type.body },
  grow: { flex: 1 },
});
