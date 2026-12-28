import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { Values } from './PaywallParts';

/** The way out of the offer after the plan (K-1588): top left, there from its first moment, the plans loaded or not. */
export function OfferClose({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('subscription.close')} onPress={onPress} style={styles.close}>
      <Icon name="xmark" />
    </Pressable>
  );
}

/** What stays free, first on the offer: nobody has to buy to go on logging (ADR-286 #2). */
export function OfferFree() {
  const { color } = useTheme();
  return (
    <View style={[styles.free, { backgroundColor: color.surface }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('onboarding.first.offer.freeTitle')}
      </Text>
      <Values rows={[{ words: t('onboarding.first.offer.free.log') }, { words: t('onboarding.first.offer.free.weights') }, { words: t('onboarding.first.offer.free.food') }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  close: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  free: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  title: { ...tokens.face.display, fontSize: tokens.type.displaySmall },
});
