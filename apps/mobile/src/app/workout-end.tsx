import { Text } from '@/components/Text';
import { formatNumber } from '@/copy/format';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { WorkoutEndAd, mayHaveAd } from '@/ads/WorkoutEndAd';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { MuscleMap } from '@/components/MuscleMap';
import { announce } from '@/components/ProblemText';
import { t } from '@/copy';
import { reviewParams } from '@/review/reviewPrompt';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { LockScreenOffer } from '@/train/LockScreenOffer';
import type { Figure } from '@/train/demo';
import { haptics } from '@/train/haptics';
import { dayName, exerciseName } from '@/train/program';
import { MovedCard } from '@/train/MovedCard';
import type { Move } from '@/train/trainData';
import { type WorkoutEnd, loadWorkoutEnd } from '@/train/workoutEnd';
import { type UnitSystem, formatLoad, volumeValue } from '@/units/units';

type Schemas = components['schemas'];

const NUMBER = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });

/**
 * The workout's end (K-974, ADR-075 #7; prototype `#summary`), in the person's own theme (K-1510, ADR-094 Ek 10). "Workout complete"
 * with its mark (still under Reduce Motion), the session's day; the server's numbers (the minutes of active time, kg
 * lifted over the working sets with the change against the same day last time, the working sets) in three boxes in one
 * row (no energy: it is not read from Apple Health, K-1271); the record (the heaviest of the session's, the real
 * set, its next target from the program) or the baseline; what moved per move against last time (the server's words for
 * it, a lighter day said calmly); the muscles worked, on the one muscle map; this week's
 * sessions as segments; Share (the stickers of this workout, K-975) and Done. A record is felt (haptics, Ek 5); nothing else is. No e1RM, no badge, no points.
 * Route `/workout-end?workout=<clientId>`. Until the workout reaches the server, the hero and a way to try again: the
 * phone counts nothing.
 * The app's one ad (K-1554, ADR-283; off without its ids) is the last thing on the screen, under Done and Share: for that person
 * the two stand at the end of the page instead of at its foot, or the ad would sit right on top of Done. Whether they do is settled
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
  // Words under Done (ADR-094 Ek 2 › Uygulama #9): sharing is offered, never pressed on the person.
  const share =
    ready === null ? null : <Button label={t('workoutEnd.share')} variant="text" onPress={() => router.push({ pathname: '/share', params: { workout } })} />;
  const actions = (
    <View testID={withAd ? 'end-actions' : 'end-dock'} style={withAd ? styles.actions : styles.dock}>
      <Button label={t('workoutEnd.done')} onPress={() => router.dismissTo('/train')} />
      {share}
    </View>
  );
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ScrollView testID="end-scroll" contentContainerStyle={styles.body}>
        <Hero dayName={day === null ? null : dayName(day)} />
        {rest}
        {ready !== null && <Worked muscles={ready.summary.muscles} figure={figure} />}
        {ready !== null && <LockScreenOffer />}
        {withAd ? actions : null}
        {withAd ? <WorkoutEndAd /> : null}
      </ScrollView>
      {/* The screen's one primary is Done (ADR-070 Ek 2 #1), at the foot where the thumb is, with Share under it; the page scrolls above. */}
      {withAd ? null : actions}
    </SafeAreaView>
  );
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
      {/* Coral: how far you came (ADR-094 §1); the petrol is Done's. */}
      <Animated.View testID="hero-mark" style={[styles.mark, { backgroundColor: color.progress, opacity: grow, transform: [{ scale: grow }] }]}>
        <SymbolView name="checkmark" size={tokens.type.heading} tintColor={color.background} />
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
  const plural = (key: string, n: number) => t(`${key}.${n === 1 ? 'one' : 'other'}`);
  // Only a better session is compared (U7, Evre 7 C3): a short one, or one cut short, never shows "-94% vs last time".
  const change =
    summary.liftedChangePercent === undefined || summary.liftedChangePercent <= 0
      ? undefined
      : t('workoutEnd.change', { percent: `+${summary.liftedChangePercent}` });
  const stats: { key: string; value: string; label: string; note?: string }[] = [];
  if (summary.minutes !== undefined) stats.push({ key: 'min', value: String(summary.minutes), label: plural('workoutEnd.minutes', summary.minutes) });
  stats.push({
    key: 'kg',
    value: NUMBER(volumeValue(summary.liftedKg, units)),
    label: t(units === 'METRIC' ? 'workoutEnd.liftedKg' : 'workoutEnd.liftedLb'),
    note: change,
  });
  stats.push({ key: 'sets', value: String(summary.workingSets), label: plural('workoutEnd.sets', summary.workingSets) });

  return (
    <View style={styles.rows}>
      <View testID="stats" style={styles.stats}>
        {stats.map((s) => (
          <View key={s.key} testID="stat" accessible accessibilityLabel={[s.value, s.label, s.note].filter(Boolean).join(' ')} style={[styles.stat, { backgroundColor: color.surface }]}>
            <Text style={[styles.number, { color: color.text }]}>{s.value}</Text>
            <Text style={[styles.small, { color: color.textSecondary }]}>{s.label}</Text>
            {s.note !== undefined && <Text style={[styles.small, { color: color.muted }]}>{s.note}</Text>}
          </View>
        ))}
      </View>
      <Mark marks={summary.marks} day={day} units={units} known={end.moves} />
      {end.week !== null && end.week.planned > 0 && <Week done={end.week.done} planned={end.week.planned} />}
      {end.protein !== undefined && <Protein eaten={end.protein.eaten} target={end.protein.target} />}
      <MovedCard moves={summary.moves} units={units} known={end.moves} />
    </View>
  );
}

/**
 * The session's new bests (Evre 7 C3: a finish is an achievement): every record the server lists, in the order done, each the real
 * set ("New best" over "Squat 100 kg × 8") with its next target from the program when it has one; or the baseline of a first
 * session. Kilos across moves are not compared here.
 */
function Mark({ marks, day, units, known }: { marks: Schemas['SetMark'][]; day: Schemas['ProgramDay'] | null; units: UnitSystem; known: ReadonlyMap<string, Move> }) {
  const { color } = useTheme();
  const set = (loadKg: number, reps: number) => t('workoutEnd.set', { load: formatLoad(loadKg, units), reps });
  const bests = marks.filter((m) => m.kind === 'RECORD');
  if (bests.length > 0) {
    return (
      // The record on the sand card, its kicker in coral (ADR-094 Ek 2 › Uygulama #9): no dark petrol block.
      <View style={[styles.card, { backgroundColor: color.surface }]}>
        <Text accessibilityRole="header" style={[styles.small, styles.bold, { color: color.progressText }]}>
          {t('workoutEnd.recordKicker')}
        </Text>
        {bests.map((best) => {
          const next = day?.exercises.find((e) => e.exerciseId === best.exerciseId);
          const nextLine = next?.nextLoadKg !== undefined && next.nextReps !== undefined ? t('workoutEnd.recordNext', { set: set(next.nextLoadKg, next.nextReps) }) : null;
          return (
            <View key={best.exerciseId} testID="record" style={styles.record}>
              <Text style={[styles.recordSet, { color: color.text }]}>{t('workoutEnd.record', { move: exerciseName(best.exerciseId, known), set: set(best.loadKg, best.reps) })}</Text>
              {nextLine !== null && <Text style={[styles.small, { color: color.textSecondary }]}>{nextLine}</Text>}
            </View>
          );
        })}
      </View>
    );
  }
  if (!marks.some((m) => m.kind === 'BASELINE')) return null;
  return (
    <View style={[styles.card, { backgroundColor: color.surface }]}>
      <Text style={[styles.heading, { color: color.text }]}>{t('workoutEnd.baseline')}</Text>
      <Text style={[styles.small, { color: color.textSecondary }]}>{t('workoutEnd.baselineBody')}</Text>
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
  actions: { gap: tokens.space.xs },
  rows: { gap: tokens.space.sm },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  stat: { flexGrow: 1, flexBasis: 0, minWidth: tokens.size.primaryButton, borderRadius: tokens.radius.card, padding: tokens.space.sm, gap: tokens.space.xs },
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  record: { gap: tokens.space.xs },
  segments: { flexDirection: 'row', gap: tokens.space.xs },
  segment: { flex: 1, height: tokens.size.track, borderRadius: tokens.radius.track, borderWidth: tokens.border.hairline, overflow: 'hidden' },
  fill: { flex: 1 },
  number: { fontSize: tokens.type.number, fontWeight: tokens.weight.bold },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
