import { Text } from '@/components/Text';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutEndAd, mayHaveAd } from '@/ads/WorkoutEndAd';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { MuscleMap } from '@/components/MuscleMap';
import { announce } from '@/components/ProblemText';
import { t } from '@/copy';
import { reviewParams } from '@/review/reviewPrompt';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { readCardFacts, useShareCards } from '@/share/ShareCards';
import { type StickerFacts, stickersFor } from '@/share/stickers';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { LockScreenOffer } from '@/train/LockScreenOffer';
import type { Figure } from '@/train/demo';
import { phoneFinish } from '@/train/doneSessions';
import { haptics } from '@/train/haptics';
import { dayName, exerciseName } from '@/train/program';
import { MovedCard } from '@/train/MovedCard';
import { NextTimeCard } from '@/train/NextTimeCard';
import { SessionNote } from '@/train/SessionNote';
import { setText } from '@/train/session';
import type { Move } from '@/train/trainData';
import { type WorkoutEnd, loadWorkoutEnd } from '@/train/workoutEnd';
import { type UnitSystem, formatLoad } from '@/units/units';

type Schemas = components['schemas'];

/**
 * The workout's end (K-974, ADR-075 #7; prototype `#summary`), in the person's own theme (K-1510, ADR-094 Ek 10). "Workout complete"
 * with its mark (still under Reduce Motion), the session's day; the cards to share (K-1590, ADR-288), swiped through,
 * which say the server's numbers (the minutes of active time, kg lifted over the working sets, the working sets; no energy: it is not read
 * from Apple Health, K-1271) and the record or the baseline; what goes up next time; the records the card has no room for; the change
 * against the same day last time, only when it is up; what moved per move (the server's words for it, a lighter day said calmly); the
 * muscles worked, on the one muscle map; this week's
 * sessions as segments; at the foot Done and Share, which hands over the card shown. A record is felt (haptics, Ek 5); nothing else is. No e1RM, no badge, no points.
 * Route `/workout-end?workout=<clientId>`. Until the workout reaches the server, the hero and a way to try again: the
 * phone counts nothing.
 * The app's one ad (K-1554, ADR-283; off without its ids) is the last thing on the screen, under Done and Share: for that person
 * the two stand at the end of the page instead of at its foot, or the ad would sit right on top of them. Whether they do is settled
 * once, as the numbers come, so nothing moves under a finger later.
 */
export default function WorkoutEndScreen() {
  const services = useAppServices();
  const units = useUnits();
  const { workout } = useLocalSearchParams<{ workout: string }>();
  const [end, setEnd] = useState<WorkoutEnd | null>(null);
  const [figure, setFigure] = useState<Figure>('male');
  const [withAd, setWithAd] = useState(false);
  const felt = useRef(false);
  // The finish is counted once (K-1254); the rating request waits a moment, and leaving the screen cancels it.
  const counted = useRef(false);
  const rating = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
      if (rating.current !== null) clearTimeout(rating.current);
    };
  }, []);
  // Asked beside the workout's own read and never waited for: not answered by the time the numbers come, there is no ad.
  const adAllowed = useRef(false);
  useEffect(() => {
    mayHaveAd(services).then((may) => (adAllowed.current = may), () => undefined);
  }, [services]);
  // One read at a time: Try again tapped twice reads once.
  const reading = useRef(false);

  // `quiet`: a read on coming back to the front (from the meal log): what shows is kept unless the new read is whole, and nothing is announced.
  const load = useCallback(
    (quiet: boolean) => {
      if (reading.current) return;
      reading.current = true;
      void loadWorkoutEnd(services, workout)
        .catch((): WorkoutEnd => ({ kind: 'failed', problem: 'ServerError' }))
        .then((answer) => {
          reading.current = false;
          if (quiet && answer.kind !== 'ready') return;
          setEnd(answer);
          if (quiet) return;
          // Only once the server has the workout, and never beside a new best: that is the celebration, and the only finish after which
          // Apple's rating prompt is asked for (nothing says when it is up or gone).
          setWithAd(answer.kind === 'ready' && adAllowed.current && !hasNewBest(answer));
          // VoiceOver hears what came: the numbers, or why they wait.
          announce(t(answer.kind === 'ready' ? 'workoutEnd.ready' : answer.kind === 'pending' ? 'workoutEnd.pending' : 'workoutEnd.failed'));
          if (answer.kind !== 'ready' || counted.current) return;
          counted.current = true;
          const newBest = hasNewBest(answer);
          // The record is felt once, when it is first shown.
          if (newBest && !felt.current) {
            felt.current = true;
            haptics.record();
          }
          // The finish counts toward asking for a rating; with a new best, Apple's prompt may be asked for a moment after the
          // screen is seen, never from a tap (K-1254, ADR-095). Whether it shows is Apple's.
          void services.reviewPrompt.noteFinish(workout).then(() => {
            if (!newBest || !shown.current) return;
            rating.current = setTimeout(() => void services.reviewPrompt.maybeAsk({ newBest }).catch(() => undefined), reviewParams.promptDelayMs);
          }).catch(() => undefined);
        });
    },
    [services, workout],
  );
  const read = useCallback(() => load(false), [load]);
  useEffect(read, [read]);
  useEffect(() => {
    void services.bodyFigure().then(setFigure);
  }, [services]);
  // Back in front after another screen (the meal log, K-1217), the day is read again: the protein line shows the meal just logged.
  const away = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (away.current) load(true);
      return () => {
        away.current = true;
      };
    }, [load]),
  );

  return <Body end={end} units={units} figure={figure} workout={workout} withAd={withAd} onRetry={read} />;
}

const hasNewBest = (end: Ready) => end.summary.marks.some((m) => m.kind === 'RECORD');

type BodyProps = { end: WorkoutEnd | null; units: UnitSystem; figure: Figure; workout: string; withAd: boolean; onRetry: () => void };

function Body({ end, units, figure, workout, withAd, onRetry }: BodyProps) {
  const { color } = useTheme();
  const ready = end?.kind === 'ready' ? end : null;
  const day = ready === null ? null : (ready.program?.days.find((d) => d.id === ready.programDayId) ?? null);
  let rest = null;
  if (ready !== null) rest = <Facts end={ready} day={day} units={units} />;
  else if (end !== null) {
    rest = (
      <View style={styles.rows}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t(end.kind === 'pending' ? 'workoutEnd.pending' : 'workoutEnd.failed')}</Text>
        <Button label={t('workoutEnd.retry')} variant="secondary" onPress={onRetry} />
      </View>
    );
  }
  // The finish is on the phone, sent or not, so its note can be too (K-422). A workout the server refused has none.
  const note = end === null || end.kind === 'failed' ? null : <SessionNote workout={workout} />;
  const { cards, share, busy } = useShareCards(useWorkoutCards(ready, workout, units));
  const done = <Button label={t('workoutEnd.done')} variant={cards === null ? 'primary' : 'secondary'} onPress={() => router.dismissTo('/train')} />;
  // With the cards, Share is the screen's one primary and Done stands beside it (ADR-288, the chosen frame); without them, Done alone.
  const dock =
    cards === null ? (
      done
    ) : (
      <View style={styles.dockRow}>
        <View style={styles.dockDone}>{done}</View>
        <View style={styles.dockShare}>
          <Button label={t(busy ? 'share.preparing' : 'share.share')} disabled={busy} busy={busy} onPress={share} />
        </View>
      </View>
    );
  // At the foot where the thumb is, the page scrolling above; at the page's end for whoever gets the ad under them.
  const foot = (
    <View testID={withAd ? 'end-actions' : 'end-dock'} style={withAd ? null : styles.dock}>
      {dock}
    </View>
  );
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <FormScroll testID="end-scroll" contentContainerStyle={styles.body}>
        <Hero dayName={day === null ? null : dayName(day)} />
        {cards}
        {rest}
        {note}
        {ready !== null && <Worked muscles={ready.summary.muscles} figure={figure} />}
        {ready !== null && <LockScreenOffer />}
        {withAd && foot}
        {withAd && <WorkoutEndAd />}
      </FormScroll>
      {!withAd && foot}
    </SafeAreaView>
  );
}

/**
 * The workout's cards (K-1590): its own at once, from what the end has read; the weeks, the lifts and the call join when the server gives
 * them, and are no card when it does not.
 */
function useWorkoutCards(end: Ready | null, workout: string, units: UnitSystem) {
  const services = useAppServices();
  const [read, setRead] = useState<Partial<StickerFacts> & { endedAt?: string }>({});
  const ready = end !== null;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const run = async () => {
      const [facts, records] = await Promise.all([readCardFacts(services.api), services.workoutRecords()]);
      if (live) setRead({ ...facts, endedAt: (phoneFinish(records, workout)?.body as Schemas['WorkoutFinish'] | undefined)?.endedAt });
    };
    void run().catch((error: unknown) => services.report({ name: error instanceof Error ? error.name : 'Unknown' }));
    return () => {
      live = false;
    };
  }, [ready, services, workout]);
  if (end === null) return [];
  const { consistency = null, progress = null, call = null, endedAt } = read;
  return stickersFor({ workout: { summary: end.summary, program: end.program, programDayId: end.programDayId, endedAt }, consistency, progress, call, moves: end.moves }, units);
}

/** "Workout complete" and its mark, growing in once; still under Reduce Motion. */
function Hero({ dayName: name }: { dayName: string | null }) {
  const { color } = useTheme();
  const reduce = useReduceMotion();
  // One value for the screen's life (state, not a ref: it is read while drawing).
  const [grow] = useState(() => new Animated.Value(reduce ? 1 : 0));
  useEffect(() => {
    if (reduce) {
      grow.setValue(1);
      return;
    }
    Animated.spring(grow, { toValue: 1, useNativeDriver: true }).start();
  }, [grow, reduce]);
  return (
    <View style={styles.hero}>
      {/* Green is done (ADR-288); orange is what to do. */}
      <Animated.View testID="hero-mark" style={[styles.mark, { backgroundColor: color.doneMark, opacity: grow, transform: [{ scale: grow }] }]}>
        <SymbolView name="checkmark" size={tokens.type.heading} tintColor={color.onDoneMark} />
      </Animated.View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('workoutEnd.title')}
      </Text>
      {name !== null && <Text style={[styles.text, { color: color.textSecondary }]}>{name}</Text>}
    </View>
  );
}

type Ready = Extract<WorkoutEnd, { kind: 'ready' }>;

/** The muscles worked, on the one muscle map: below Done and the Health row, so the achievement and its buttons are in the first view. */
function Worked({ muscles, figure }: { muscles: Schemas['MuscleSets'][]; figure: Figure }) {
  const { color } = useTheme();
  if (muscles.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: color.surface }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('workoutEnd.worked')}
      </Text>
      <MuscleMap muscles={muscles} figure={figure} />
    </View>
  );
}

function Facts({ end, day, units }: { end: Ready; day: Schemas['ProgramDay'] | null; units: UnitSystem }) {
  const { color } = useTheme();
  const { summary } = end;
  // Only a better session is compared (U7, Evre 7 C3): a short one, or one cut short, never shows "-94% vs last time".
  const better = summary.liftedChangePercent !== undefined && summary.liftedChangePercent > 0 ? t('workoutEnd.change', { percent: `+${summary.liftedChangePercent}` }) : null;

  return (
    <View style={styles.rows}>
      <NextTimeCard day={day} summary={summary} known={end.moves} setOf={(id, loadKg, reps) => setOf(end.moves, units, id, loadKg, reps)} />
      <MoreBests marks={summary.marks} units={units} known={end.moves} />
      {better !== null && <Text style={[styles.text, { color: color.textSecondary }]}>{better}</Text>}
      {end.week !== null && end.week.planned > 0 && <Week done={end.week.done} planned={end.week.planned} />}
      {end.protein !== undefined && <Protein eaten={end.protein.eaten} target={end.protein.target} />}
      <MovedCard moves={summary.moves} units={units} known={end.moves} />
    </View>
  );
}

/** As every other screen writes a set of the move (a pull-up's added load is "+2.5 kg"); a move not known here, as a plain load. */
function setOf(known: ReadonlyMap<string, Move>, units: UnitSystem, id: string, loadKg: number, reps: number): string {
  const move = known.get(id);
  return move === undefined ? t('workoutEnd.set', { load: formatLoad(loadKg, units), reps }) : setText({ loadKg, reps }, move, units);
}

/** A set that never breaks over two lines: its spaces are no-break ones. */
const whole = (set: string) => set.replaceAll(' ', '\u00a0');

/**
 * Every record is named (Evre 7 C3): the workout's card says the first the server lists, so the others stand here, in the order done, each
 * the real set ("Bench press 120 kg × 3"). One record or none, a baseline included, is on the card, and nothing says it again (K-1590).
 */
function MoreBests({ marks, units, known }: { marks: Schemas['SetMark'][]; units: UnitSystem; known: ReadonlyMap<string, Move> }) {
  const { color } = useTheme();
  const others = marks.filter((m) => m.kind === 'RECORD').slice(1);
  if (others.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: color.surface }]}>
      <Text accessibilityRole="header" style={[styles.small, styles.bold, { color: color.progressText }]}>
        {t('workoutEnd.recordKicker')}
      </Text>
      {others.map((best) => (
        <View key={best.exerciseId} testID="record">
          <Text style={[styles.recordSet, { color: color.text }]}>
            {t('workoutEnd.record', { move: exerciseName(best.exerciseId, known), set: whole(setOf(known, units, best.exerciseId, best.loadKg, best.reps)) })}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * The day goes on (K-1217): where the day's protein stands, the server's numbers (U1), and the way to log the next meal. One line,
 * one button; no "left to eat", no blame for a low number (U7).
 */
function Protein({ eaten, target }: { eaten: number; target: number }) {
  const { color } = useTheme();
  return (
    <View testID="protein" style={[styles.card, { backgroundColor: color.surface }]}>
      <Text accessible accessibilityLabel={t('workoutEnd.proteinLabel', { eaten, target })} style={[styles.text, styles.bold, { color: color.text }]}>
        {t('workoutEnd.protein', { eaten, target })}
      </Text>
      <Button label={t('workoutEnd.logMeal')} variant="secondary" size="sm" onSurface onPress={() => router.push('/meal')} />
    </View>
  );
}

/** This week's sessions as segments: done of planned (the server's count; not Apple's rings). */
function Week({ done, planned }: { done: number; planned: number }) {
  const { color } = useTheme();
  return (
    <View accessible accessibilityLabel={t('workoutEnd.weekLabel', { done, planned })} style={styles.rows}>
      <Text style={[styles.text, styles.bold, { color: color.text }]}>{t('workoutEnd.week', { done, planned })}</Text>
      <View style={styles.segments}>
        {Array.from({ length: planned }, (_, i) => (
          <Segment key={i} filled={i < done} />
        ))}
      </View>
    </View>
  );
}

/** One session of the week: the track, filled when done. */
function Segment({ filled }: { filled: boolean }) {
  const { color } = useTheme();
  // A week's sessions done, in coral, as the week path is (ADR-094 §1).
  const fill = filled ? <View testID="segment-done" style={[styles.fill, { backgroundColor: color.progress }]} /> : null;
  return (
    <View testID="segment" style={[styles.segment, { backgroundColor: color.track, borderColor: color.edge }]}>
      {fill}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  hero: { alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.lg },
  mark: { width: tokens.size.primaryButton, height: tokens.size.primaryButton, borderRadius: tokens.radius.card, alignItems: 'center', justifyContent: 'center' },
  // The serif (ADR-094 §2), as every screen's title.
  title: { ...tokens.face.display, fontSize: tokens.type.decisionTitle },
  recordSet: { ...tokens.face.display, fontSize: tokens.type.heading },
  dock: { paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.sm, gap: tokens.space.xs },
  dockRow: { flexDirection: 'row', gap: tokens.space.sm },
  dockDone: { flex: 1 },
  dockShare: { flex: 2 },
  rows: { gap: tokens.space.sm },
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  segments: { flexDirection: 'row', gap: tokens.space.xs },
  segment: { flex: 1, height: tokens.size.track, borderRadius: tokens.radius.track, borderWidth: tokens.border.hairline, overflow: 'hidden' },
  fill: { flex: 1 },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
