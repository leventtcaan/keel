import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { CallsCard } from '@/progress/CallsCard';
import { progressParams } from '@/progress/params';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load, type Loaded } from '@/today/today';

type Calls = components['schemas']['DecisionPage'];

/**
 * The call ledger (K-1452, ADR-251; ADR-069 #3's "off the surface" ends here): every call, newest first, each with what it moved,
 * whether it was used, and what was measured after it to the next call or today. Measured, never judged (U2, U7). Opened from the
 * call screen and from Progress; a row opens that call, read only. The calls past the latest page are not here: the ledger reads
 * one page of ledger_calls_shown.
 */
export default function LedgerScreen() {
  const { api } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [calls, setCalls] = useState<Loaded<Calls> | null>(null);
  const [reads, setReads] = useState(0);

  // Read on each return too: a call opened from here and unlocked there (a subscription) shows open when the user comes back.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void load(() => api.GET('/v1/decisions', { params: { query: { limit: progressParams.ledgerShown } } })).then((read) => {
        if (live) setCalls(read);
      });
      return () => {
        live = false;
      };
      // `reads` reads again on "Try again": not read in the body, a change of it is the point.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, reads]),
  );

  // Built outside the JSX children (the raw-text guard reads them).
  const body =
    calls === null ? null : calls.state === 'ready' ? (
      calls.value.items.length === 0 ? (
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.calls.ledgerEmpty')}</Text>
      ) : (
        <CallsCard items={calls.value.items} units={units} folded={calls.value.items.length} from="ledger" />
      )
    ) : (
      <View style={styles.failed}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.calls.ledgerFailed')}</Text>
        <Button label={t('today.retry')} variant="ghost" size="sm" onPress={() => setReads((n) => n + 1)} />
      </View>
    );
  return (
    <SafeAreaView testID="ledger" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('progress.calls.ledger')}</ScreenTitle>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.calls.ledgerLead')}</Text>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.xl, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  failed: { gap: tokens.space.sm },
});
