import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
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

/** The day the trial ends, as the store's offer makes it: under the prices, since it goes with the plan chosen. */
export function OfferEnds({ ends }: { ends: string | null }) {
  const { color } = useTheme();
  return ends === null ? null : <Text style={[styles.ends, { color: color.text }]}>{t('onboarding.first.offer.ends', { date: ends })}</Text>;
}

/** What a subscription adds, right after what is free: only what works today. */
export function OfferPro() {
  const { color } = useTheme();
  return (
    <View style={styles.pro}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('onboarding.first.offer.proTitle')}
      </Text>
      <Values rows={[{ words: t('onboarding.first.offer.pro.weekly') }, { words: t('onboarding.first.offer.pro.charts') }]} />
    </View>
  );
}

/** The same way out in words, under the button that buys. */
export function OfferLater({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  return <Button label={t('onboarding.first.offer.later')} variant="secondary" disabled={disabled} onPress={onPress} />;
}

/** What is open once subscribed here. */
export const offerOn = () => t('onboarding.first.offer.active');

const styles = StyleSheet.create({
  close: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  free: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  pro: { gap: tokens.space.sm },
  ends: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold },
  title: { ...tokens.face.display, fontSize: tokens.type.displaySmall },
});
