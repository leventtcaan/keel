import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Stepper } from '@/components/Stepper';
import { t } from '@/copy';
import { onboardingParams } from '@/onboarding/params';
import { askFirst } from '@/settings/askFirst';
import { openDetail } from '@/settings/detail';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load, localDay, weekdayDate } from '@/today/today';
import { formatWeight, parseWeightKg, weightDecimals, weightInput, weightStep } from '@/units/units';
import { historyWindow, sortedNewestFirst } from '@/weighIn/history';

type WeighIn = components['schemas']['WeighIn'];
type Read = { state: 'reading' } | { state: 'consent' } | { state: 'failed' } | { state: 'ready'; weighIns: WeighIn[]; windows: number };

/**
 * Your weigh-ins (K-1356, ADR-150 #4): every weigh-in, newest first, the last 400 days (the most one request reads) and an
 * "Earlier" for the 400 before. Each row is its day and its weight, nothing more (U8: no change, no reading of it). One typed
 * here can be put right: the new weight is sent for the same moment, then the old one is taken back (sync/takeBack: deleted on
 * the server and forgotten here), so the day is never without one; if the old one will not go, the new one is taken back
 * too and it is said. The first weigh-in, the one onboarding sent, is put right the same way. One from Apple Health or
 * brought in from it is deleted here, never changed: its number is Apple Health's. A delete asks first.
 */
export default function WeighInsScreen() {
  const { api, report, takeBack } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [read, setRead] = useState<Read>({ state: 'reading' });
  const [editing, setEditing] = useState<{ weighIn: WeighIn; value: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem, occurrence] = useProblem();
  const working = useRef(false);
  const [today] = useState(() => new Date());

  const readWindows = useCallback(
    async (windows: number): Promise<Read> => {
      const reads = await Promise.all(
        Array.from({ length: windows }, (_, i) => historyWindow(today, i)).map(({ from, to }) => load(() => api.GET('/v1/weigh-ins', { params: { query: { from, to } } }))),
      );
      if (reads.some((r) => r.state === 'consent')) return { state: 'consent' };
      const values = reads.flatMap((r) => (r.state === 'ready' ? [r.value] : []));
      if (values.length < reads.length) return { state: 'failed' };
      return { state: 'ready', weighIns: sortedNewestFirst(values.flat()), windows };
    },
    [api, today],
  );
  const refresh = useCallback(async (windows: number) => setRead(await readWindows(windows)), [readWindows]);
  useEffect(() => {
    let live = true;
    void readWindows(1).then((now) => live && setRead(now));
    return () => {
      live = false;
    };
  }, [readWindows]);
  const windows = read.state === 'ready' ? read.windows : 1;

  const run = async (action: () => Promise<boolean>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (await action()) {
        setEditing(null);
        await refresh(windows);
      }
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('weighIns.failed'));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  // Taken back by its server id: deleted there, and forgotten here with any copy still waiting (ADR-074 Ek 2).
  const remove = async (weighIn: WeighIn): Promise<boolean> => {
    const outcome = await takeBack(weighIn.clientId, async (id) => (await api.DELETE('/v1/weigh-ins/{id}', { params: { path: { id } } })).response.status, weighIn.id);
    if (outcome === 'taken') return true;
    setProblem(t('weighIns.failed'));
    return false;
  };
  const askDelete = (weighIn: WeighIn) =>
    askFirst({
      title: t('weighIns.deleteAsk'),
      body: t('weighIns.deleteBody', { weight: formatWeight(weighIn.kg, units), date: weekdayDate(localDay(new Date(weighIn.measuredAt))) }),
      confirmLabel: t('weighIns.delete'),
      keepLabel: t('weighIns.keep'),
      onConfirm: () => void run(() => remove(weighIn)),
    });

  // The new weight at the same moment first, then the old one taken back; the new one taken back again if the old one stays.
  const correct = (weighIn: WeighIn, value: number | null) =>
    void run(async () => {
      const kg = value === null ? null : parseWeightKg(String(value), units);
      if (kg === null || !(kg > 0 && kg <= onboardingParams.weighInMaxKg)) {
        setProblem(t('weighIn.invalid'));
        return false;
      }
      const sent = await api.POST('/v1/weigh-ins', { body: { clientId: newClientId(), measuredAt: weighIn.measuredAt, kg, source: 'MANUAL' } });
      if (sent.data === undefined) {
        setProblem(t('weighIns.failed'));
        return false;
      }
      if (await remove(weighIn)) return true;
      await api.DELETE('/v1/weigh-ins/{id}', { params: { path: { id: sent.data.id } } }).catch(() => undefined);
      return false;
    });

  const unit = t(units === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit');
  const said =
    problem === null ? null : (
      <ProblemText style={[styles.text, { color: color.text }]} occurrence={occurrence}>
        {problem}
      </ProblemText>
    );

  let body: React.ReactNode;
  if (read.state === 'reading') {
    body = <ActivityIndicator accessible accessibilityLabel={t('weighIns.loading')} color={color.muted} style={styles.loading} />;
  } else if (read.state === 'consent') {
    body = (
      <View style={styles.part}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('today.consent.body')}</Text>
        <Button label={t('today.consent.open')} variant="secondary" size="sm" onPress={() => openDetail('consent')} />
      </View>
    );
  } else if (read.state === 'failed') {
    body = (
      <View style={styles.part}>
        <Text style={[styles.text, { color: color.text }]}>{t('weighIns.unread')}</Text>
        <Button label={t('weighIns.retry')} variant="secondary" size="sm" onPress={() => void refresh(windows)} />
      </View>
    );
  } else if (editing !== null) {
    const { weighIn } = editing;
    body = (
      <View style={styles.part}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {weekdayDate(localDay(new Date(weighIn.measuredAt)))}
        </Text>
        <Stepper
          label={t('weighIn.label', { unit })}
          value={editing.value}
          unit={unit}
          step={weightStep}
          decimals={weightDecimals}
          fixed
          onChange={(next) => {
            setEditing({ weighIn, value: next });
            setProblem(null);
          }}
          onEmpty={() => setEditing({ weighIn, value: null })}
        />
        {said}
        <Button label={t('weighIns.save')} disabled={busy || editing.value === Number(weightInput(weighIn.kg, units))} onPress={() => correct(weighIn, editing.value)} />
        <Button label={t('weighIns.delete')} variant="destructive" disabled={busy} onPress={() => askDelete(weighIn)} />
        <Button label={t('weighIns.cancel')} variant="secondary" disabled={busy} onPress={() => setEditing(null)} />
      </View>
    );
  } else if (read.weighIns.length === 0) {
    body = <Text style={[styles.text, { color: color.textSecondary }]}>{t('weighIns.none')}</Text>;
  } else {
    body = (
      <View style={styles.part}>
        <Text style={[styles.small, { color: color.muted }]}>{t('weighIns.note')}</Text>
        {said}
        <ListGroup testID="weigh-ins">
          {read.weighIns.map((weighIn) => {
            const typed = weighIn.source === 'MANUAL';
            const open = () => (typed ? setEditing({ weighIn, value: Number(weightInput(weighIn.kg, units)) }) : askDelete(weighIn));
            return (
              <ListRow
                key={weighIn.id}
                label={weekdayDate(localDay(new Date(weighIn.measuredAt)))}
                value={formatWeight(weighIn.kg, units)}
                detail={typed ? undefined : t(`weighIns.source.${weighIn.source}`)}
                accessibilityHint={t(typed ? 'weighIns.editHint' : 'weighIns.deleteHint')}
                disabled={busy}
                navigates={typed}
                onPress={open}
              />
            );
          })}
        </ListGroup>
        <Button label={t('weighIns.earlier')} variant="secondary" size="sm" disabled={busy} onPress={() => void refresh(windows + 1)} />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <ScreenTitle>{t('weighIns.title')}</ScreenTitle>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  part: { gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  loading: { paddingVertical: tokens.space.xl },
});
