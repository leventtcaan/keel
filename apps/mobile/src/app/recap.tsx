import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { t } from '@/copy';
import { RecapFlow } from '@/return/RecapFlow';
import { type RecapPlan, readRecap } from '@/return/recap';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The recap opened from This week's card (K-1502, ADR-278 #1): a short gap, so no training choice after it. The plan is read again
 * (the card's may be old); with nothing to recap any more the screen leaves. Done, it goes back, or on to the weigh-in asked for.
 * "Start from today" sets the card aside for this gap, on this phone, and sends nothing.
 */
export default function RecapScreen() {
  const { api, recapCards } = useAppServices();
  const { color } = useTheme();
  const [plan, setPlan] = useState<RecapPlan | null>(null);

  useEffect(() => {
    let current = true;
    void readRecap(api).then((read) => {
      if (!current) return;
      if (read.state === 'ready' && !read.value.answered) setPlan(read.value);
      else router.back();
    });
    return () => {
      current = false;
    };
  }, [api]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      {plan === null ? (
        <View style={styles.fill}>
          <ActivityIndicator accessible accessibilityLabel={t('return.loading')} color={color.muted} />
        </View>
      ) : (
        <RecapFlow
          plan={plan}
          onDone={(weighIn) => (weighIn ? router.replace('/weigh-in') : router.back())}
          onLeave={() => void recapCards.dismiss(plan).finally(() => router.back())}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  fill: { flex: 1, justifyContent: 'center', padding: tokens.space.lg },
});
