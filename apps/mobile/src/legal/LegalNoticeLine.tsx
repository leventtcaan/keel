import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { openSection } from '@/settings/sections';
import { configuredLegalLinks, legalComplete } from '@/subscription/links';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * "We updated our Terms and Privacy Policy." at the top of Today (K-1591), once for each version of the texts: no window and nothing
 * to accept. Pressed, it opens Settings › About, where both texts are; pressed or closed, it is not said again. A build without
 * the addresses has nothing to open, so it says nothing.
 */
export function LegalNoticeLine() {
  const { legalNotice, report } = useAppServices();
  const { color } = useTheme();
  const [settled, setSettled] = useState(false);
  if (settled || !legalNotice.waits() || !legalComplete(configuredLegalLinks())) return null;
  const settle = () => {
    setSettled(true);
    legalNotice.settle().catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
  };
  return (
    <View testID="legal-notice" style={[styles.row, { backgroundColor: color.surface }]}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('legalNotice.line')}
        onPress={() => {
          settle();
          openSection('about');
        }}
        style={styles.link}>
        <Text style={[styles.text, { color: color.text }]}>{t('legalNotice.line')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('legalNotice.close')} onPress={settle} style={styles.close}>
        <Icon name="xmark" size="small" tone="muted" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: tokens.radius.card, paddingLeft: tokens.space.md },
  link: { flex: 1, minHeight: tokens.size.touch, justifyContent: 'center', paddingVertical: tokens.space.sm },
  text: { fontSize: tokens.type.bodySmall, textDecorationLine: 'underline' },
  close: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
});
