import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { tokens } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

import type { Hero } from './week';

/**
 * Whether the week's update waits for the person (ADR-286): its questions are open, it changes the plan and is not in it yet, or it is ready and
 * comes with Pro. One already in the plan, turned down, or still to come is no card on Today; Progress has it.
 */
export const updateWaits = (hero: Hero) =>
  hero.kind === 'monday' || hero.kind === 'locked' || (hero.kind === 'call' && hero.decision.application.state === 'PENDING');

/** Whatever it waits on, it opens on the update's one screen (K-1589), which asks, answers or offers Pro. */
export function UpdateCard() {
  const { color } = useTheme();
  return (
    <Card testID="update-card">
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {t('thisWeek.update.title')}
        </Text>
        <Button label={t('thisWeek.update.see')} variant="text" onPress={() => router.navigate('/weekly-update')} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  title: { flexShrink: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
});
