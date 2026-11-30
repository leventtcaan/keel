import { router } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ProblemText, announce, useProblem } from '@/components/ProblemText';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { useAppServices } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import type { LocalRecord } from '@/sync/store';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { cardioPlannedOn } from './cardio';
import { cardioOff, effortNote, kindSymbol, startingKind, weekCount } from './cardioKinds';
import { recordCardio } from './cardioLog';
import { type TodaysCardio, todaysCardio } from './cardioToday';

type Schemas = components['schemas'];
type Href = Parameters<typeof router.push>[0];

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
  /** Opens the cardio sheet (the card's one-sheet-per-tap guard); a plain push without it. */
  onOpen?: (href: Href) => void;
};

const PLACE: Record<Schemas['PlannedCardio']['place'], string> = { AFTER_LIFT: 'train.cardioAfter', OFF_DAY_LOW_INTENSITY: 'train.cardioOffDay' };

/** The cardio sheet for today (`app/cardio-log.tsx`): the plan's minutes and place, or none for an extra session. */
export const cardioSheet = (date: string, planned: { minutes: number; place: string } | null): Href => ({
  pathname: '/cardio-log',
  params: { day: date, minutes: planned === null ? '' : String(planned.minutes), place: planned?.place ?? '' },
});

/** The kind's tile, as a move's (MoveThumb): what it was, the plain cardio figure with none said. Decorative. */
function CardioThumb({ kind }: { kind: Schemas['CardioKind'] | undefined }) {
  const { color } = useTheme();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.tile, { backgroundColor: color.surface }]}>
      <Icon name={kindSymbol(kind)} />
    </View>
  );
}

/**
 * Today's cardio on record (K-1019, ADR-200 #5): done with its minutes and what it was; one line says where it goes, as the code
 * does it (ProgramController cardioThisWeek): the week's count, and the week's call reads the weight trend, cardio is not added
 * to the food (K-30). The talk test said too hard or too easy gets the pace for next time (G2 K-33). Undo where it is typed.
 */
export function CardioLogged({
  record,
  program,
  date,
  undo,
  busy,
  problem,
}: {
  record: Exclude<TodaysCardio, { kind: 'none' }>;
  program: Schemas['Program'];
  date: string;
  undo: (() => void) | null;
  busy: boolean;
  problem: ReactNode;
}) {
  const { color } = useTheme();
  const loggedLine =
    record.what === undefined
      ? t('workout.cardio.loggedSaid', { minutes: record.minutes })
      : t('cardio.loggedKind', { kind: t(`cardio.kind.${record.what}`), minutes: record.minutes });
  const count = weekCount(program, date, true);
  const note = effortNote(record.kind === 'typed' ? record.effort : undefined);
  // Built outside the JSX (the raw-text guard reads what is inside it). Only a typed record can be taken back; Apple Health's is the watch's.
  const undoButton = undo === null ? null : <Button label={t('cardioLog.undo')} accessibilityLabel={t('workout.cardio.undoLabel')} variant="text" disabled={busy} onPress={undo} />;
  const source = record.kind === 'health' ? <Text style={[styles.small, { color: color.textSecondary }]}>{t('cardioLog.fromHealth')}</Text> : null;
  const countLine = count === null ? null : <Text style={[styles.small, styles.bold, { color: color.text }]}>{t('cardio.weekCount', { done: count.done, of: count.of })}</Text>;
  const noteLine = note === null ? null : <Text style={[styles.small, { color: color.text }]}>{t(note)}</Text>;
  return (
    <View testID="cardio-row" style={[styles.block, { borderColor: color.line }]}>
      <View style={styles.row}>
        <View style={styles.tile}>
          <Icon name="checkmark.circle.fill" tone="accent" />
        </View>
        <Text style={[styles.text, styles.bold, styles.grow, { color: color.text }]}>{loggedLine}</Text>
        {undoButton}
      </View>
      <View style={styles.lines}>
        {source}
        {countLine}
        <Text style={[styles.small, { color: color.textSecondary }]}>{t('train.cardioGoes')}</Text>
        {noteLine}
        {problem}
      </View>
    </View>
  );
}

/**
 * One record of today's cardio and its Undo (K-1274's flow, ADR-200 #6): today's record as the phone and the server have it,
 * Done (kept once under one clientId) and Undo (takeBack). Shared by the planned row and the extra one.
 */
function useTodaysCardio({ program, kept, records, date, onChanged }: Pick<Props, 'program' | 'kept' | 'records' | 'date' | 'onChanged'>) {
  const { api, queue, takeBack, report } = useAppServices();
  // The session kept here a moment ago (the records are read again on the tab's next read), and the ones taken back since.
  const [mine, setMine] = useState<{ clientId: string; minutes: number; what?: Schemas['CardioKind'] } | null>(null);
  const [takenBack, setTakenBack] = useState<string[]>([]);
  const [undoneNote, setUndoneNote] = useState<string | null>(null);
  const [problem, setProblem, occurrence] = useProblem();
  const [busy, setBusy] = useState(false);
  // One id until it is kept: a try that said it failed may have been kept all the same, and the same clientId is saved once.
  const attempt = useRef<string | null>(null);
  const working = useRef(false); // two taps in the same moment must not keep two

  const record = todaysCardio({ program, kept, records, day: date });
  const own = record.kind === 'typed' && takenBack.includes(record.clientId) ? null : record;
  const shown: Exclude<TodaysCardio, { kind: 'none' }> | null =
    own !== null && own.kind !== 'none' ? own : mine !== null && !takenBack.includes(mine.clientId) ? { kind: 'typed', ...mine } : null;

  const done = async (minutes: number, what: Schemas['CardioKind'] | undefined) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    setUndoneNote(null);
    try {
      const clientId = (attempt.current ??= newClientId());
      await recordCardio(queue, { clientId, day: date, minutes, kind: what });
      attempt.current = null;
      setMine({ clientId, minutes, ...(what === undefined ? {} : { what }) });
      announce(t('workout.cardio.loggedSaid', { minutes }));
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
      const result = await takeBack(shown.clientId, async (id) => (await api.DELETE('/v1/cardio-sessions/{id}', { params: { path: { id } } })).response.status, shown.serverId);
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
  return { shown, done, undo, busy, problem, occurrence, undoneNote };
}

/**
 * Cardio on the Train tab, the workout's last move (ADR-200 #6, direction B; K-1274, ADR-098 #4, ADR-074 #3): the cardio the
 * program plans today, in a move's row: what it is (the kind logged last, or "Cardio, easy"), where it goes and the minutes,
 * Done in one tap (the plan's minutes and that kind) and Change, which opens the sheet (kind, minutes, talk test). What is on
 * record already is shown as done and never asked again (K-1019). The workout's last step keeps the same record through
 * `recordCardio`.
 */
export function CardioRow({ program, kept, records, date, short, onChanged, onOpen }: Props) {
  const { color } = useTheme();
  const planned = cardioPlannedOn(program, date);
  const today = useTodaysCardio({ program, kept, records, date, onChanged });
  if (planned === null) return null;

  const problemLine =
    today.problem === null ? null : (
      <ProblemText occurrence={today.occurrence} style={[styles.small, { color: color.text }]}>
        {today.problem}
      </ProblemText>
    );
  if (today.shown !== null) {
    const undo = today.shown.kind === 'typed' ? () => void today.undo() : null;
    return <CardioLogged record={today.shown} program={program} date={date} undo={undo} busy={today.busy} problem={problemLine} />;
  }
  const kind = startingKind(program, records);
  const note = today.undoneNote === null ? null : <Text style={[styles.small, { color: color.textSecondary }]}>{today.undoneNote}</Text>;
  const open = () => (onOpen ?? router.push)(cardioSheet(date, planned));
  return (
    <View testID="cardio-row" style={[styles.block, { borderColor: color.line }]}>
      <View style={styles.row}>
        <CardioThumb kind={kind} />
        <View style={styles.grow}>
          <Text style={[styles.text, styles.bold, { color: color.text }]}>{kind === undefined ? t('train.cardio') : t(`cardio.kind.${kind}`)}</Text>
          <Text style={[styles.small, { color: color.textSecondary }]}>{t(short && planned.place === 'AFTER_LIFT' ? 'train.cardioOptional' : PLACE[planned.place])}</Text>
        </View>
        <Text style={[styles.text, { color: color.text }]}>{t('train.cardioMinutes', { minutes: planned.minutes })}</Text>
        <Button
          label={t('train.cardioDone')}
          accessibilityLabel={t('train.cardioDoneLabel', { minutes: planned.minutes })}
          variant="secondary"
          size="sm"
          onPress={() => void today.done(planned.minutes, kind)}
          disabled={today.busy}
        />
      </View>
      <View style={styles.lines}>
        <Button label={t('cardio.change')} accessibilityLabel={t('cardio.changeLabel')} variant="text" disabled={today.busy} onPress={open} />
        {note}
        {problemLine}
      </View>
    </View>
  );
}

/**
 * Cardio on a day the program plans none (ADR-200 #6): a walk outside, an extra ride. One quiet line opens the same sheet; what
 * is on record today is shown as done, with Undo. None when cardio is off (the person said no) or the plan has it today (the
 * row above has it).
 */
export function CardioExtra({ program, kept, records, date, onChanged, onOpen, restWeek = false }: Omit<Props, 'short'> & { restWeek?: boolean }) {
  const { color } = useTheme();
  // A week off plans no cardio, but one done can still be logged (the planned row is not shown then).
  const planned = restWeek ? null : cardioPlannedOn(program, date);
  const off = cardioOff(program);
  // The steps cover a gaining week (ADR-200 #1): said where the cardio would be, and a session can still be logged.
  // Not from a copy kept offline: steps are health data, and a consent withdrawn since must not keep showing them.
  const covered = kept || program.cardioStepsCover === undefined ? null : t('cardio.stepsCover', { steps: formatNumber(program.cardioStepsCover) });
  const today = useTodaysCardio({ program, kept, records, date, onChanged });
  if (planned !== null || off) return null;
  const problemLine =
    today.problem === null ? null : (
      <ProblemText occurrence={today.occurrence} style={[styles.small, { color: color.text }]}>
        {today.problem}
      </ProblemText>
    );
  if (today.shown !== null) {
    const undo = today.shown.kind === 'typed' ? () => void today.undo() : null;
    return <CardioLogged record={today.shown} program={program} date={date} undo={undo} busy={today.busy} problem={problemLine} />;
  }
  return (
    <View testID="cardio-extra" style={[styles.block, { borderColor: color.line }]}>
      <View style={styles.row}>
        <CardioThumb kind={startingKind(program, records)} />
        <Text style={[styles.small, styles.grow, { color: color.textSecondary }]}>{covered ?? t('cardio.extraAsk')}</Text>
        <Button label={t('cardio.extraLog')} accessibilityLabel={t('cardio.extraLabel')} variant="text" onPress={() => (onOpen ?? router.push)(cardioSheet(date, null))} />
      </View>
      {today.undoneNote !== null && <Text style={[styles.small, { color: color.textSecondary }]}>{today.undoneNote}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm, gap: tokens.space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.touch },
  // Under the row's text, past the tile: the lines read as the move's own.
  lines: { paddingLeft: tokens.size.touch + tokens.space.sm, gap: tokens.space.xs, alignItems: 'flex-start' },
  tile: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.radius.button, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
