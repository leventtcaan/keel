import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { DecisionBlock } from '@/components/DecisionBlock';
import { Panel } from '@/components/Panel';
import { RangeText } from '@/components/RangeText';
import { shortDate } from '@/train/program';
import { TrendLine } from '@/components/TrendLine';
import { ProblemText, announce } from '@/components/ProblemText';
import { t, tp } from '@/copy';
import { useBannerLift, useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { TrendCount } from '@/weighIn/TrendCount';
import { nearestScenario } from '@/projection/projection';
import { formatWeight, unitOf, weightInput, weightNumber } from '@/units/units';
import { appliedSave, applyCall, callFace, declineCall, variantOf } from '@/today/call';
import { CallHelp } from '@/today/CallHelp';
import { track } from '@/telemetry/track';
import { ChangeRows } from '@/today/ChangeRows';
import { changeRows } from '@/today/callChanges';
import { callEvidence } from '@/today/callEvidence';
import { callReasons } from '@/today/callReasons';
import { SourceMark } from '@/today/SourceMark';
import { useWeek1 } from '@/today/useWeek1';
import { LockedCallView } from '@/today/LockedCallView';
import { PracticeRow } from '@/today/PracticeRow';
import { type CallRead, type Loaded, labelKey, load, localDay, readCall, weekdayDate } from '@/today/today';
import { daysBetween } from '@/today/week';
import { openDetail } from '@/settings/detail';

type Decision = components['schemas']['Decision'];

/** The wait for weigh-ins (rule data_insufficient): the one "not yet" the user can do something about from here (K-1045, T-9). */
const NEEDS_WEIGH_INS = 'decision.no_decision_yet.data_insufficient';
/** The wait for a body shape read (rule fat_estimate_needed): a waist is what ends it (K-1272, ADR-098 #4). */
const NEEDS_WAIST = 'decision.no_decision_yet.fat_estimate_needed';

/**
 * Two reasons on the call (ADR-077 #3: the data and the rule); the rest stay on record. The call that closes the first
 * week says when food and weight start in the second one's place (prototype #week1).
 */
const REASONS_SHOWN = 2;

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');
// No connection is the user's to fix; a 409 is the call past changing; anything else is ours, worth another try.
const SAID: Record<string, string> = {
  NoConnection: 'callScreen.keepFailed',
  DeclineRefused: 'callScreen.keepRefused',
  DeclineFailed: 'callScreen.keepError',
  ApplyRefused: 'today.call.applyRefused',
  ApplyFailed: 'today.call.applyError',
};

/**
 * The call (K-978, ADR-077 #3, prototype #call), one layer: its label and its one line, where the plan stands ("In this
 * week's plan", or kept off it), two reasons each with its kind of source (U14), the confidence and the next call's date
 * (U3's four parts), Got it, and the one second way the server allows: "Keep last week's plan" (K-963; never on a call
 * resting on the safety net, U13), or "Use this call" back. After a change the call is read again, so the screen shows
 * what changed. `?id=` opens a past call (Progress › Calls) on the same screen, read only. The call rises into place
 * once, as the prototype does, unless Reduce Motion is on.
 */
export default function CallScreen() {
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const readOnly = id !== undefined;
  const { api, report, projectionSwitch } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const { color } = useTheme();
  const reduce = useReduceMotion();
  const [call, setCall] = useState<CallRead | null>(null);
  const [busy, setBusy] = useState(false);
  // The dock's height: the "Call applied" banner stands above it (K-1521, O23).
  const [dockHeight, setDockHeight] = useState<number | null>(null);
  useBannerLift(dockHeight);
  // Not changed, said for one read of the call: the one it happened on (no connection: nothing new to read), or, for the
  // server's "not now" (409), the read that follows (`next`), so the note speaks of the call as it now is.
  const [failed, setFailed] = useState<{ read: Decision | 'next'; from: CallRead | null; key: string } | null>(null);
  if (failed?.read === 'next' && call !== failed.from && call?.state === 'ready') setFailed({ ...failed, read: call.value });
  // A ref, not state: two taps in the same moment both see state from before either ran, a ref they share.
  const sending = useRef(false);
  // The call that closes the first week picks days (K-978, ADR-077 #4); every other call, none.
  const week1 = useWeek1(call?.state === 'ready' && !readOnly ? call.value : null);
  // Changed: the read that follows says the call's new standing aloud (VoiceOver, K-815).
  const toSay = useRef<CallRead | null | undefined>(undefined);

  // The count of weigh-ins the trend still needs, the one Progress shows (GET /v1/weigh-ins/summary): read only while the call
  // waits for weigh-ins and is the current one, never for a past call opened read only.
  const [weighIns, setWeighIns] = useState<Loaded<components['schemas']['WeighInSummary']> | null>(null);
  const needsWeighIns = !readOnly && call?.state === 'ready' && call.value.copyKey === NEEDS_WEIGH_INS;

  // Read on arrival and again after a change or on asking; an answer landing after the screen left is dropped.
  const [reads, setReads] = useState(0);
  const read = () => setReads((n) => n + 1);
  // Back from the plans (ADR-091 Ek 7 #4): a call shown locked is read again, so one just bought shows as the call. A ref, so the
  // first focus (nothing read yet) reads nothing extra.
  const lockedShown = useRef(false);
  useEffect(() => {
    lockedShown.current = call?.state === 'locked';
  }, [call]);
  useFocusEffect(
    useCallback(() => {
      if (lockedShown.current) read();
    }, []),
  );
  useEffect(() => {
    let live = true;
    void load(() => (id === undefined ? api.GET('/v1/decisions/current') : api.GET('/v1/decisions/{id}', { params: { path: { id } } }))).then((found) => {
      if (live) setCall(readCall(found));
    });
    return () => {
      live = false;
    };
  }, [api, id, reads]);

  useEffect(() => {
    if (!needsWeighIns) return;
    let live = true;
    void load(() => api.GET('/v1/weigh-ins/summary')).then((found) => {
      if (live) setWeighIns(found);
    });
    return () => {
      live = false;
    };
  }, [api, needsWeighIns, reads]);

  // The weeks the call read (GET /v1/decisions/{id}/basis, as Why this call reads them), drawn as a small chart (9c-4a). Not
  // there (no subscription, no consent, none): no chart, the call stands as it is.
  const [basis, setBasis] = useState<{ id: string; weeks: number[]; ends: string[]; adherence?: number } | null>(null);
  const [chartWidth, setChartWidth] = useState(0);
  const readId = call?.state === 'ready' ? call.value.id : null;
  useEffect(() => {
    if (readId === null) return;
    let live = true;
    void load(() => api.GET('/v1/decisions/{id}/basis', { params: { path: { id: readId } } })).then((found) => {
      if (live)
        setBasis(
          found.state === 'ready'
            ? { id: readId, weeks: found.value.weeks.map((week) => week.kg), ends: found.value.weeks.map((week) => week.ends), adherence: found.value.adherence }
            : null,
        );
    });
    return () => {
      live = false;
    };
  }, [api, readId]);

  // Where the plan leads (ADR-094 Ek 1, 9c-4b): the server's projection, only while the person has it turned on (its
  // health gate, ADR-050: off, it is not even asked for) and only for this week's call, never a past one opened read only.
  const [projection, setProjection] = useState<components['schemas']['Projection'] | null>(null);
  const projectionOn = !readOnly && readId !== null && projectionSwitch.on();
  useEffect(() => {
    // Off, nothing is asked; the box itself also needs the switch on to show (below), so an earlier read never shows with it off.
    if (!projectionOn) return;
    let live = true;
    void load(() => api.GET('/v1/projection')).then((found) => {
      if (live) setProjection(found.state === 'ready' ? found.value : null);
    });
    return () => {
      live = false;
    };
  }, [api, projectionOn]);

  const [rise] = useState(() => new Animated.Value(0));
  const shown = call?.state === 'ready';
  useEffect(() => {
    if (!shown) return;
    if (reduce) rise.setValue(1);
    else Animated.timing(rise, { toValue: 1, duration: tokens.motion.revealMs, useNativeDriver: true }).start();
  }, [shown, reduce, rise]);

  useEffect(() => {
    if (toSay.current === undefined || call === toSay.current || call?.state !== 'ready') return;
    toSay.current = undefined;
    const foot = callFace(call.value, readOnly).foot;
    if (foot !== null) announce(t(`callScreen.${foot}`));
  }, [call, readOnly]);

  // This week's call was put in front of the person: counted once per call, with whether it moves the plan (ADR-230 #3).
  const viewed = useRef<string | null>(null);
  useEffect(() => {
    if (readOnly || call?.state !== 'ready' || viewed.current === call.value.id) return;
    viewed.current = call.value.id;
    track('CALL_VIEWED', { changed: variantOf(call.value) === 'change' });
  }, [call, readOnly]);

  async function change(decision: Decision, how: 'keep' | 'use') {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await (how === 'keep' ? declineCall(api, decision.id) : applyCall(api, decision.id));
      if (how === 'use') saved(appliedSave(api, decision, units));
      setFailed(null);
      toSay.current = call;
      read();
    } catch (error) {
      const name = nameOf(error);
      report({ name });
      const key = how === 'use' && name === 'NoConnection' ? 'today.call.applyFailed' : (SAID[name] ?? 'callScreen.keepError');
      // Past changing (409): read the call again, so no button stays that cannot do anything; then say why.
      if (name === 'DeclineRefused' || name === 'ApplyRefused') {
        setFailed({ read: 'next', from: call, key });
        read();
      } else {
        setFailed({ read: decision, from: call, key });
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const note = (key: string, action?: { label: string; onPress: () => void }) => {
    // Built outside the JSX children (the raw-text guard reads them).
    const button = action === undefined ? null : <Button label={action.label} variant="secondary" size="sm" onPress={action.onPress} />;
    return (
      <Panel>
        <Text style={[styles.text, { color: color.text }]}>{t(key)}</Text>
        {button}
      </Panel>
    );
  };
  let body = null;
  let dock = null;
  if (call?.state === 'consent') body = note('today.consent.body', { label: t('today.consent.open'), onPress: () => openDetail('consent') });
  else if (call?.state === 'subscription') body = note('callScreen.subscription', { label: t('subscription.seePlans'), onPress: () => router.push('/paywall') });
  else if (call?.state === 'locked') {
    // The ledger is free and one tap away here too (K-1458, ADR-251): not from the ledger itself, which is one step back. Built outside
    // the JSX children (the raw-text guard reads them).
    const toLedger = from === 'ledger' ? null : <Button label={t('progress.calls.ledgerOpen')} variant="text" size="sm" onPress={() => router.push('/ledger')} />;
    body = (
      <>
        <LockedCallView call={call.value} hero />
        {toLedger}
      </>
    );
  }
  else if (call?.state === 'none') body = note('callScreen.none');
  else if (call?.state === 'failed') body = note('callScreen.failed', { label: t('callScreen.retry'), onPress: read });
  else if (call?.state === 'ready') {
    const decision = call.value;
    const face = callFace(decision, readOnly);
    const waits = decision.action.type === 'NO_DECISION_YET';
    // The one question about the call (ADR-230 #6): after the person acted on it (used it, or kept last week's plan), or read a call that
    // changes nothing. Never for a call that waits, one opened read only, or the first week's (its days are still to be picked).
    const variant = variantOf(decision);
    const acted = variant === 'wait' ? false : variant === 'change' ? decision.application.state === 'APPLIED' || decision.application.state === 'DECLINED' : true;
    const askHelp = !readOnly && !week1 && acted;
    const movesPlan = variant === 'change';
    // The wait for a body shape read (ADR-027 item 11b): the one "not yet" a waist answers, asked for on this week's call only (K-1272).
    const waitsForWaist = !readOnly && decision.copyKey === NEEDS_WAIST;
    // Built outside the JSX children (the raw-text guard reads them).
    const tick = face.foot === 'inPlan' ? <SymbolView name="checkmark" size={tokens.type.body} tintColor={color.accentInk} weight="bold" /> : null;
    // Set apart by space, not a ruled line (ADR-094 §3).
    const foot =
      face.foot === null ? null : (
        <View style={styles.foot}>
          {tick}
          <Text style={[styles.small, { color: color.decisionTextSecondary }]}>{t(`callScreen.${face.foot}`)}</Text>
        </View>
      );
    // What a call that changes nothing read, in the server's numbers (K-1278, ADR-098 #5): one line under it.
    const evidenceText = callEvidence(decision, units);
    const evidence =
      evidenceText === null ? null : (
        <Text testID="call-evidence" style={[styles.small, { color: color.textSecondary }]}>
          {evidenceText}
        </Text>
      );
    const waitsDays = decision.observationDays;
    const reasons = callReasons(decision, units)
      .slice(0, waitsDays === undefined ? REASONS_SHOWN : REASONS_SHOWN - 1)
      .map((line, i) => (
        <View key={i} style={[styles.reason, i > 0 && { borderTopWidth: tokens.border.hairline, borderTopColor: color.line }]}>
          <SourceMark tag={line.tag} spoken={line.text !== null} />
          {/* A reason with no sentence (the safety net) says its kind of source in words: there is nothing else to read. */}
          <Text style={[styles.text, styles.sentence, { color: color.text }]}>{line.text ?? t(`today.call.source.${line.tag}`)}</Text>
        </View>
      ));
    const observation =
      waitsDays === undefined ? null : (
        <View style={[styles.waits, reasons.length > 0 && { borderTopWidth: tokens.border.hairline, borderTopColor: color.line }]}>
          <SymbolView name="clock" size={tokens.type.body} tintColor={color.muted} />
          <Text style={[styles.text, { color: color.text }]}>{t('callScreen.observation', { days: waitsDays })}</Text>
        </View>
      );
    // How many weigh-ins are still needed, in words and as the segments Progress and the weigh-in screen draw. Only with the
    // server's count and the trend not ready; a count that could not be read is not guessed.
    const summary = needsWeighIns && weighIns?.state === 'ready' && !weighIns.value.trendReady ? weighIns.value : null;
    const left = summary === null ? 0 : Math.max(0, summary.trendMinWeighIns - summary.weighInCount);
    const weighInsLeft =
      summary === null || left === 0 ? null : (
        <View testID="weigh-ins-left" style={styles.left}>
          <Text style={[styles.text, styles.strong, { color: color.text }]}>{t(left === 1 ? 'callScreen.weighInsLeft.one' : 'callScreen.weighInsLeft.other', { count: left })}</Text>
          <TrendCount count={summary.weighInCount} min={summary.trendMinWeighIns} />
        </View>
      );
    // One way to the coach about this call (ADR-092 #7); its starter questions are in the coach itself. Counted in the screen's words.
    // The six weeks the call read, the server's numbers: the first and the latest labelled, nothing worked out here (U1).
    const weeks = basis?.id === decision.id && basis.weeks.length >= 2 ? basis.weeks : null;
    // The chart's time axis (ADR-273): the first and the latest week's last day, under the line's two ends; the server's days.
    const ends = weeks !== null && basis !== null && basis.ends.length === basis.weeks.length ? basis.ends : null;
    const axis =
      ends === null ? null : (
        <View testID="call-weeks-axis" style={[styles.chartEnds, styles.axis, { borderTopColor: color.line }]}>
          <Text style={[styles.tiny, { color: color.muted }]}>{shortDate(ends[0])}</Text>
          <Text style={[styles.tiny, { color: color.muted }]}>{shortDate(ends[ends.length - 1])}</Text>
        </View>
      );
    const chart =
      weeks === null ? null : (
        // One element for VoiceOver: what the weeks went from and to, in words (the drawing and its two labels are not read apart).
        <View
          testID="call-weeks"
          accessible
          accessibilityLabel={[
            t('callScreen.weeksSpoken', { weeks: weeks.length - 1, first: formatWeight(weeks[0], units), latest: formatWeight(weeks[weeks.length - 1], units) }),
            ...(ends === null ? [] : [t('callScreen.weeksAxis', { first: shortDate(ends[0]), latest: shortDate(ends[ends.length - 1]) })]),
          ].join('. ')}
          style={[styles.chart, { backgroundColor: color.tintTime }]}
          onLayout={(e) => setChartWidth(e.nativeEvent.layout.width - 2 * tokens.space.md)}>
          {/* The chart's height is kept from the start, so nothing under it moves once its width is known. */}
          <View testID="call-weeks-box" style={styles.chartBox}>{chartWidth > 0 ? <TrendLine points={weeks} width={chartWidth} height={tokens.size.callChartHeight} /> : null}</View>
          {axis}
          <View style={styles.chartEnds}>
            <Text style={[styles.small, { color: color.textSecondary }]}>{weightNumber(weeks[0], units)}</Text>
            <Text style={[styles.small, styles.strong, { color: color.text }]}>{formatWeight(weeks[weeks.length - 1], units)}</Text>
          </View>
        </View>
      );
    // "In 8 weeks": the scenario nearest the share of planned days the person kept, as a range (U5), its share said under it.
    const scenario =
      projectionOn && projection?.shown === true && projection.on !== undefined ? nearestScenario(projection.scenarios ?? [], basis?.id === decision.id ? basis.adherence : undefined) : undefined;
    const weeksAhead = projection?.on === undefined ? 0 : Math.round(daysBetween(localDay(new Date()), projection.on) / 7);
    const ahead =
      scenario === undefined || weeksAhead <= 0 ? null : (
        <View testID="call-ahead" style={[styles.ahead, { backgroundColor: color.tintDay }]}>
          <Text style={[styles.small, styles.strong, { color: color.textSecondary }]}>{tp('callScreen.ahead', weeksAhead)}</Text>
          <RangeText low={Number(weightInput(scenario.lowKg, units))} high={Number(weightInput(scenario.highKg, units))} unit={unitOf(units)} />
          <Text style={[styles.small, { color: color.muted }]}>{t('projection.view.scenario', { pct: Math.round(scenario.adherence * 100) })}</Text>
        </View>
      );
    const changes = week1?.rows ?? changeRows(decision, units);
    const waistButton = <Button label={t('callScreen.addWaist')} variant="text" size="sm" onPress={() => router.push('/waist')} />;
    // Every call and what came after it (K-1452, ADR-251); not from the ledger itself, which is one step back.
    const toLedger = from === 'ledger' ? null : <Button label={t('progress.calls.ledgerOpen')} variant="text" size="sm" onPress={() => router.push('/ledger')} />;
    const askButton = <Button label={t('coach.askAbout')} variant="secondary" size="sm" onPress={() => router.push({ pathname: '/coach', params: { decisionId: decision.id } })} />;
    // The confidence inside the hero, one line and what it means under it (ADR-273): the engine's density rule (K-112) in words, no
    // number. A call that waits has none. Built outside the JSX children (the raw-text guard reads them).
    const confidence = waits ? null : (
      <View style={styles.confidence}>
        <Text testID="call-confidence" style={[styles.small, styles.strong, { color: color.decisionText }]}>
          {t('callScreen.confidence', { level: t(`callScreen.level.${decision.confidence}`) })}
        </Text>
        <Text testID="call-confidence-means" style={[styles.small, { color: color.decisionTextSecondary }]}>
          {t(`callScreen.confidenceMeans.${decision.confidence}`)}
        </Text>
      </View>
    );
    const nextCall = t('callScreen.nextCall', { date: weekdayDate(decision.nextCallOn) });
    body = (
      <>
        <Animated.View
          style={{ opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [tokens.motion.revealRise, 0] }) }] }}>
          {/* The date it was made is the hero's eyebrow, the confidence sits inside it (the call's own words, not grey lines above it). */}
          <DecisionBlock testID="call-block" hero eyebrow={weekdayDate(decision.madeOn)} title={t(labelKey(decision.copyKey))}>
            <Text style={[styles.line, { color: color.decisionTextSecondary }]}>{t(`${decision.copyKey}.title`)}</Text>
            {foot}
            {confidence}
          </DecisionBlock>
        </Animated.View>
        {evidence}
        {chart}
        {changes.length === 0 ? null : (
          <Panel title={t('callScreen.section.change')}>
            <ChangeRows rows={changes} flush />
            {/* Where the call lands in the day (K-1217): this week's call only, never a past one opened read only. */}
            {readOnly ? null : <PracticeRow decision={decision} />}
          </Panel>
        )}
        {changes.length === 0 && !readOnly ? <PracticeRow decision={decision} /> : null}
        {reasons.length === 0 && observation === null ? null : (
          <Panel title={t('callScreen.section.why')}>
            {reasons}
            {observation}
          </Panel>
        )}
        {weighInsLeft}
        {ahead}
        {/* One quiet row: the next call's date, then the ways on (K-1511). */}
        <View style={styles.meta}>
          <Text style={[styles.small, styles.strong, { color: color.text }]}>{nextCall}</Text>
          {toLedger}
          {waitsForWaist ? waistButton : null}
        </View>
        {waits ? null : askButton}
        {failed?.read === decision ? <ProblemText style={[styles.small, { color: color.text }]}>{t(failed.key)}</ProblemText> : null}
        {week1?.note}
        {askHelp ? <CallHelp key={decision.id} callId={decision.id} changed={movesPlan} /> : null}
      </>
    );
    const second = face.second;
    // One primary action (K-1013): "Use this call" while the call is not applied yet (pending), "Got it" otherwise. A call the
    // user kept off the plan is offered back quietly: no pressure on a choice they made (U2).
    const using = second === 'use' && decision.application.state === 'PENDING';
    const secondWay =
      second === null ? null : (
        <Button
          label={t(second === 'keep' ? 'callScreen.keep' : 'callScreen.use')}
          variant={using ? 'primary' : 'secondary'}
          disabled={busy}
          onPress={() => void change(decision, second)}
        />
      );
    // Waiting on weigh-ins, the one primary is the way to them; "Got it" only leaves (T-9).
    const toScale = needsWeighIns;
    const gotIt = <Button label={t('callScreen.gotIt')} variant={using || toScale ? 'secondary' : 'primary'} onPress={() => router.back()} />;
    const weighIn = toScale ? <Button label={t('callScreen.weighIn')} onPress={() => router.push('/weigh-in')} /> : null;
    dock =
      week1?.dock ??
      (readOnly ? null : (
        <View testID="call-dock" style={[styles.dock, { borderTopColor: color.line }]}>
          {weighIn ?? (using ? secondWay : gotIt)}
          {weighIn ? gotIt : using ? gotIt : secondWay}
        </View>
      ));
  }

  if (week1?.changing) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
        {week1.changing}
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        {body}
      </ScrollView>
      <View onLayout={(e) => setDockHeight(e.nativeEvent.layout.height)}>{dock}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  left: { gap: tokens.space.sm },
  strong: { fontWeight: tokens.weight.semibold },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  line: { fontSize: tokens.type.body },
  sentence: { flex: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingTop: tokens.space.xs },
  chart: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  chartBox: { height: tokens.size.callChartHeight },
  ahead: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.xs },
  chartEnds: { flexDirection: 'row', justifyContent: 'space-between' },
  axis: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.xs },
  tiny: { fontSize: tokens.type.label, fontVariant: ['tabular-nums'] },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm, paddingVertical: tokens.space.sm },
  waits: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.sm },
  confidence: { gap: tokens.space.xs, paddingTop: tokens.space.xs },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: tokens.space.md, rowGap: tokens.space.xs },
  // A hairline over the buttons (son cila, ADR-260 #2): the scroll's last line meets an edge, not a half-cut chip under a button.
  dock: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, paddingBottom: tokens.space.lg, gap: tokens.space.sm, borderTopWidth: tokens.border.hairline },
});
