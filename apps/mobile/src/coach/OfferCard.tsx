import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { openPlansFromCoach } from './offer';

export type Offer = components['schemas']['CoachOffer']['reason'];

/**
 * What the subscription adds, where the rule-based coach stops (ADR-279 #5): a card on the petrol's soft ground (a way on, ADR-094 §1),
 * its title in the serif voice, one concrete line of what the AI coach would do here, and the plans one tap away. The server says when
 * (a question it cannot answer, an entry said in words, a what-if, the day's third answer, the day's limit, a held call); the phone
 * never shows one by itself. Not the screen's fill: send stays its one petrol button.
 */
export function OfferCard({ reason }: { reason: Offer }) {
  const { color } = useTheme();
  const key = `coach.free.offer.${reason.toLowerCase()}`;
  return (
    <View testID="coach-offer" style={[styles.card, { backgroundColor: color.accentSoft }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t(`${key}.title`)}
      </Text>
      <Text style={[styles.text, { color: color.text }]}>{t(`${key}.body`)}</Text>
      <Button label={t('coach.free.offer.see')} variant="secondary" size="sm" onPress={openPlansFromCoach} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm, alignItems: 'flex-start' },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
});
