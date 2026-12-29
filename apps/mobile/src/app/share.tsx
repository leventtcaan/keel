import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { readCardFacts, useShareCards } from '@/share/ShareCards';
import { type StickerFacts, stickersFor } from '@/share/stickers';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { movesOf } from '@/train/trainData';
import { type WorkoutSummaryRead, loadWorkoutSummary } from '@/train/workoutEnd';

type Facts = StickerFacts & { partial: boolean; waiting: boolean };

/**
 * Share (K-975, ADR-076; ADR-094 Ek 2 › Uygulama #10, 26 Nov): started by the user, from the end of a workout
 * (`?workout=`) or from Progress, never offered on its own. The cards (Workout, PR, Weeks on track, Progress) are made on this
 * phone from what the server says and swiped through one at a time, as a row of pictures; behind them
 * a dark or a light ground, nothing (clear), or a photo of the user's own (the gallery or the camera). The card shown, captured as a PNG on the phone
 * (react-native-view-shot), goes to the system share sheet, where Instagram's Story is with the rest: one Share, no
 * separate Story or "In Instagram" way. The photo is the user's own and stays on the phone; the progress photos are not
 * offered. The screen only reads; the app sends the image nowhere. This week's call is a card only as ADR-076 Ek 2 allows:
 * a training or adherence call share.json lists, never a safety call; a call that cannot be read is no card, not a failure.
 */
export default function ShareScreen() {
  const services = useAppServices();
  const { api, training, report } = services;
  const units = useUnits();
  const { color } = useTheme();
  const { workout } = useLocalSearchParams<{ workout?: string }>();
  const [facts, setFacts] = useState<Facts | null>(null);

  useFocusEffect(
    useCallback(() => {
      void Promise.all([
        workout === undefined ? Promise.resolve(null) : loadWorkoutSummary(services, workout).catch((): WorkoutSummaryRead => ({ kind: 'failed', problem: 'ServerError' })),
        readCardFacts(api),
        training.read(api).catch(() => null),
        training.own(api).catch(() => []),
      ])
        .then(([end, read, data, own]) =>
          setFacts({
            ...read,
            workout:
              end?.kind === 'ready'
                ? { summary: end.summary, programDayId: end.programDayId, endedAt: end.endedAt, program: data?.program.state === 'ready' ? data.program.value : null }
                : null,
            moves: movesOf(data, own),
            partial: read.partial || end?.kind === 'failed',
            waiting: end?.kind === 'pending',
          }),
        )
        .catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
    }, [services, api, training, workout, report]),
  );

  const { cards, share, busy } = useShareCards(facts === null ? [] : stickersFor(facts, units));
  const choice =
    cards === null ? (
      facts !== null && <Text style={[styles.text, { color: color.textSecondary }]}>{t('share.nothing')}</Text>
    ) : (
      <View style={styles.part}>
        {cards}
        <Button label={busy ? t('share.preparing') : t('share.share')} disabled={busy} busy={busy} onPress={share} />
        <Text style={[styles.small, { color: color.muted }]}>{t('share.note')}</Text>
      </View>
    );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t('share.title')}</ScreenTitle>
        {facts?.waiting === true && <Text style={[styles.small, { color: color.muted }]}>{t('workoutEnd.pending')}</Text>}
        {facts?.partial === true && <Text style={[styles.small, { color: color.muted }]}>{t('share.partial')}</Text>}
        {choice}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.lg },
  part: { gap: tokens.space.md, alignItems: 'stretch' },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
});
