import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useContext } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { byWeeksDone, LiftRows } from '@/progress/LiftRows';
import { LiftsCard } from '@/progress/LiftsCard';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { type Loaded, load } from '@/today/today';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import { exerciseName } from '@/train/program';
import { type Move, movesOf } from '@/train/trainData';

type Read = { progress: Loaded<components['schemas']['TrainingProgress']>; moves: ReadonlyMap<string, Move> };

/**
 * Strength on its own page (K-1589): every lift of the program, the most weeks first, or with `?exercise=` the chart of one, its longer
 * ranges (with a subscription past 3 months) and the way to its sets and records.
 */
export default function StrengthScreen() {
  const { exercise } = useLocalSearchParams<{ exercise?: string }>();
  const { api, training } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  // The page runs under the home indicator; its last row clears it.
  const below = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const { data, reload } = useReadOnFocus(
    useCallback(async (): Promise<Read> => {
      const [progress, trainData, own] = await Promise.all([load(() => api.GET('/v1/training-progress')), training.read(api), training.own(api)]);
      return { progress, moves: movesOf(trainData, own) };
    }, [api, training]),
  );

  // Built outside the JSX children (the raw-text guard reads them).
  let title = t('progress.strength.title');
  let body;
  if (data === null) body = <ActivityIndicator accessible accessibilityLabel={t('weeklyUpdate.loading')} color={color.muted} />;
  else if (data.progress.state !== 'ready') {
    body = (
      <Card>
        <Text style={[styles.text, { color: color.text }]}>{t('progress.failed')}</Text>
        <Button label={t('progress.retry')} variant="secondary" size="sm" onPress={reload} />
      </Card>
    );
  } else {
    const { lifts } = data.progress.value;
    const one = lifts.find((lift) => lift.exerciseId === exercise);
    if (lifts.length === 0) body = <Text style={[styles.text, { color: color.textSecondary }]}>{t('progress.strength.locked')}</Text>;
    else if (one === undefined) {
      body = (
        <Card>
          <LiftRows lifts={byWeeksDone(lifts)} moves={data.moves} units={units} />
        </Card>
      );
    } else {
      title = exerciseName(one.exerciseId, data.moves);
      body = (
        <>
          <LiftsCard lifts={lifts} moves={data.moves} units={units} only={one} />
          <Button label={t('progress.strength.history')} variant="secondary" onPress={() => router.push({ pathname: '/exercise-history', params: { exercise: one.exerciseId } })} />
        </>
      );
    }
  }
  return (
    <View style={[styles.safe, { backgroundColor: color.background }]}>
      <ScrollView testID="strength-scroll" contentContainerStyle={[styles.body, { paddingBottom: tokens.space.lg + below }]}>
        <ScreenTitle>{title}</ScreenTitle>
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
});
