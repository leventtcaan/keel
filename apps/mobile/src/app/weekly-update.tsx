import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { type CheckIn, loadCheckIn } from '@/checkIn/checkIn';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Panel } from '@/components/Panel';
import { ProblemText, announce } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t, tp } from '@/copy';
import { useBannerLift, useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { openDetail } from '@/settings/detail';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { applyCall, declineCall, variantOf } from '@/today/call';
import { ChangeRows } from '@/today/ChangeRows';
import { callEvidence } from '@/today/callEvidence';
import { callReasons } from '@/today/callReasons';
import { type CallRead, load, readCall, weekdayDate, needsProfile } from '@/today/today';
import { useWeek1 } from '@/today/useWeek1';
import { LockedUpdate } from '@/weeklyUpdate/LockedUpdate';
import { Questions } from '@/weeklyUpdate/Questions';
import { UpdateNumber } from '@/weeklyUpdate/UpdateNumber';
import { headlineOf, keepAgain, numbersOf, problemKey, standingOf, waysOf } from '@/weeklyUpdate/update';
import { WeeksChart } from '@/weeklyUpdate/WeeksChart';

type Decision = components['schemas']['Decision'];
type Read = { ask: CheckIn } | { update: CallRead };

/** The waits the person can end from here: weigh-ins for a trend, a waist for a rough body shape. */
const NEEDS_WEIGH_INS = 'decision.no_decision_yet.data_insufficient';
const NEEDS_WAIST = 'decision.no_decision_yet.fat_estimate_needed';

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

/**
 * The weekly update (K-1589, ADR-286): what the engine still has to ask, then its answer, on one screen. The old number and the new
 * one, one sentence of why with the weights it rests on, what else moved, and two ways on: "Use new plan" and "Keep my current plan",
 * each of which can be changed until the next update. The server puts a new plan in as it makes it (ADR-077 #3), so one already in
 * the plan is closed with "Done". `?id=` opens a past one, read only.
 */
export default function WeeklyUpdateScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { api, report, syncHealth } = useAppServices();
  const { color } = useTheme();
  const [read, setRead] = useState<Read | null>(null);
  const [reads, setReads] = useState(0);
  const again = useCallback(() => setReads((n) => n + 1), []);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    let live = true;
    const run = async (): Promise<Read> => {
      if (id !== undefined) return { update: readCall(await load(() => api.GET('/v1/decisions/{id}', { params: { path: { id } } }))) };
      // The scale's last days first (ADR-053 Ek 1), so the engine reads them; a Health that fails is reported and the update still opens.
      if (reads === 0) await syncHealth().catch((error: unknown) => report({ name: nameOf(error) }));
      const week = await loadCheckIn(api);
      if (week.state === 'ready' && !week.value.answered) return { ask: week.value };
      // Not known whether there are questions: last week's update never stands in for this week's.
      if (week.state === 'failed') return { update: week };
      return { update: readCall(await load(() => api.GET('/v1/decisions/current'))) };
    };
    void run().then((found) => {
      if (live) setRead(found);
    });
    return () => {
      live = false;
    };
  }, [api, id, reads, report, syncHealth]);

  // Back from the plans or the profile's questions: one shown locked, or waiting for them (K-1591), is read again. A ref, so the first focus reads nothing extra.
  const stale = useRef(false);
  useEffect(() => {
    stale.current = read !== null && 'update' in read && (read.update.state === 'locked' || needsProfile(read.update));
  }, [read]);
  useFocusEffect(
    useCallback(() => {
      if (stale.current) again();
    }, [again]),
  );

  let content: ReactNode;
  if (read === null) content = <ActivityIndicator accessible accessibilityLabel={t('weeklyUpdate.loading')} color={color.muted} style={styles.loading} />;
  else if ('ask' in read) {
    content = (
      <Questions
        key={read.ask.weekOf}
        week={read.ask}
        moved={moved}
        onMoved={() => {
          setMoved(true);
          again();
        }}
        onAnswered={again}
      />
    );
  } else if (read.update.state === 'ready') content = <Update decision={read.update.value} readOnly={id !== undefined} onChanged={again} />;
  else content = <NoUpdate read={read.update} onRetry={again} />;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      {content}
    </SafeAreaView>
  );
}

/** Nothing to show, and why: locked, no consent, before the first week has ended, or not read. */
function NoUpdate({ read, onRetry }: { read: Exclude<CallRead, { state: 'ready' }>; onRetry: () => void }) {
  const { color } = useTheme();
  const note = (key: string, action?: { label: string; onPress: () => void }) => {
    const button = action === undefined ? null : <Button label={action.label} variant="secondary" size="sm" onPress={action.onPress} />;
    return (
      <Panel>
        <Text style={[styles.text, { color: color.text }]}>{t(key)}</Text>
        {button}
      </Panel>
    );
  };
  let body: ReactNode;
  switch (read.state) {
    case 'locked':
      body = <LockedUpdate update={read.value} />;
      break;
    case 'subscription':
      body = note('weeklyUpdate.locked.line', { label: t('subscription.seePlans'), onPress: () => router.push('/paywall') });
      break;
    case 'consent':
      body = note('today.consent.body', { label: t('today.consent.open'), onPress: () => openDetail('consent') });
      break;
    case 'none':
      body = note('weeklyUpdate.notYet');
      break;
    case 'failed':
      body = needsProfile(read)
        ? note('finishProfile.update', { label: t('finishProfile.row'), onPress: () => router.push('/finish-profile') })
        : note('weeklyUpdate.failed', { label: t('weeklyUpdate.retry'), onPress: onRetry });
      break;
  }
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <ScreenTitle>{t('weeklyUpdate.title')}</ScreenTitle>
      {body}
    </ScrollView>
  );
}

/** How many weigh-ins the trend still needs, the server's count; null until it is known, and when it is ready. */
function useWeighInsLeft(asks: boolean): number | null {
  const { api } = useAppServices();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!asks) return;
    let live = true;
    void load(() => api.GET('/v1/weigh-ins/summary')).then((found) => {
      if (live && found.state === 'ready' && !found.value.trendReady) setLeft(Math.max(0, found.value.trendMinWeighIns - found.value.weighInCount));
    });
    return () => {
      live = false;
    };
  }, [api, asks]);
  return asks && left !== null && left > 0 ? left : null;
}

function Update({ decision, readOnly, onChanged }: { decision: Decision; readOnly: boolean; onChanged: () => void }) {
  const { api, report } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const { color } = useTheme();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [dockHeight, setDockHeight] = useState<number | null>(null);
  useBannerLift(dockHeight);
  // A ref, not state: two taps in the same moment share it.
  const sending = useRef(false);
  // The one that closes the first week picks training days (ADR-077 #4), with buttons of its own.
  const week1 = useWeek1(readOnly ? null : decision);
  const needsWeighIns = !readOnly && decision.copyKey === NEEDS_WEIGH_INS;
  const left = useWeighInsLeft(needsWeighIns);

  // Counted once for each update put in front of the person, with whether it moves the plan (ADR-230 #3).
  const viewed = useRef<string | null>(null);
  useEffect(() => {
    if (readOnly || viewed.current === decision.id) return;
    viewed.current = decision.id;
    track('CALL_VIEWED', { changed: variantOf(decision) === 'change' });
  }, [decision, readOnly]);

  const { main, also } = numbersOf(decision, units);

  // The plan kept: where it stands now is read again and said aloud too (VoiceOver, K-815); the banner says the other way.
  const toSay = useRef(false);
  useEffect(() => {
    if (!toSay.current) return;
    toSay.current = false;
    announce(standingOf(decision, units, false) ?? '');
  }, [decision, units]);

  async function change(how: 'use' | 'keep') {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (how === 'keep') {
        await declineCall(api, decision.id);
        toSay.current = true;
        onChanged();
      } else {
        await applyCall(api, decision.id);
        saved({ lead: t('weeklyUpdate.inUse'), ...(main === null ? {} : { detail: main.spoken }), undo: () => keepAgain(api, decision.id) });
        router.back();
      }
    } catch (error) {
      const name = nameOf(error);
      report({ name });
      setProblem(problemKey(name));
      // Past changing (409): read again, so no button stays that can do nothing.
      if (name === 'DeclineRefused' || name === 'ApplyRefused') onChanged();
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (week1?.changing) return week1.changing;

  // Everything below is built outside the JSX children (the raw-text guard reads them).
  const headline =
    main === null ? (
      <Text accessibilityRole="header" style={[styles.headline, { color: color.text }]}>
        {headlineOf(decision)}
      </Text>
    ) : (
      <UpdateNumber row={main} inPlan={decision.application.state === 'APPLIED'} />
    );
  const standingText = standingOf(decision, units, readOnly);
  const standing = standingText === null ? null : <Text style={[styles.text, { color: color.textSecondary }]}>{standingText}</Text>;
  const ways = waysOf(decision);
  const until =
    readOnly || !(ways.use || ways.keep) ? null : (
      <Text style={[styles.small, { color: color.muted }]}>{t('weeklyUpdate.until', { date: weekdayDate(decision.nextCallOn) })}</Text>
    );
  // One sentence of why: the engine's first reason that has words (one on the safety net gives none, ADR-028 #24).
  const reason = callReasons(decision, units).find((line) => line.text !== null)?.text ?? null;
  const evidence = callEvidence(decision, units);
  const why =
    reason === null ? null : (
      <Panel testID="update-why" title={t('weeklyUpdate.why')}>
        <Text style={[styles.text, { color: color.text }]}>{reason}</Text>
        {evidence === null ? null : <Text style={[styles.small, { color: color.muted }]}>{evidence}</Text>}
        <WeeksChart id={decision.id} />
      </Panel>
    );
  const rows = week1?.rows ?? also;
  const rest =
    rows.length === 0 ? null : (
      <Panel testID="update-also" title={t('weeklyUpdate.also')}>
        <ChangeRows rows={rows} flush />
      </Panel>
    );
  const waiting =
    decision.observationDays === undefined ? null : <Text style={[styles.text, { color: color.textSecondary }]}>{t('callScreen.observation', { days: decision.observationDays })}</Text>;
  const weighIns = left === null ? null : <Text style={[styles.text, { color: color.text }]}>{tp('callScreen.weighInsLeft', left)}</Text>;
  const date = weekdayDate(decision.nextCallOn);
  const footText =
    variantOf(decision) === 'wait' ? t('weeklyUpdate.footWaiting', { date }) : t('weeklyUpdate.foot', { level: t(`callScreen.level.${decision.confidence}`), date });
  const said = problem === null ? null : <ProblemText style={[styles.text, { color: color.text }]}>{t(problem)}</ProblemText>;

  let first: ReactNode = <Button label={t('weeklyUpdate.done')} onPress={() => router.back()} />;
  let second: ReactNode = null;
  if (needsWeighIns) {
    first = <Button label={t('callScreen.weighIn')} onPress={() => router.push('/weigh-in')} />;
    second = <Button label={t('weeklyUpdate.done')} variant="secondary" onPress={() => router.back()} />;
  } else if (!readOnly && decision.copyKey === NEEDS_WAIST) {
    first = <Button label={t('callScreen.addWaist')} onPress={() => router.push('/waist')} />;
    second = <Button label={t('weeklyUpdate.done')} variant="secondary" onPress={() => router.back()} />;
  } else if (decision.application.state === 'DECLINED') {
    second = <Button label={t('weeklyUpdate.use')} variant="secondary" disabled={busy} onPress={() => void change('use')} />;
  } else {
    if (ways.use) first = <Button label={t('weeklyUpdate.use')} disabled={busy} onPress={() => void change('use')} />;
    if (ways.keep) second = <Button label={t('weeklyUpdate.keep')} variant="secondary" disabled={busy} onPress={() => void change('keep')} />;
  }
  const dock = readOnly
    ? null
    : (week1?.dock ?? (
        <View style={styles.dock}>
          {first}
          {second}
        </View>
      ));
  return (
    <>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('weeklyUpdate.title')}</ScreenTitle>
        <Card testID="update-block">
          {headline}
          {standing}
          {weighIns}
          {until}
        </Card>
        {why}
        {rest}
        {waiting}
        <Text style={[styles.small, { color: color.muted }]}>{footText}</Text>
        {said}
        {week1?.note}
      </ScrollView>
      <View onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}>{dock}</View>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  loading: { paddingVertical: tokens.space.xl },
  headline: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  dock: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, paddingBottom: tokens.space.lg, gap: tokens.space.sm },
});
