import { useLocalSearchParams } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Body, { type Slug } from 'react-native-body-highlighter';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { ScreenTitle } from '@/components/ScreenTitle';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { tokens } from '@/theme/tokens';
import { type Figure, drawingAreas, mapAreas, mistakesFor, stepsFor, tipsFor } from '@/train/demo';
import { FormLoop } from '@/train/FormLoop';
import { formImage } from '@/train/formImages';
import { formLoop } from '@/train/formLoops';
import { workoutParams } from '@/train/params';
import { exerciseName } from '@/train/program';
import { type Move, type TrainData, movesOf, ownMove } from '@/train/trainData';
import { OwnMoveMusclesAsk } from '@/train/OwnMoveMusclesAsk';
import type { Region } from '@/train/ownAnswers';

/**
 * A move's screen (K-418, ADR-017, K-1065): scannable, no paragraphs. What the move is (its equipment and kind), the cues for it
 * as short bullets, the muscles it works with the map, and the setup — seat, pad, grip, kept on this phone so the move is set
 * the same way every time (G1 K-38). There are no demo clips in this version, so none is promised (the "not filmed yet" card is
 * gone). The system header carries the way back. Offline: the catalog and the setup are the phone's.
 */
const SIDES = ['front', 'back'] as const;
// Two drawings side by side across the screen's width (the library draws at 200 × 400 at scale 1).
const MAP_SCALE = 0.75;
// The form image is drawn two panels in one portrait picture, 1023 x 1350 (tools/media_gen.sh).
const FORM_IMAGE_RATIO = 1023 / 1350;

export default function ExerciseScreen() {
  const services = useAppServices();
  const { api, training, report, bodyFigure } = services;
  // An own move made before 1.0.2, with no muscles (K-1384): asked once where it is felt, the session's own key and line.
  const [musclesAsked, setMusclesAsked] = useState<string[] | null>(null);
  useEffect(() => {
    void services.musclesAsked?.read().then(setMusclesAsked).catch(() => setMusclesAsked([]));
  }, [services.musclesAsked]);
  const { exercise } = useLocalSearchParams<{ exercise: string }>();
  const { color } = useTheme();
  const reduceMotion = useReduceMotion();
  const [read, setRead] = useState<{ data: TrainData; own: Move[]; setup: Record<string, string> } | null>(null);
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  // The figure the profile gives (ADR-037 › 49); not known, the one drawn until now.
  const [figure, setFigure] = useState<Figure>('male');
  useEffect(() => {
    let live = true;
    bodyFigure().then(
      (kept) => live && setFigure(kept),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [bodyFigure]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void Promise.all([training.read(api), training.own(api), training.setup(exercise)])
      .then(([data, own, setup]) => setRead({ data, own, setup }))
      .catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
  }, [api, training, exercise, report]);

  const moves = movesOf(read?.data ?? null, read?.own ?? []);
  const move = read === null ? undefined : moves.get(exercise);
  const values = typed ?? read?.setup ?? {};

  const save = async () => {
    try {
      await training.saveSetup(exercise, values);
      setSaved(true);
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
    }
  };

  const setupCard =
    move === undefined || move.setupFields.length === 0 ? null : (
      // Not on a card: a field on the card's colour does not show (simulator).
      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('demo.setup')}
        </Text>
        <Text style={[styles.small, { color: color.muted }]}>{t('demo.setupNote')}</Text>
        {move.setupFields.map((field) => (
          <TextField
            key={field}
            label={t(`exerciseSetup.${field}.label`)}
            value={values[field] ?? ''}
            maxLength={workoutParams.setupValueMaxChars}
            onChangeText={(text) => {
              setSaved(false);
              setTyped({ ...values, [field]: text });
            }}
          />
        ))}
        <Button label={t('demo.save')} variant="secondary" size="sm" onPress={() => void save()} />
        {saved && <Text style={[styles.small, { color: color.muted }]}>{t('demo.saved')}</Text>}
      </View>
    );
  // The muscle map (ADR-017; react-native-body-highlighter, MIT): front and back, the move's areas in the accent colour
  // and every other area in the theme's track colour (the drawing's own grey does not follow the theme).
  const muscleWords = move === undefined ? '' : move.muscles.map((m) => t(`demo.muscle.${m}`)).join(t('demo.separator'));
  const marked = move === undefined ? [] : mapAreas(move);
  const areas =
    marked.length === 0
      ? []
      : [...marked, ...drawingAreas(figure).filter((slug) => !marked.includes(slug))].map((slug) => ({
          slug: slug as Slug, // the areas named in muscle_map_areas are checked against the drawing (exercise-screen.test)
          color: marked.includes(slug) ? color.accent : color.track,
        }));
  const muscleMap =
    areas.length === 0 ? null : (
      <View style={styles.map} accessible accessibilityLabel={t('demo.mapLabel', { muscles: muscleWords })}>
        {SIDES.map((side) => (
          <Body key={side} data={areas} side={side} gender={figure} scale={MAP_SCALE} border="none" />
        ))}
      </View>
    );
  const pill = (text: string) => (
    <View key={text} style={[styles.pill, { backgroundColor: color.surface }]}>
      <Text style={[styles.pillText, { color: color.text }]}>{text}</Text>
    </View>
  );
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const targetPill = (muscle: string) => (
    <View key={muscle} testID="target-muscle" style={[styles.pill, { backgroundColor: color.accentSoft }]}>
      <Text style={[styles.pillText, { color: color.text }]}>{t('demo.targetPill', { muscle })}</Text>
    </View>
  );
  const worked =
    move === undefined || move.muscles.length === 0 ? null : (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('demo.muscles')}
        </Text>
        {/* The first muscle the catalog names is the one the move is for (K-1372): said as the target, the others beside it. */}
        <View style={styles.pills}>{move.muscles.map((m, at) => (at === 0 ? targetPill(t(`demo.muscle.${m}`)) : pill(t(`demo.muscle.${m}`))))}</View>
        {muscleMap}
      </View>
    );
  // The drawn form image (ADR-091 #4), above the cues: only when the server gives it (its review passed) and this build has the file.
  // Its loop (Ek 6) plays in its place when the server gives one too, unless Reduce Motion is on: one picture, never two.
  const formSource = formImage(move?.image);
  const loopSource = reduceMotion ? undefined : formLoop(move?.loop);
  const name = exerciseName(exercise, moves);
  let form: ReactNode = null;
  if (loopSource !== undefined) form = <FormLoop source={loopSource} label={t('demo.formLoop', { exercise: name })} />;
  else if (formSource !== undefined)
    form = (
      <Image
        testID="form-image"
        source={formSource}
        resizeMode="contain"
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('demo.formImage', { exercise: name })}
        style={styles.form}
      />
    );
  // How to do it (K-1372, ADR-171): a catalog move's four steps, numbered, and its two common mistakes. A move the user made has none
  // written, so its kind's general cues stand where the steps would be.
  const steps = move === undefined ? [] : stepsFor(move);
  const mistakes = move === undefined ? [] : mistakesFor(move);
  const bullet = (key: string, dot: string) => (
    <View key={key} style={styles.cue}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={[styles.text, styles.grow, { color: color.text }]}>{t(key)}</Text>
    </View>
  );
  const howTo =
    move === undefined ? null : steps.length > 0 ? (
      <View testID="how-to" style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('demo.howTo')}
        </Text>
        {steps.map((key, at) => (
          <View key={key} style={styles.cue} accessible accessibilityLabel={t('demo.stepLabel', { number: at + 1, text: t(key) })}>
            <Text style={[styles.number, { color: color.accent }]}>{t('demo.stepNumber', { number: at + 1 })}</Text>
            <Text style={[styles.text, styles.grow, { color: color.text }]}>{t(key)}</Text>
          </View>
        ))}
      </View>
    ) : (
      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('demo.tips')}
        </Text>
        {tipsFor(move).map((key) => bullet(key, color.accent))}
      </View>
    );
  const mistakesCard =
    mistakes.length === 0 ? null : (
      <View testID="mistakes" style={styles.section}>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('demo.mistakes')}
        </Text>
        {mistakes.map((key) => bullet(key, color.muted))}
      </View>
    );
  const about =
    move === undefined ? null : (
      <>
        <View style={styles.pills}>
          {pill(t(`ownMove.equipments.${move.equipment}`))}
          {pill(t(`demo.kind.${move.kind}`))}
        </View>
        {form}
        {howTo}
        {mistakesCard}
        {worked}
      </>
    );
  const askMuscles = (region: Region | null) => {
    setMusclesAsked((before) => [...(before ?? []), exercise]);
    if (region === null) {
      void services.musclesAsked?.mark(exercise).catch(() => undefined);
      return;
    }
    void api
      .PUT('/v1/custom-exercises/{exerciseId}/muscles', { params: { path: { exerciseId: exercise } }, body: { muscles: [...workoutParams.ownMoveRegions[region].muscles] } })
      .then(async ({ data: kept }) => {
        if (kept === undefined) return;
        await services.musclesAsked?.mark(exercise);
        await training.saved(kept);
        setRead((before) => (before === null ? before : { ...before, own: before.own.map((m) => (m.id === kept.id ? ownMove(kept) : m)) }));
      })
      .catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
  };
  const musclesAsk =
    move !== undefined && move.name !== undefined && move.muscles.length === 0 && musclesAsked !== null && !musclesAsked.includes(exercise) ? (
      <OwnMoveMusclesAsk name={move.name} onAnswer={askMuscles} onDismiss={() => askMuscles(null)} />
    ) : null;
  const unknown = read !== null && move === undefined ? <Text style={[styles.text, { color: color.textSecondary }]}>{t('demo.unknown')}</Text> : null;

  return (
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <FormScroll contentContainerStyle={styles.body}>
        <ScreenTitle>{exerciseName(exercise, moves)}</ScreenTitle>
        {musclesAsk}
        {about}
        {setupCard}
        {unknown}
      </FormScroll>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  section: { gap: tokens.space.sm },
  form: { width: '100%', aspectRatio: FORM_IMAGE_RATIO, borderRadius: tokens.radius.chip },
  map: { flexDirection: 'row', justifyContent: 'center', gap: tokens.space.md },
  heading: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  grow: { flex: 1 },
  number: { minWidth: 20, fontSize: tokens.type.body, fontWeight: tokens.weight.bold, fontVariant: ['tabular-nums'] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  pill: { borderRadius: tokens.radius.chip, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.xs },
  pillText: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  cue: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  dot: { width: tokens.size.swatch, height: tokens.size.swatch, borderRadius: tokens.size.swatch / 2 },
});
