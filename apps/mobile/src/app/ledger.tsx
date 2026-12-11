import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { formatNumber } from '@/copy/format';
import { CallsCard } from '@/progress/CallsCard';
import { summarize } from '@/progress/ledgerSummary';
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
  const retry = <Button label={t('today.retry')} variant="secondary" size="sm" onPress={() => setReads((n) => n + 1)} />;
  const body =
    calls === null ? null : calls.state === 'ready' ? (
      calls.value.items.length === 0 ? (
        <Panel testID="ledger-empty">
          <Text style={[styles.text, { color: color.text }]}>{t('progress.calls.ledgerEmpty')}</Text>
        </Panel>
      ) : (
        <>
          {summaryOf(calls.value.items, units, color)}
          <CallsCard items={calls.value.items} units={units} folded={calls.value.items.length} from="ledger" />
        </>
      )
    ) : (
      <Panel testID="ledger-failed">
        <Text style={[styles.text, { color: color.text }]}>{t('progress.calls.ledgerFailed')}</Text>
        {retry}
      </Panel>
    );
  return (
    <SafeAreaView testID="ledger" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('progress.calls.ledger')}</ScreenTitle>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * The front page (K-1512): the key numbers as tiles, counted from the rows the server sent and nothing more (U1). "Not applied" shows
 * only when there is one; no tile is coloured good or bad (U2, U7). Read as one sentence by VoiceOver.
 */
function summaryOf(items: Calls['items'], units: ReturnType<typeof useUnits>, color: ReturnType<typeof useTheme>['color']) {
  const { listed, changed, notApplied } = summarize(items, units);
  const tiles = [
    { id: 'listed', count: listed, label: tp('progress.calls.summary.listed', listed) },
    { id: 'changed', count: changed, label: tp('progress.calls.summary.changed', changed) },
    ...(notApplied > 0 ? [{ id: 'notApplied', count: notApplied, label: tp('progress.calls.summary.notApplied', notApplied) }] : []),
  ];
  const spoken = tiles.map((tile) => `${formatNumber(tile.count)} ${tile.label}`).join(', ');
  return (
    <Panel tint="time" title={t('progress.calls.summary.title')} testID="ledger-summary">
      <View accessible accessibilityLabel={spoken} style={styles.tiles}>
        {tiles.map((tile) => (
          <View key={tile.id} testID={`ledger-tile-${tile.id}`} style={styles.tile}>
            <Text style={[styles.number, { color: color.text }]}>{formatNumber(tile.count)}</Text>
            <Text style={[styles.tileLabel, { color: color.textSecondary }]}>{tile.label}</Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.xl, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: tokens.space.lg, rowGap: tokens.space.sm },
  tile: { minWidth: tokens.size.touch * 2 },
  number: { ...tokens.face.displaySemiBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: tokens.type.bodySmall },
});
