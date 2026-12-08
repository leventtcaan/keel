import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { type RecapPlan, readRecap } from '@/return/recap';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * A short gap's card on This week (K-1502, ADR-278 #1): a few days without a log, short of the return question, so a light way to
 * add context rather than a screen in the way. The server says when (offer CARD, not answered); the phone counts nothing. "Start
 * from today" sets it aside for this gap on this phone and sends nothing (U7); a log today ends the gap and the card with it.
 * Not read, no consent, or nothing to recap: no card.
 */
type Props = {
  /** When This week was last read (it reads again on focus): the card asks again with it, so it has no focus hook of its own. */
  readAt: number;
};

export function RecapCard({ readAt }: Props) {
  const { api, recapCards } = useAppServices();
  const { color } = useTheme();
  const [plan, setPlan] = useState<RecapPlan | null>(null);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const read = await readRecap(api);
        const offered = read.state === 'ready' && read.value.offer === 'CARD' && !read.value.answered ? read.value : null;
        const shown = offered !== null && !(await recapCards.dismissed(offered)) ? offered : null;
        if (current) setPlan(shown);
      } catch {
        // A card that cannot be read is no card: it is a way in, not a part of the week.
        if (current) setPlan(null);
      }
    })();
    return () => {
      current = false;
    };
  }, [api, recapCards, readAt]);

  if (plan === null) return null;
  const days = plan.unloggedDays;
  return (
    <Card testID="recap-card">
      <Text style={[styles.title, { color: color.text }]}>{t('return.recap.card.title')}</Text>
      <Text style={[styles.text, { color: color.textSecondary }]}>
        {t(days === 1 ? 'return.recap.card.away.one' : 'return.recap.card.away.other', { days })}
      </Text>
      <View style={styles.actions}>
        <Button label={t('return.recap.add')} size="sm" onPress={() => router.push('/recap')} />
        <Button
          label={t('return.recap.today')}
          variant="secondary"
          size="sm"
          onPress={() => {
            setPlan(null);
            void recapCards.dismiss(plan);
          }}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  text: { fontSize: tokens.type.body },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
