import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { PhotoCard } from '@/photos/PhotoCard';
import { CallsCard } from '@/progress/CallsCard';
import { SignalsCard } from '@/progress/SignalsCard';
import { LiftsCard } from '@/progress/LiftsCard';
import { LockLine, MusclesCard, StrengthCard } from '@/progress/Parts';
import { progressParams } from '@/progress/params';
import { WeightCard } from '@/progress/WeightCard';
import { type ProgressRead, loadProgress } from '@/progress/read';
import { hasShareable } from '@/progress/shareable';
import { callsOf, heroOf, phaseOf, strengthOf, weightOf } from '@/progress/sections';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import type { Figure } from '@/train/demo';
import { movesOf } from '@/train/trainData';

// The photo window no longer reads the first weeks (ADR-220 #1): the starting photo is offered from the first day.
type Read = { progress: ProgressRead; figure: Figure };

/**
 * TEST ONLY. Progress as it was until K-1589: the parts that left the tab, drawn the way they were, so their own tests hold until
 * K-1591 takes them out of the code. The tab itself is src/app/(tabs)/progress.tsx.
 */
/**
 * Progress (K-979, ADR-078, prototype `#progress`; ADR-094 Ek 3, ADR-160): the first days are the weigh-ins toward the trend,
 * this week's planned muscles and a locked strength (today's targets are This week's); after the first call, one sentence of
 * results. The photos row comes right after the sentence, the calls fold to the latest few. Each part
 * opens when its own data arrives (the first workout, 7 weigh-ins, the first call); no chart is drawn empty. Every number is
 * the server's, every condition a field it sent; the phone counts nothing and works out no week. Photos stay on this phone
 * and the way to share is the user's.
 */
export default function OlderProgress() {
  const { api, training, syncHealth, bodyFigure, report, queue } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  // The details under the signals (K-1454, ADR-253): strength and the muscle map, shut at first.
  const [details, setDetails] = useState(false);
  const { day, data, reload } = useReadOnFocus(
    useCallback(
      async (day: string): Promise<Read> => {
        const named = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
        // What waits on the phone goes first (a meal just logged from this tab's "+"), so the server's day counts it (K-1051).
        await queue.drain().catch(named);
        // The Health read runs beside the server's, never before it; a Health that fails is reported by name and shows no steps.
        // Health is synced beside it (the weigh-ins it brings in); today's steps are This week's, not this tab's (ADR-160 #1).
        const [parts, trainData, own, , figure] = await Promise.all([
          loadProgress(api, day),
          training.read(api),
          training.own(api),
          syncHealth().catch(named),
          bodyFigure().catch((error: unknown) => (named(error), 'male' as Figure)),
        ]);
        return { progress: { ...parts, moves: movesOf(trainData, own) }, figure };
      },
      [api, training, syncHealth, bodyFigure, report, queue],
    ),
    { afterSaves: true },
  );

  let body = null;
  if (data !== null) {
    const { progress: read, figure } = data;
    // At most strength_lifts_shown of the program's lifts (K-1454, ADR-253), the main ones in the program's order: the strength part is
    // chosen on the lifts it shows.
    const progress =
      read.training.state === 'ready'
        ? { ...read, training: { ...read.training, value: { ...read.training.value, lifts: read.training.value.lifts.slice(0, progressParams.strengthLiftsShown) } } }
        : read;
    const phase = phaseOf(progress);
    const hero = heroOf(progress, units);
    const strength = strengthOf(progress);
    const weight = weightOf(progress);
    const calls = callsOf(progress);
    const lifts = progress.training.state === 'ready' ? progress.training.value.lifts : [];
    const signals = progress.consistency.state === 'ready' ? progress.consistency.value.signals : undefined;
    const muscles = progress.training.state === 'ready' ? progress.training.value.muscles : [];
    const failed = [progress.training, progress.consistency, progress.summary, progress.calls, progress.trend].some((part) => part?.state === 'failed');

    // Built outside the JSX below (the raw-text guard reads JSX children).
    const running = phase === 'running';
    let strengthCard = null;
    if (strength === 'lifts') strengthCard = <LiftsCard lifts={lifts} moves={progress.moves} units={units} />;
    else if (strength !== null) strengthCard = <StrengthCard part={strength} lifts={lifts} moves={progress.moves} units={units} />;
    // The weigh-ins toward the trend, or the average once the server says it is ready (before the first call and after it).
    const weightCard = weight === null ? null : <WeightCard part={weight} units={units} />;
    // The map stays on this tab for good (K-1065): it fills as the user trains, and a muscle touched on it shows its sets under
    // it (ADR-094 Ek 3 #5), so the view is the same one before the first call and after.
    const musclesCard = <MusclesCard muscles={muscles} figure={figure} />;
    const callsCard = calls === null ? null : <CallsCard items={calls.items} units={units} folded={progressParams.callsFolded} />;
    const lock = phase === 'locked' ? <LockLine /> : null;
    const problem = failed ? (
      <View style={styles.note}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.failed')}</Text>
        <Button label={t('progress.retry')} variant="secondary" size="sm" onPress={reload} />
      </View>
    ) : null;
    // The tab's own sentence, on the page's edge as the cards under it (ADR-160 #2): no block around it, a quiet line under it.
    const top =
      hero === null ? null : (
        <View testID="progress-hero" style={styles.hero}>
          <Text accessibilityRole="header" style={[styles.heroTitle, { color: color.text }]}>
            {hero.title}
          </Text>
          {hero.sub === null ? null : <Text style={[styles.sub, { color: color.textSecondary }]}>{hero.sub}</Text>}
        </View>
      );
    // After the first call the four signals lead (K-1454, ADR-253) and strength and the map are their details, shut at first. Before
    // it (no signals yet) the page is as it was.
    const signalsCard =
      signals === undefined ? null : <SignalsCard signals={signals} open={details} onToggle={() => setDetails((now) => !now)} />;
    const detailParts =
      signals === undefined ? null : details ? (
        <>
          {strengthCard}
          {musclesCard}
        </>
      ) : null;
    // The weight trend is the headline of someone cutting: it comes first, the strength and the map after it (Evre 7).
    const parts = signals !== undefined ? (
      <>
        {weightCard}
        {callsCard}
      </>
    ) : running ? (
      <>
        {weightCard}
        {strengthCard}
        {musclesCard}
        {callsCard}
      </>
    ) : (
      <>
        {weightCard}
        {musclesCard}
        {strengthCard}
        {callsCard}
      </>
    );
    body = (
      <>
        {problem}
        {top}
        {lock}
        {signalsCard}
        {/* Opened, the details sit right under the toggle that opened them, not below the photos (K-1526). */}
        {detailParts}
        <PhotoCard today={day} />
        {parts}
        {hasShareable(progress, units) ? <ShareEntry /> : null}
      </>
    );
  }

  return (
    // Bottom edge too: inside native tabs the bottom inset includes the tab bar, so the "+" floats above it (K-1050).
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <View style={styles.frame}>
        <ScrollView contentContainerStyle={styles.body}>
          <ScreenTitle>{t('screens.progress.title')}</ScreenTitle>
          {body}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

/** Share your progress (K-612): only when the user asks, and only once there is a sticker to make (hasShareable) — a card of weeks and calls, made on this phone. A grouped row (K-1054). */
function ShareEntry() {
  return (
    <ListGroup footer={t('share.openNote')}>
      <ListRow label={t('share.open')} icon="square.and.arrow.up" navigates onPress={() => router.push('/share')} />
    </ListGroup>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, paddingBottom: tokens.space.lg, gap: tokens.space.md },
  note: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
  hero: { gap: tokens.space.xs },
  heroTitle: { ...tokens.face.display, fontSize: tokens.type.heading },
  sub: { fontSize: tokens.type.bodySmall },
  small: { fontSize: tokens.type.bodySmall },
  frame: { flex: 1 },
});
