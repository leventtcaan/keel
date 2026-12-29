import { Fragment, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { configuredLegalLinks } from '@/subscription/links';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * "18+ · Terms · Privacy" under a way in: the age, and the two documents as links to the addresses the paywall links to
 * (subscription/links.ts); one the build does not have is left out, never a dead link.
 */
export function LegalLine() {
  const { report } = useAppServices();
  const { color } = useTheme();
  const [links] = useState(configuredLegalLinks);
  const documents = [
    { key: 'subscription.terms', label: t('welcome.legal.terms') },
    { key: 'subscription.privacy', label: t('welcome.legal.privacy') },
  ].flatMap(({ key, label }) => links.filter((link) => link.key === key).map((link) => ({ label, url: link.url })));
  return (
    <View style={styles.legal}>
      <Text style={[styles.fine, { color: color.muted }]}>{t('welcome.legal.age')}</Text>
      {documents.map(({ label, url }) => (
        <Fragment key={label}>
          <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.fine, { color: color.muted }]}>
            {t('welcome.legal.dot')}
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={label}
            onPress={() => void Linking.openURL(url).catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }))}
            hitSlop={tokens.space.sm}
            style={styles.link}>
            <Text style={[styles.fine, styles.underline, { color: color.muted }]}>{label}</Text>
          </Pressable>
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: tokens.space.sm },
  fine: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  underline: { textDecorationLine: 'underline' },
  link: { minHeight: tokens.size.touch, justifyContent: 'center' },
});
