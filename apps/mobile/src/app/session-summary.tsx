import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SummaryAd } from '@/ads/SummaryAd';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatTime } from '@/copy/format';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { localDay, weekdayDate } from '@/today/today';
import { doneName } from '@/train/DoneSessionList';
import { type DoneRead, readDone } from '@/train/doneSessions';
import { setLeftText, setText } from '@/train/session';
import { MoveFold, MoveFoldGroup } from '@/train/MoveFold';
import { sessionDigest } from '@/train/sessionDigest';
import { type Move, movesOf } from '@/train/trainData';

type Schemas = components['schemas'];
type Read = { done: DoneRead | null; program: Schemas['Program'] | null; moves: Map<string, Move> };

/** A move this app version no longer has is written as a plain load (its load model unknown), never left out: it was done. */
const PLAIN = { load: 'EXTERNAL' } as Schemas['Exercise'];

/**
 * A finished session (K-1488), opened from the Train tab's list: its day, when it started and ended, its active time (the length
 * less the time paused; how long it was paused said beside it), and every move with its sets as they were done: load × reps, a
 * warm-up marked, a work set with its reps in reserve. The same read as the list (doneSessions.ts), so offline it is the copy on
 * the phone. Edit opens the existing correction (workout-edit, K-416) once the server has the session finished. Route
 * `/session-summary?workout=<clientId>`. The app's one ad sits at the very bottom (SummaryAd, ADR-283; off without its ids).
 */
export default function SessionSummaryScreen() {
  const { api, training, workoutRecords, report } = useAppServices();
  const { workout } = useLocalSearchParams<{ workout: string }>();
  const units = useUnits();
  const { color } = useTheme();
  const [read, setRead] = useState<Read | null>(null);
  // Read whenever the screen comes into view: back from an edit, the edit shows at once. A slower, older read never wins.
  const era = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const mine = ++era.current;
      void Promise.all([
        readDone({ api, training, workoutRecords }, localDay(new Date())).catch(() => null),
        training.read(api).catch(() => null),
        training.own(api).catch((): Move[] => []),
      ])
        .then(([done, data, own]) => {
          if (mine !== era.current) return;
          setRead({ done, program: data?.program.state === 'ready' ? data.program.value : null, moves: movesOf(data, own) });
        })
        .catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
    }, [api, training, workoutRecords, report]),
  );

  const session = read?.done?.sessions.find((s) => s.clientId === workout);
  if (read === null) return <Frame />;
  if (session === undefined) {
    return (
      <Frame>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('doneSession.missing')}</Text>
      </Frame>
    );
  }

  const time = t('doneSession.time', { start: formatTime(new Date(session.startedAt)), end: formatTime(new Date(session.endedAt)) });
  const digest = sessionDigest(session, read.moves, units);
  const plural = (key: string, n: number) => t(`${key}.${n === 1 ? 'one' : 'other'}`);
  const tiles = [
    { key: 'minutes', value: digest.minutes, label: plural('doneSession.tile.minutes', digest.minutes), spoken: t('doneSession.activeLabel', { minutes: digest.minutes }) },
    { key: 'sets', value: digest.workSets, label: plural('doneSession.tile.sets', digest.workSets), spoken: undefined },
    { key: 'moves', value: digest.moves.length, label: plural('doneSession.tile.moves', digest.moves.length), spoken: undefined },
  ];
  const paused =
    session.pausedSeconds > 0 ? (
      <Text accessibilityLabel={t('doneSession.pausedLabel', { minutes: session.pausedMinutes })} style={[styles.small, { color: color.muted }]}>
        {t('doneSession.paused', { minutes: session.pausedMinutes })}
      </Text>
    ) : null;
  const note = session.note === undefined ? null : <Text style={[styles.small, styles.note, { color: color.textSecondary }]}>{session.note}</Text>;
  const groups = digest.moves.map((m, index) => {
    const move = read.moves.get(m.id) ?? PLAIN;
    return (
      <MoveFold key={m.id} move={m} first={index === 0}>
        {session.sets
          .filter((s) => s.exerciseId === m.id)
          .map((s) => {
            // As the history writes it (K-415): a warm-up marked, a work set with its RIR.
            const done = setText(s, move, units);
            const line = s.setType === 'WARM_UP' ? t('history.warmUp', { set: done }) : s.rir === undefined ? done : setLeftText(done, s.rir);
            return (
              <View key={s.clientId}>
                <Text style={[styles.text, { color: s.setType === 'WARM_UP' ? color.muted : color.textSecondary }]}>{line}</Text>
                {s.note !== undefined && <Text style={[styles.small, styles.note, { color: color.muted }]}>{s.note}</Text>}
              </View>
            );
          })}
      </MoveFold>
    );
  });
  const serverId = session.serverId;
  const edit =
    session.editable && serverId !== undefined ? (
      <Button label={t('doneSession.edit')} variant="secondary" onPress={() => router.push({ pathname: '/workout-edit', params: { workout: serverId } })} />
    ) : (
      <Text style={[styles.small, { color: color.muted }]}>{t('doneSession.editLater')}</Text>
    );

  return (
    <Frame title={weekdayDate(session.day)}>
      <Text style={[styles.day, { color: color.text }]}>{doneName(session, read.program)}</Text>
      <View testID="session-tiles" style={styles.tiles}>
        {tiles.map((tile) => (
          <View
            key={tile.key}
            testID={`tile-${tile.key}`}
            accessible
            accessibilityLabel={tile.spoken ?? `${tile.value} ${tile.label}`}
            style={[styles.tile, { backgroundColor: color.surface }]}>
            <Text style={[styles.number, { color: color.text }]}>{tile.value}</Text>
            <Text style={[styles.small, { color: color.textSecondary }]}>{tile.label}</Text>
          </View>
        ))}
      </View>
      <View testID="session-time" style={styles.quiet}>
        <Text style={[styles.small, { color: color.textSecondary }]}>{time}</Text>
        {paused}
      </View>
      {note}
      <MoveFoldGroup testID="session-moves">{groups}</MoveFoldGroup>
      {edit}
      <SummaryAd />
    </Frame>
  );
}

/**
 * The screen's frame: the session's day as its title once it is found. Pushed, under the system header with its back button, so
 * only the bottom edge is kept clear (as Your weigh-ins): a top edge too would leave the header's height empty above the title.
 */
function Frame({ title, children }: { title?: string; children?: ReactNode }) {
  const { color } = useTheme();
  return (
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        {title !== undefined && <ScreenTitle>{title}</ScreenTitle>}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  day: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  tile: { flexGrow: 1, flexBasis: 0, minWidth: tokens.size.primaryButton, borderRadius: tokens.radius.card, padding: tokens.space.sm, gap: tokens.space.xs },
  number: { ...tokens.face.displayBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  quiet: { gap: tokens.space.xs },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  note: { fontStyle: 'italic' },
});
