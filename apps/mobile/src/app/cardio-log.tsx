import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { ProblemText, announce, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { useChangesOnClose } from '@/saved/saved';
import { askFirst } from '@/settings/askFirst';
import { useAppServices } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import { CardioChoices, type CardioPick } from '@/train/CardioChoices';
import { CARDIO_KINDS, type CardioKind, cardioOff, startingKind } from '@/train/cardioKinds';
import { recordCardio } from '@/train/cardioLog';
import { putCardio } from '@/train/changes';
import { workoutParams as P } from '@/train/params';

const PLACE: Record<string, string> = { AFTER_LIFT: 'cardio.sheetAfter', OFF_DAY_LOW_INTENSITY: 'cardio.sheetEasyDay' };
const SAID = { conflict: 'cardio.offFailed', offline: 'cardio.offOffline', failed: 'cardio.offFailed' } as const;

/**
 * Cardio, logged your way (ADR-200 #3, #4, #6; direction A's sheet, `prototip/gorsel-yon/kardiyo/A-2.png`): opened from the
 * Train card's cardio row, "Change" on a planned day or "Log it" on any other. What it was (the kind logged last, already
 * chosen), how long (the plan's minutes, or cardio_minutes_start on a day with none) and the talk test; one Save keeps it
 * through the one place a cardio record is made (`recordCardio`), and the tabs read again as it closes. "Turn off cardio"
 * sends the user's own plan with no session (ADR-074 #4), asked once first; Settings › Cardio turns it back on.
 * Route: `/cardio-log?day=<date>&minutes=<n>&place=<AFTER_LIFT|OFF_DAY_LOW_INTENSITY|>&kind=<CardioKind>` (kind: the coach's card, K-1481).
 */
export default function CardioLogScreen() {
  const { api, queue, training, report, workoutRecords } = useAppServices();
  useChangesOnClose();
  const { color } = useTheme();
  const params = useLocalSearchParams<{ day?: string; minutes?: string; place?: string; kind?: string }>();
  const day = params.day ?? '';
  const startMinutes = Number(params.minutes) > 0 ? Number(params.minutes) : P.cardioMinutesStart;
  const { data } = useReadOnFocus(
    useCallback(async () => {
      const [read, records] = await Promise.all([training.read(api), workoutRecords()]);
      return { program: read.program.state === 'ready' ? read.program.value : null, records };
    }, [api, training, workoutRecords]),
  );
  const program = data?.program ?? null;
  const records = data?.records;
  // The kind apart from the rest: a minutes or talk test changed before the program is read must not fix the kind as none.
  // The kind the person told the coach (K-1481, Edit on its card) is the one picked.
  const [kindPicked, setKindPicked] = useState<{ kind: CardioPick['kind'] } | null>(() =>
    CARDIO_KINDS.some((kind) => kind === params.kind) ? { kind: params.kind as CardioKind } : null,
  );
  const [edited, setEdited] = useState<Omit<CardioPick, 'kind'> | null>(null);
  const pick: CardioPick = {
    kind: kindPicked === null ? startingKind(program, records ?? []) : kindPicked.kind,
    ...(edited ?? { minutes: startMinutes, effort: undefined }),
  };
  const onPick = (next: CardioPick) => {
    if (next.kind !== pick.kind) setKindPicked({ kind: next.kind });
    setEdited({ minutes: next.minutes, effort: next.effort });
  };
  const [problem, setProblem, occurrence] = useProblem();
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  // One id until it is kept: a save that said it failed may have been kept all the same, and the same clientId is saved once.
  const attempt = useRef<string | null>(null);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  const save = async () => {
    if (working.current || day === '') return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const clientId = (attempt.current ??= newClientId());
      await recordCardio(queue, { clientId, day, minutes: pick.minutes, kind: pick.kind, effort: pick.effort });
      attempt.current = null;
      announce(t('workout.cardio.loggedSaid', { minutes: pick.minutes }));
      if (shown.current) router.back();
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('workout.cardio.failed'));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const turnOff = () =>
    askFirst({
      title: t('cardio.offAsk'),
      body: t('cardio.offBody'),
      confirmLabel: t('cardio.offConfirm'),
      keepLabel: t('cardio.offKeep'),
      onConfirm: () => {
        void (async () => {
          if (working.current || program?.cardio === undefined) return;
          working.current = true;
          setBusy(true);
          const answer = await putCardio(api, { minutes: program.cardio.minutes, sessions: [] });
          working.current = false;
          if (!shown.current) return;
          setBusy(false);
          if (answer.kind === 'done') {
            announce(t('editProgram.cardio.savedOff'));
            router.back();
          } else setProblem(t(SAID[answer.kind]));
        })();
      },
    });

  // Only cardio the program plans can be turned off from here; an extra session on a day with none leaves the plan alone.
  const canTurnOff = program?.cardio !== undefined && program.cardio.sessionsPerWeek > 0 && !cardioOff(program);
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const off = canTurnOff ? <Button label={t('cardio.turnOff')} variant="text" disabled={busy} onPress={turnOff} /> : null;
  const place = params.place !== undefined && params.place in PLACE ? PLACE[params.place] : 'cardio.sheetExtra';
  return (
    <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: color.background }]}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <ScreenTitle>{t('cardio.sheetTitle')}</ScreenTitle>
        <Text style={[styles.small, { color: color.textSecondary }]}>{t(place)}</Text>
        <CardioChoices pick={pick} onChange={onPick} />
        <Text style={[styles.small, { color: color.textSecondary }]}>{t('cardio.noMachine')}</Text>
        {problem !== null && (
          <ProblemText occurrence={occurrence} style={[styles.text, { color: color.text }]}>
            {problem}
          </ProblemText>
        )}
        <Button label={t('cardio.save', { minutes: pick.minutes })} busy={busy} disabled={busy || day === ''} onPress={() => void save()} />
        {off}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
});
