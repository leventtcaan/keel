import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { GuideOverlay } from '@/guide/GuideOverlay';
import { useGuide } from '@/guide/GuideProvider';
import { workoutLine } from '@/guide/workoutLine';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useCoachOffered } from '@/coach/useCoachOffered';
import { CoachRow } from '@/today/CoachRow';
import { Hero } from '@/today/Hero';
import { PromptCard } from '@/today/PromptCard';
import { RecapCard } from '@/today/RecapCard';
import { StateCard } from '@/today/StateCard';
import type { TodayData } from '@/today/today';
import { ActionTile } from '@/today/ActionTile';
import { StepsCall } from '@/today/StepsCall';
import { TodayBlock } from '@/today/TodayBlock';
import { weightNumber } from '@/today/numbers';
import { TodayCard } from '@/today/TodayCard';
import { todayCardOf } from '@/today/todayWorkout';
import { useToday } from '@/today/useToday';
import { useUnits } from '@/services/ServicesProvider';
import { DaySheet } from '@/today/DaySheet';
import { dayView } from '@/today/dayView';
import { WeekStrip } from '@/today/WeekStrip';
import { BuildProgramPrompt } from '@/train/BuildProgramPrompt';
import { EmptyWorkout } from '@/train/EmptyWorkout';
import { todayFor } from '@/train/week';
import { todaySnapshot } from '@/widgets/fromToday';
import { homeWidgets } from '@/widgets/homeWidgets';
import { heroHasWeighIn } from '@/today/weighInWeek';
import { guideCallStep, heroOf, loggedDays, stripDays, trainedDays, weekHead, weekMonday } from '@/today/week';

type Program = components['schemas']['Program'];

/**
 * This week (K-969, ADR-077 #1, prototype #home and #home-mon): the week strip under the week's number and record, one
 * hero block (the first week, this week's call, Monday's "Open your call", a paused week, or the calls off without the
 * consent), the coach's one line under a call (ADR-092 Ek 2 #1), then today's numbers and workout. No paragraphs (ADR-069 #3, ADR-077 #1):
 * the consistency's parts, and the first weeks' words are off this screen; the coach's one question is a quiet row low on it (K-1276). Settings top right. Every week, date and count is the server's;
 * the phone lays its week out and counts the days to the dates it gave (ADR-077 Ek 2). A part that failed says so once.
 */
export default function TodayScreen() {
  const { color } = useTheme();
  // The first-use guide (K-1065): opened the first time the week is on the screen, and when Settings asked for it and This week is
  // back in view. The focus part comes first, so the week's own read on focus is the last to register.
  const guide = useGuide();
  const { arrive } = guide;
  // Only while This week is the screen in view: the guide is a layer over everything, so with the Welcome back screen on top it
  // would open over that one, pointing at parts nobody can see.
  const loadedRef = useRef(false);
  const focusedRef = useRef(false);
  // The same as state, for the guide's layer: drawn only while This week is the screen in view (a link may open another over it).
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      setFocused(true);
      if (loadedRef.current) arrive();
      return () => {
        focusedRef.current = false;
        setFocused(false);
      };
    }, [arrive]),
  );
  const { day, data, reload } = useToday();
  // The home and lock screen widgets (K-1391, ADR-191): what this read says, written for them; no call of their own to the server.
  useEffect(() => {
    if (data !== null) homeWidgets.show(todaySnapshot(data));
  }, [data]);
  const coachOffered = useCoachOffered(data !== null);
  const units = useUnits();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const loaded = data !== null;
  useEffect(() => {
    loadedRef.current = loaded;
    if (loaded && focusedRef.current) arrive();
  }, [loaded, arrive]);
  // The parts the guide points at, and the scroll it may move to bring one into view.
  const callRef = useRef<View>(null);
  const workoutRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const targets = useMemo(() => ({ call: callRef, workout: workoutRef }), []);
  const scroll = useMemo(() => ({ ref: scrollRef, y: scrollY }), []);
  // A change to today answered with the program as changed: shown at once, for the read it answered, while the week is
  // read again (Health, the queue, every part); the next read is the server's word again.
  const [answered, setAnswered] = useState<{ read: TodayData; program: Program } | null>(null);

  const parts = data === null ? [] : [data.consistency, data.decision, data.program, data.budget, ...(data.checkIn ? [data.checkIn] : [])];
  const failed = parts.some((part) => part.state === 'failed');
  const problem = failed ? (
    <View style={styles.note}>
      <Text style={[styles.text, { color: color.textSecondary }]}>{t('today.failed')}</Text>
      <Button label={t('today.retry')} variant="ghost" size="sm" onPress={reload} />
    </View>
  ) : null;

  let top = null;
  let daySheet = null;
  let guideLines: { workout?: string } = {};
  if (data !== null) {
    const monday = data.monday ?? weekMonday(data.consistency, data.program, day);
    const program = answered !== null && answered.read === data ? answered.program : data.program.state === 'ready' ? data.program.value : null;
    const sessions = program?.week ?? [];
    const hero = heroOf(data);
    // A state in force is the paused card on top; with none, its one quiet way in is at the foot, beside the weigh-in (ADR-098 #2: the
    // "+" is gone, so these two have their door here). The Monday check-in is the one hero: no second ask beside it.
    const stateCard = hero.kind === 'monday' ? null : <StateCard state={data.state} onChanged={reload} />;
    // The hero says the weigh-ins: the first week's always (the week's counter, or the count so far: ADR-111 Ek 3 #1), a call's with the counter.
    const counterInHero = hero.kind === 'firstWeek' || (hero.kind === 'call' && hero.weighInWeek !== undefined);
    const waiting = weightNumber(data.weight, units);
    const stateOnTop = data.state?.state === 'ready';
    // The coach's one mid-week question (K-1276), built outside the JSX (the raw-text guard reads JSX children).
    const question = data.prompts?.state === 'ready' ? <PromptCard read={data.prompts} /> : null;
    // Today as the training screens read it (src/train/week.ts › todayFor): the server's, the phone's day only without its
    // word (the program not read: the copy the Train tab keeps, or none). One today for the strip, the hero and the card.
    const read = answered !== null && answered.read === data ? { program: answered.program, kept: false } : (data.cardProgram ?? null);
    const kept = read?.kept === true;
    const now = data.readAt ?? new Date();
    const today = todayFor(read?.program ?? null, kept, now);
    // One door to the weigh-in in every state (K-1557): the hero's button while it has one (ADR-111 Ek 1 #2), else the tile at the foot (the
    // count reached, today weighed already, today outside the counter's days). Built outside the JSX (raw-text guard).
    const weighedToday = loggedDays(data.week?.weighIns).includes(today);
    const weighInTile = heroHasWeighIn(hero, today, weighedToday) ? null : (
      <ActionTile testID="week-action-weigh-in" icon="scalemass" label={t('thisWeek.foot.weighIn')} onPress={() => router.push('/weigh-in')} />
    );
    const card = todayCardOf({ program: read?.program ?? null, kept, records: data.records ?? [], now });
    // A workout with no program (ADR-286); one under way has its own card here, with its Continue.
    const emptyWorkout = card.kind === 'open' ? null : <EmptyWorkout underWay={false} />;
    // No program on the server (not one that could not be read): the training card's place is the way to build one (K-1037).
    const noProgram =
      data.program.state === 'none' ? (
        <Card testID="build-program-card">
          <BuildProgramPrompt />
          {emptyWorkout}
        </Card>
      ) : null;
    // The parts the guide points at are held in a view only where there is something to see: an empty one would still add a gap.
    const call =
      hero.kind === 'paused' || hero.kind === 'none' ? null : (
        <View ref={guideCallStep(hero) ? callRef : undefined} collapsable={false}>
          <Hero hero={hero} today={today} weighIns={waiting?.kind === 'waiting' ? waiting : null} weighedToday={weighedToday} onChanged={reload} />
        </View>
      );
    // The coach under the call (ADR-092 Ek 2 #1): only where there is a call to ask about, read or still locked.
    // Its box is free text, so it is there only while the server's model is on (K-1282).
    const coach = !coachOffered ? null : hero.kind === 'call' ? <CoachRow decisionId={hero.decision.id} /> : hero.kind === 'locked' ? <CoachRow /> : null;
    const workout =
      card.kind === 'none' ? null : (
        <View ref={workoutRef} collapsable={false}>
          <TodayCard
            card={card}
            program={read?.program ?? null}
            today={today}
            parts={data.todayParts}
            onChanged={(changed) => {
              if (changed !== null) setAnswered({ read: data, program: changed });
              reload();
            }}
          />
        </View>
      );
    guideLines = { workout: workoutLine(card, read?.program ?? null, today) };
    // Today's numbers right under the hero (K-1206): the food line with "Log", protein, steps and the weight trend are on the first screen.
    const numbers = <TodayBlock budget={data.budget} targets={data.targets} starting={data.starting} stepsToday={data.stepsToday} weight={data.weight} walk={data.walk} units={units} weighInsInHero={counterInHero} stepsCall={<StepsCall key={data.readAt?.getTime() ?? 0} onCounted={reload} />} />;
    const opened = openDay === null ? null : stripDays(monday, today, sessions, trainedDays(data.week?.workouts), loggedDays(data.week?.weighIns)).find((d) => d.date === openDay);
    if (opened !== undefined && opened !== null)
      daySheet = (
        <DaySheet
          day={opened}
          view={dayView(opened, program, data.week?.workouts.state === 'ready' ? data.week.workouts.value : [], units)}
          onClose={() => setOpenDay(null)}
        />
      );
    top = (
      <>
        <WeekStrip
          head={weekHead(data.consistency, data.firstWeeks)}
          days={stripDays(monday, today, sessions, trainedDays(data.week?.workouts), loggedDays(data.week?.weighIns))}
          onDay={(d) => setOpenDay(d.date)}
        />
        {/* A paused week is the state's own card ("I'm back"); back, its welcome stays until another state is read. With the
            check-in open the Monday block is the one hero: the check-in asks whether the state still holds (word budget). */}
        {stateOnTop ? stateCard : null}
        {/* A short gap without a log (ADR-278 #1): a light way to add context, set aside with one tap. */}
        <RecapCard readAt={data.readAt?.getTime() ?? 0} />
        {call}
        {coach}
        {numbers}
        {noProgram}
        {workout}
        {/* The coach's one question (K-1276, ADR-098 #4): low on the screen, off the first view; an answer never changes the call (U2). */}
        {question}
        <View testID="week-foot" style={styles.foot}>
          {weighInTile}
          {stateOnTop ? null : stateCard}
        </View>
      </>
    );
  }

  return (
    // Bottom edge too: inside native tabs the bottom inset includes the tab bar, so the "+" floats above it (K-1050).
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <View style={styles.frame}>
        <ScrollView testID="this-week-scroll" ref={scrollRef} contentContainerStyle={styles.body} scrollEventThrottle={16} onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
          }}>
          <View style={styles.head}>
            <ScreenTitle>{t('screens.today.title')}</ScreenTitle>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('thisWeek.settings')}
              onPress={() => router.push('/settings')}
              style={({ pressed }) => [styles.gear, { backgroundColor: color.surface }, pressed && styles.dim]}>
              <SymbolView name="gearshape" size={tokens.type.heading} tintColor={color.text} />
            </Pressable>
          </View>
          {problem}
          {top}
        </ScrollView>
        {daySheet}
        <GuideOverlay targets={targets} scroll={scroll} lines={guideLines} active={focused} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.size.touch / 2, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: tokens.opacity.dim },
  note: { gap: tokens.space.sm },
  // Two tiles side by side (ADR-111 #2); at a large text size they stack, never squeezed.
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
  frame: { flex: 1 },
});
