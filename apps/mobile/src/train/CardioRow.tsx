import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProblemText, announce, useProblem } from '@/components/ProblemText';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import type { LocalRecord } from '@/sync/store';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { cardioPlannedOn } from './cardio';
import { recordCardio } from './cardioLog';
import { todaysCardio } from './cardioToday';

type Schemas = components['schemas'];

type Props = {
  program: Schemas['Program'];
  /** The program is the copy kept offline: it does not say what was done today (todaysCardio). */
  kept: boolean;
  /** The phone's own records: a cardio kept here and not sent yet is today's too. */
  records: LocalRecord[];
  /** Today (sessionState): the day the record is kept for. */
  date: string;
  /** The short version of today's workout: the cardio is optional (ADR-073 #5). */
  short: boolean;
  /** A record was kept or taken back: the tab reads its week again. */
  onChanged: () => void;
};

const PLACE: Record<Schemas['PlannedCardio']['place'], string> = { AFTER_LIFT: 'train.cardioAfter', OFF_DAY_LOW_INTENSITY: 'train.cardioOffDay' };

/**
 * Cardio on the Train tab, one flow "Plan / Done" (K-1274, ADR-098 #4, ADR-074 #3): the cardio the program plans today with its
 * minutes, and Done, which keeps it once (the plan's minutes, a typed session of today) with Undo. Done, the row says so, and one
 * line says where it goes: it counts in the week's cardio, as the server does it (ProgramController cardioThisWeek), and food and
 * the week's call stay as they are (U1). Apple Health's record is the watch's: shown as done, nothing to undo. What is on record
 * already is shown as done and never asked again (K-1019). The workout's last step keeps the same record through `recordCardio`.
 */
export function CardioRow({ program, kept, records, date, short, onChanged }: Props) {
  const { api, queue, takeBack, report } = useAppServices();
  const { color } = useTheme();
  const planned = cardioPlannedOn(program, date);
  // The session kept here a moment ago (the records are read again on the tab's next read), and the ones taken back since.
  const [mine, setMine] = useState<{ clientId: string; minutes: number } | null>(null);
  const [takenBack, setTakenBack] = useState<string[]>([]);
  const [undoneNote, setUndoneNote] = useState<string | null>(null);
  const [problem, setProblem, occurrence] = useProblem();
  const [busy, setBusy] = useState(false);
  // One id until it is kept: a try that said it failed may have been kept all the same, and the same clientId is saved once.
  const attempt = useRef<string | null>(null);
  const working = useRef(false); // two taps in the same moment must not keep two

  if (planned === null) return null;

  const record = todaysCardio({ program, kept, records, day: date });
  const own = record.kind === 'typed' && takenBack.includes(record.clientId) ? null : record;
  const shown =
    own !== null && own.kind !== 'none' ? own : mine !== null && !takenBack.includes(mine.clientId) ? ({ kind: 'typed', clientId: mine.clientId, minutes: mine.minutes } as const) : null;

  const done = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    setUndoneNote(null);
    try {
      const clientId = (attempt.current ??= newClientId());
      await recordCardio(queue, { clientId, day: date, minutes: planned.minutes });
      attempt.current = null;
      setMine({ clientId, minutes: planned.minutes });
      announce(t('workout.cardio.loggedSaid', { minutes: planned.minutes }));
      onChanged();
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('workout.cardio.failed'));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const undo = async () => {
    if (shown === null || shown.kind !== 'typed' || working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const result = await takeBack(shown.clientId, async (id) => (await api.DELETE('/v1/cardio-sessions/{id}', { params: { path: { id } } })).response.status, 'serverId' in shown ? shown.serverId : undefined);
      if (result === 'taken') {
        setTakenBack((was) => [...was, shown.clientId]);
        setMine(null);
        setUndoneNote(t('workout.cardio.undoneSaid'));
        announce(t('workout.cardio.undoneSaid'));
        onChanged();
      } else {
        setProblem(t(result === 'conflict' ? 'workout.cardio.undoLate' : 'cardioLog.undoFailed'));
      }
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('cardioLog.undoFailed'));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const problemLine =
    problem === null ? null : (
      <ProblemText occurrence={occurrence} style={[styles.small, { color: color.text }]}>
        {problem}
      </ProblemText>
    );
  const note = undoneNote === null || shown !== null ? null : <Text style={[styles.small, { color: color.textSecondary }]}>{undoneNote}</Text>;

  if (shown !== null) {
    // Built outside the JSX (the raw-text guard reads what is inside it). Only a typed record can be taken back; Apple Health's is the watch's.
    const undoButton =
      shown.kind === 'typed' ? <Button label={t('cardioLog.undo')} accessibilityLabel={t('workout.cardio.undoLabel')} variant="text" disabled={busy} onPress={() => void undo()} /> : null;
    const source = shown.kind === 'health' ? <Text style={[styles.small, { color: color.textSecondary }]}>{t('cardioLog.fromHealth')}</Text> : null;
    return (
      <View testID="cardio-row" style={[styles.block, { borderColor: color.line }]}>
        <View style={styles.row}>
          <Icon name="checkmark.circle.fill" size="small" tone="accent" />
          <Text style={[styles.text, styles.bold, styles.grow, { color: color.text }]}>{t('workout.cardio.loggedSaid', { minutes: shown.minutes })}</Text>
          {undoButton}
        </View>
        {source}
        <Text style={[styles.small, { color: color.textSecondary }]}>{t('train.cardioGoes')}</Text>
        {problemLine}
      </View>
    );
  }

  return (
    <View testID="cardio-row" style={[styles.block, { borderColor: color.line }]}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={[styles.text, styles.bold, { color: color.text }]}>{t('train.cardio')}</Text>
          <Text style={[styles.small, { color: color.textSecondary }]}>{t(short && planned.place === 'AFTER_LIFT' ? 'train.cardioOptional' : PLACE[planned.place])}</Text>
        </View>
        <Text style={[styles.text, { color: color.text }]}>{t('train.cardioMinutes', { minutes: planned.minutes })}</Text>
        <Button label={t('train.cardioDone')} accessibilityLabel={t('train.cardioDoneLabel', { minutes: planned.minutes })} variant="secondary" size="sm" onPress={() => void done()} disabled={busy} />
      </View>
      {note}
      {problemLine}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm, gap: tokens.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  grow: { flex: 1 },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
