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
import { StateCard } from '@/today/StateCard';
import type { TodayData } from '@/today/today';
import { stepsNumber, weightNumber } from '@/today/numbers';
import { TodayCard } from '@/today/TodayCard';
import { TodayFood } from '@/today/TodayFood';
import { TodayWeight } from '@/today/TodayWeight';
import { UpdateCard, updateDoor } from '@/today/UpdateCard';
import { todayCardOf } from '@/today/todayWorkout';
import { useToday } from '@/today/useToday';
import { useUnits } from '@/services/ServicesProvider';
import { DaySheet } from '@/today/DaySheet';
import { DayStrip } from '@/today/DayStrip';
import { dayView } from '@/today/dayView';
import { BuildProgramPrompt } from '@/train/BuildProgramPrompt';
import { EmptyWorkout } from '@/train/EmptyWorkout';
import { todayFor } from '@/train/week';
import { todaySnapshot } from '@/widgets/fromToday';
import { homeWidgets } from '@/widgets/homeWidgets';
import { heroOf, loggedDays, stripDays, trainedDays, weekMonday } from '@/today/week';

type Program = components['schemas']['Program'];

/**
 * Today (ADR-286, ADR-288): the two things one logs, a tap away. The week's days; the weekly update, only when there is one to open; today's
 * workout; today's food; weight. No other card: a week paused by the user is the one exception, since "I'm back" is on it. Every week, date
 * and number is the server's. A part that failed says so once.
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
    const stateOnTop = data.state?.state === 'ready';
    const stateCard = stateOnTop ? <StateCard state={data.state} onChanged={reload} /> : null;
    // Today as the training screens read it (src/train/week.ts › todayFor): the server's, the phone's day only without its
    // word (the program not read: the copy the Train tab keeps, or none). One today for the strip, the hero and the card.
    const read = answered !== null && answered.read === data ? { program: answered.program, kept: false } : (data.cardProgram ?? null);
    const kept = read?.kept === true;
    const now = data.readAt ?? new Date();
    const today = todayFor(read?.program ?? null, kept, now);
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
      ) : card.kind === 'none' ? (
        // The program could not be read and the phone keeps none: a workout still starts.
        <Card testID="empty-workout-card">{emptyWorkout}</Card>
      ) : null;
    const door = updateDoor(hero);
    // Held in a view for the guide only where there is something to see: an empty one would still add a gap.
    const update =
      door === null ? null : (
        <View ref={callRef} collapsable={false}>
          <UpdateCard onOpen={door} />
        </View>
      );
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
        <DayStrip days={stripDays(monday, today, sessions, trainedDays(data.week?.workouts), loggedDays(data.week?.weighIns))} onDay={(d) => setOpenDay(d.date)} />
        {stateCard}
        {update}
        {noProgram}
        {workout}
        <TodayFood budget={data.budget} targets={data.targets} />
        <TodayWeight weight={weightNumber(data.weight, units)} steps={stepsNumber(data.targets, data.starting, data.stepsToday)} units={units} />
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
  text: { fontSize: tokens.type.body },
  frame: { flex: 1 },
});
