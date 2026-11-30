import { useFocusEffect } from 'expo-router';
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
 * the server and forgotten here), so the day is never without one. If the old one's answer is lost, the list is read again
 * before anything else is done: still there, the new one is taken back and it is said; gone, the correction stands. A
 * correction tried again goes under the same clientId, so a lost answer never leaves a copy (ADR-024). The first weigh-in,
 * the one onboarding sent, is put right the same way. One from Apple Health or brought in from it is deleted on the server
 * only, never changed: its number is Apple Health's, and the phone keeps its record so the next read of Apple Health does
 * not bring it back. A delete asks first. Read again whenever the page comes into view (the consent given meanwhile); a
 * read that a later one overtook changes nothing.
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
  // The newest read wins: an older answer arriving late never puts back a row deleted since.
  const latest = useRef(0);
  // A correction on its way, kept until it is settled: tried again, it goes under the same clientId.
  const correction = useRef<{ of: string; kg: number; clientId: string } | null>(null);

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
  // What is shown and how far back, for the callbacks that run later (kept in step after each render).
  const shown = useRef(read);
  useEffect(() => {
    shown.current = read;
  }, [read]);
  // A page further back that cannot be read keeps the rows already shown and says so.
  const refresh = useCallback(
    async (windows: number) => {
      const asked = ++latest.current;
      const now = await readWindows(windows);
      if (asked !== latest.current) return;
      if (now.state === 'failed' && shown.current.state === 'ready') {
        setProblem(t('weighIns.unread'));
        return;
      }
      setRead(now);
    },
    [readWindows, setProblem],
  );
  const windows = read.state === 'ready' ? read.windows : 1;
  const shownWindows = useRef(1);
  useEffect(() => {
    shownWindows.current = windows;
  }, [windows]);
  useFocusEffect(
    useCallback(() => {
      void refresh(shownWindows.current);
      return () => {
        latest.current++;
      };
    }, [refresh]),
  );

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

  const deleteOnServer = async (id: string) => (await api.DELETE('/v1/weigh-ins/{id}', { params: { path: { id } } })).response.status;
  // One typed: taken back by its server id, deleted there and forgotten here with any copy still waiting (ADR-074 Ek 2).
  // One from Apple Health: deleted on the server only; the phone keeps its record, so the next read of Apple Health, which
  // keeps a sample's id once, does not send it again.
  const remove = async (weighIn: WeighIn): Promise<'taken' | 'unknown'> => {
    if (weighIn.source !== 'MANUAL') {
      const status = await deleteOnServer(weighIn.id).catch(() => 0);
      return status === 204 || status === 404 ? 'taken' : 'unknown';
    }
    return (await takeBack(weighIn.clientId, deleteOnServer, weighIn.id)) === 'taken' ? 'taken' : 'unknown';
  };
  const removeOne = async (weighIn: WeighIn): Promise<boolean> => {
    if ((await remove(weighIn)) === 'taken') return true;
    setProblem(t('weighIns.failed'));
    return false;
  };
  // Whether the server still has it: the list read again over the window it is in.
  const stillThere = async (weighIn: WeighIn): Promise<boolean | null> => {
    const again = await readWindows(windows);
    return again.state === 'ready' ? again.weighIns.some((w) => w.id === weighIn.id) : null;
  };
  const askDelete = (weighIn: WeighIn) =>
    askFirst({
      title: t('weighIns.deleteAsk'),
      body: t('weighIns.deleteBody', { weight: formatWeight(weighIn.kg, units), date: weekdayDate(localDay(new Date(weighIn.measuredAt))) }),
      confirmLabel: t('weighIns.delete'),
      keepLabel: t('weighIns.keep'),
      onConfirm: () => void run(() => removeOne(weighIn)),
    });

  // The new weight at the same moment first, then the old one taken back; the new one taken back again if the old one stays.
  const correct = (weighIn: WeighIn, value: number | null) =>
    void run(async () => {
      const kg = value === null ? null : parseWeightKg(String(value), units);
      if (kg === null || !(kg > 0 && kg <= onboardingParams.weighInMaxKg)) {
        setProblem(t('weighIn.invalid'));
        return false;
      }
      const kept = correction.current;
      const clientId = kept !== null && kept.of === weighIn.id && kept.kg === kg ? kept.clientId : newClientId();
      correction.current = { of: weighIn.id, kg, clientId };
      const sent = await api.POST('/v1/weigh-ins', { body: { clientId, measuredAt: weighIn.measuredAt, kg, source: 'MANUAL' } });
      if (sent.data === undefined) {
        setProblem(t('weighIns.failed'));
        return false;
      }
      if ((await remove(weighIn)) === 'taken') {
        correction.current = null;
        return true;
      }
      // The old one's answer lost: asked before the new one is touched. Not known either way: both stay, said, to try again.
      const there = await stillThere(weighIn);
      if (there === false) {
        correction.current = null;
        return true;
      }
      if (there === true && (await deleteOnServer(sent.data.id).catch(() => 0)) === 204) correction.current = null;
      setProblem(t('weighIns.failed'));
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
    // None in the days read: said of those days, and the days before are still a tap away.
    body = (
      <View style={styles.part}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('weighIns.none')}</Text>
        {said}
        <Button label={t('weighIns.earlier')} variant="secondary" size="sm" disabled={busy} onPress={() => void refresh(windows + 1)} />
      </View>
    );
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
