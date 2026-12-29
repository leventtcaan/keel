import { router } from 'expo-router';
import { useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { PhotoCard } from '@/photos/PhotoCard';
import { CaloriesPart } from '@/progress/CaloriesPart';
import { byWeeksDone, LiftRows } from '@/progress/LiftRows';
import { progressParams } from '@/progress/params';
import { LockLine } from '@/progress/Parts';
import { PastUpdates } from '@/progress/PastUpdates';
import { ProgressPart } from '@/progress/ProgressPart';
import { type ProgressRead, loadProgress } from '@/progress/read';
import { callsOf, phaseOf, weightOf } from '@/progress/sections';
import { weekOf } from '@/progress/strength';
import { ThisWeek } from '@/progress/ThisWeek';
import { type WeekRead, calorieWeeks, loadWeeks, weekTraining } from '@/progress/weeks';
import { WeightCard } from '@/progress/WeightCard';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { broken } from '@/today/today';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import { movesOf } from '@/train/trainData';

/**
 * Progress (K-1589, ADR-286): one look at "is it working?". The week, the weight, the lifts done most, the calories by week, the
 * photos and the past updates, each going to its own detail. A part with nothing to show is left out; one that did not load is said.
 * Photos stay on this phone (V1).
 */
export default function ProgressScreen() {
  const { api, training, syncHealth, report, queue } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const { day, data, reload } = useReadOnFocus(
    useCallback(
      async (day: string): Promise<{ progress: ProgressRead; week: WeekRead }> => {
        const named = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });
        // What waits on the phone goes first (a meal just logged), so the server counts it (K-1051). Health is synced beside the read.
        await queue.drain().catch(named);
        const [parts, week, trainData, own] = await Promise.all([loadProgress(api, day), loadWeeks(api, day), training.read(api), training.own(api), syncHealth().catch(named)]);
        return { progress: { ...parts, moves: movesOf(trainData, own) }, week };
      },
      [api, training, syncHealth, report, queue],
    ),
    { afterSaves: true },
  );

  // Built outside the JSX children (the raw-text guard reads them).
  let body = null;
  if (data !== null) {
    const { progress, week } = data;
    const monday = weekOf(day);
    const weeks = week.days.state === 'ready' ? calorieWeeks(week.days.value, monday, progressParams.calorieWeeksShown) : null;
    const trained = week.workouts.state === 'ready' ? weekTraining(week.workouts.value) : null;
    const target = week.targets.state === 'ready' ? (week.targets.value.calories?.value ?? null) : null;
    const weight = weightOf(progress);
    const updates = callsOf(progress);
    const lifts = progress.training.state === 'ready' ? byWeeksDone(progress.training.value.lifts) : null;
    const read = [progress.training, progress.consistency, progress.summary, progress.calls, progress.trend, week.workouts, week.days, week.targets];
    const problem = !read.some((part) => part != null && broken(part)) ? null : (
      <View style={styles.note}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.failed')}</Text>
        <Button label={t('progress.retry')} variant="secondary" size="sm" onPress={reload} />
      </View>
    );
    const liftRows =
      lifts === null || lifts.length === 0 ? (
        <Text style={[styles.text, { color: color.muted }]}>{t('progress.strength.locked')}</Text>
      ) : (
        <>
          <LiftRows lifts={lifts.slice(0, progressParams.strengthLiftsShown)} moves={progress.moves} units={units} />
          <Button label={t('progress.strength.all')} variant="text" size="sm" onPress={() => router.push('/strength')} />
        </>
      );
    const strength =
      lifts === null ? null : (
        <ProgressPart testID="section-strength" title={t('progress.strength.title')}>
          {liftRows}
        </ProgressPart>
      );
    const lock = phaseOf(progress) === 'locked' ? <LockLine /> : null;
    body = (
      <>
        {problem}
        {lock}
        <ThisWeek training={trained} kcal={weeks === null ? null : weeks[weeks.length - 1].kcal} />
        {weight === null ? null : <WeightCard part={weight} units={units} />}
        {strength}
        {weeks === null ? null : <CaloriesPart weeks={weeks} target={target} />}
        <PhotoCard today={day} />
        {updates === null ? null : <PastUpdates items={updates.items} units={units} folded={progressParams.callsFolded} today={day} />}
      </>
    );
  }

  return (
    // Bottom edge too: inside native tabs the bottom inset includes the tab bar, so the "+" floats above it (K-1050).
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('screens.progress.title')}</ScreenTitle>
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, paddingBottom: tokens.space.lg, gap: tokens.space.md },
  note: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
});
