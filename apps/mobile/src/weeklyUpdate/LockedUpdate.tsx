import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTrialOnOffer } from '@/subscription/useTrialOnOffer';
import { span } from '@/subscription/words';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { LockedCall } from '@/today/today';

/** An update that comes with a subscription (ADR-091 Ek 1): that it is ready and the way to the plans. Never what it says, no loss (U7). */
export function LockedUpdate({ update }: { update: LockedCall }) {
  const { color } = useTheme();
  const trial = useTrialOnOffer();
  const label = trial === null ? t('subscription.seePlans') : t('lockedCall.tryFree', { trial: span(trial) });
  return (
    <Card testID="update-locked">
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('weeklyUpdate.locked.title')}
      </Text>
      <Text style={[styles.text, { color: color.textSecondary }]}>{t('weeklyUpdate.locked.line')}</Text>
      <Button label={label} onPress={() => router.push({ pathname: '/paywall', params: { week: update.weekOf } })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
});
