import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';

import { Button } from '@/components/Button';
import { useCoachOffered } from '@/coach/useCoachOffered';
import { ProblemText, announce, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { LocalRecord } from '@/sync/store';
import { CoachRow } from '@/today/CoachRow';
import { load, readCall } from '@/today/today';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import { AnyDayRows } from '@/train/AnyDayRows';
import { BuildProgramPrompt } from '@/train/BuildProgramPrompt';
import { EmptyWorkout } from '@/train/EmptyWorkout';
import { CallRow } from '@/train/CallRow';
import { changeToday } from '@/train/changes';
import { DoneSessions } from '@/train/DoneSessionList';
import { type DoneSession, doneOfDay, readDone, weeksOf } from '@/train/doneSessions';
import { programNotes, restNote } from '@/train/program';
import { TodayCard } from '@/train/TodayCard';
import { movesOf } from '@/train/trainData';
import { WeekRow } from '@/train/WeekRow';
import { FloorCard } from '@/wall/FloorCard';
import { type WeekRow as WeekSessionRow, anyDayRows, finishedDay, movedOffToday, sessionDone, sessionState, splitName, todayKind, weekRows } from '@/train/week';
import { activeWorkout } from '@/train/workout';

type Schemas = components['schemas'];

/**
 * The Train tab (K-405, K-217, K-970; prototype `#train`): the program's split and days, the calls of the deload ladder
 * in force, today's card (the session the server put on today, with Start and Change), and the rest of the week as the
 * server laid it out, moved and skipped sessions marked. A day without a session starts any of the week's. A workout
 * under way is continued, not started again. Offline, the copy kept on the phone, saying so (ADR-006). Nothing is
 * computed here: every date, move and number is the server's.
 */
export default function TrainScreen() {
  const { api, training, workoutRecords, state } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const { data, reload } = useReadOnFocus(
    useCallback(async (day: string) => {
      // A state declared, as the phone last knew it (K-518): a busy week brings its least dose (K-528).
      // The user's own moves too: an own program names them by the user's words, never by their id (K-968).
      // This week's call too (a row above the card; K-970).
      // A workout under way or done: the phone's records first (sets and a finish may still be in the queue), then the
      // server's word (WeekSession.workout, K-995) — sessionState.
      // The sessions done this week and the last (K-1488): what was logged and how long it took. Unread, the list is not shown.
      const [read, own, records, declared, decision, done] = await Promise.all([
        training.read(api),
        training.own(api),
        workoutRecords(),
        state.current().catch(() => null),
        load(() => api.GET('/v1/decisions/current')).then(readCall),
        readDone({ api, training, workoutRecords }, day).catch(() => null),
      ]);
      // The user's check-in day, for a skipped session's line ("Sunday reads what happened"); read only when a session of
      // the week is skipped.
      const skipped = read.program.state === 'ready' && read.program.value.week?.some((s) => s.skipped === true) === true;
      const profile = skipped ? await load(() => api.GET('/v1/profile')) : null;
      const checkInDay = profile?.state === 'ready' ? profile.value.schedule.checkInDay : null;
      return { ...read, own, records, declared, decision, checkInDay, done, day };
    }, [api, training, workoutRecords, state]),
    { afterSaves: true },
  );
  // The coach beside what the user looks at (ADR-092 Ek 2 #1): it prepares sets, cardio and swaps (ADR-277). Free text, so only
  // while the server's model is on (K-1282), read once the tab's first read is on screen, as This week does.
  const coachOffered = useCoachOffered(data !== null);

  // The row of the week opened in place (ADR-110 #1): closed again when the week is read again, so a day the program no
  // longer has (or one put back later) never opens by itself.
  const [opened, setOpened] = useState<{ day: string; over: typeof data } | null>(null);
  const openWeekDay = opened !== null && opened.over === data ? opened.day : null;
  // The program the server just answered (an undo, the full workout back), shown until the tab reads again.
  const [answered, setAnswered] = useState<{ program: Schemas['Program']; over: typeof data } | null>(null);
  const read = data?.program.state === 'ready' ? data.program.value : null;
  const program = answered !== null && answered.over === data ? answered.program : read;
  const moves = movesOf(data, data?.own ?? []);
  // Today's change undone or the full workout back (K-995): one at a time (a ref: two taps in one moment both see
  // state from before either ran); what came of it said under the card.
  const [changing, setChanging] = useState(false);
  const sending = useRef(false);
  const [notice, setNotice, occurrence] = useProblem();
  const changeToday_ = async (programDayId: string, change: 'UNDO' | 'FULL') => {
    if (sending.current || program === null) return;
    sending.current = true;
    setChanging(true);
    const before = program;
    const answer = await changeToday(api, programDayId, change);
    sending.current = false;
    setChanging(false);
    if (answer.kind === 'conflict') setNotice(t(change === 'UNDO' ? 'todayChange.started' : 'train.dayChanged'));
    else if (answer.kind !== 'done') setNotice(t(SAID[answer.kind]));
    else {
      setAnswered({ program: answer.program, over: data });
      // An undo the server answered without undoing (the day turned meanwhile, nothing to undo): never called undone.
      if (change === 'UNDO' && !undone(before, answer.program, programDayId)) setNotice(t('train.notUndone'));
      else {
        setNotice(null);
        announce(t(change === 'UNDO' ? 'train.undone' : 'train.fullBack'));
      }
    }
    reload();
  };

  // The session opens on the day; the workout is kept only once a set is logged (an empty workout is no session). One
  // screen per tap: a second tap before the screen is up must not stack a second session (K-405 review).
  const opening = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opening.current = false;
    }, []),
  );
  const start = (programDayId: string) => {
    if (opening.current) return;
    opening.current = true;
    router.push({ pathname: '/workout', params: { day: programDayId } });
  };
  const editDay = (programDayId: string) => {
    if (opening.current) return;
    opening.current = true;
    router.push({ pathname: '/edit-program', params: { part: 'days', day: programDayId } });
  };

  const problem =
    data !== null && data.program.state === 'failed' ? (
      <View style={styles.note}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('train.failed')}</Text>
        <Button label={t('train.retry')} variant="secondary" size="sm" onPress={reload} />
      </View>
    ) : null;
  // No program (K-1037, ADR-084): said, and the way to build one.
  const none =
    data?.program.state === 'none' ? (
      <View style={styles.note}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('train.none')}</Text>
        <BuildProgramPrompt />
      </View>
    ) : null;
  const kept = data?.kept === true && program !== null ? <Text style={[styles.small, { color: color.muted }]}>{t('train.kept')}</Text> : null;
  // The first read on its way: a calm sign, not an empty page (simulator walk, K-970).
  const loading =
    data === null ? <ActivityIndicator accessible accessibilityLabel={t('train.loading')} color={color.muted} style={styles.loading} /> : null;
  if (program === null) {
    return (
      <Screen>
        {loading}
        {problem}
        {data === null ? null : <EmptyWorkout underWay={activeWorkout(data.records) !== null} />}
        {none}
      </Screen>
    );
  }

  const session = sessionState({ program, kept: data?.kept === true, records: data?.records ?? [], now: new Date() });
  const today = session.found;
  const active = session.onPhone;
  const days = t(program.days.length === 1 ? 'train.days.one' : 'train.days.other', { count: program.days.length });
  const notes = programNotes(program, data?.declared);
  // What the card says, by the one function This week reads too (todayKind).
  const kind = todayKind(program, session);
  // With no session today (and no week off), any of the week's can be started from its row.
  const pick = today === null && kind !== 'restWeek' && active === null;
  const rows = weekRows(program, session.today);
  // Days on no weekday have no session of the week: each starts from its own row (Evre 7, issue 684).
  const anyDays = anyDayRows(program, data?.records ?? [], session.today);
  const anyStartable = active === null && kind !== 'restWeek';
  // The review's changes in force (ADR-073 #3): how many, and the page that undoes each.
  const appliedCount = program.review?.applied.length ?? 0;
  const applied =
    appliedCount === 0 ? null : (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/edit-program', params: { part: 'changes' } })}
        style={({ pressed }) => [styles.applied, { backgroundColor: color.accentSoft, borderColor: color.accent }, pressed && styles.dim]}>
        <Text style={[styles.text, styles.bold, styles.grow, { color: color.text }]}>
          {t(appliedCount === 1 ? 'editProgram.applied.one' : 'editProgram.applied.other', { count: appliedCount })}
        </Text>
        <Text style={[styles.text, { color: color.text }]}>{t('editProgram.reviewChanges')}</Text>
      </Pressable>
    );
  const decision = data?.decision.state === 'ready' && data.decision.value.action.type !== 'NO_DECISION_YET' ? data.decision.value : null;
  // Six and seven days are the user's own (ADR-090 #3): a short note, never a push to fewer.
  const rest = restNote(program);
  const restRow =
    rest === null ? null : (
      <View style={[styles.restNote, { backgroundColor: color.accentSoft }]}>
        <SymbolView name="moon.zzz.fill" size={tokens.icon.small} tintColor={color.accent} />
        <Text style={[styles.small, styles.grow, { color: color.text }]}>{rest}</Text>
      </View>
    );
  // The one way a day is added (ADR-090 Ek 1): a sheet to pick the weekday, the server fills the day.
  const addDay =
    program.canAddDay === true ? (
      <Button label={t('train.addDay')} accessibilityLabel={t('train.addDayLabel')} variant="secondary" onPress={() => router.push('/add-day')} />
    ) : null;
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const weekHeading =
    rows.length === 0 ? null : (
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('train.thisWeek')}
      </Text>
    );
  // The sessions done (K-1488): this week's, then last week's; a tap opens what was logged and how long it took.
  const done = data?.done === null || data?.done === undefined ? null : weeksOf(data.done.sessions, data.day);
  const openDone = (session: DoneSession) => {
    if (opening.current) return;
    opening.current = true;
    router.push({ pathname: '/session-summary', params: { workout: session.clientId } });
  };
  const doneKept =
    done !== null && data?.done?.kept === true && done.thisWeek.length + done.lastWeek.length > 0 ? (
      <Text style={[styles.small, { color: color.muted }]}>{t('doneSessions.kept')}</Text>
    ) : null;
  const anyBlock =
    anyDays.length === 0 ? null : (
      <>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('programEditor.anyDay')}
        </Text>
        <AnyDayRows rows={anyDays} startable={anyStartable} onStart={start} />
      </>
    );
  return (
    <Screen editable head={t('train.head', { split: splitName(program), days })}>
      {active === null ? <EmptyWorkout underWay={false} /> : null}
      {applied}
      {decision !== null && <CallRow decision={decision} onChanged={reload} />}
      {kept}
      {notes.map((note) => (
        <Text key={note} style={[styles.text, { color: color.text }]}>
          {note}
        </Text>
      ))}
      {restRow}
      <TodayCard
        program={program}
        today={today}
        date={session.today}
        kind={kind}
        stale={session.stale}
        finishedDay={finishedDay(program, session)}
        movedAway={kind === 'moved' ? movedOffToday(program) : null}
        moves={moves}
        units={units}
        underWay={active !== null}
        canPick={pick && (rows.some((row) => startable(program, row, data?.records ?? [])) || anyDays.some((row) => !row.done))}
        checkInDay={data?.checkInDay ?? null}
        onStart={start}
        openWorkoutId={today?.session.workout?.state === 'OPEN' ? today.session.workout.id : null}
        onReload={reload}
        kept={data?.kept === true}
        records={data?.records ?? []}
        onChange={changing ? null : (id, change) => void changeToday_(id, change)}
        notice={
          notice === null ? null : (
            <ProblemText occurrence={occurrence} style={[styles.small, { color: color.text }]}>
              {notice}
            </ProblemText>
          )
        }
      />
      {coachOffered && <CoachRow />}
      <View style={styles.week}>
        {weekHeading}
        {/* One card, a row per session (K-1053): the date on a badge, the session, its state; as the app's grouped lists. */}
        <View style={[styles.weekCard, { backgroundColor: color.surface }, rows.length === 0 && styles.hidden]}>
          {rows.map((row, index) => {
            const rowDone = sessionDone(program, row, data?.records ?? []);
            // A done row opens what was done that day (K-1488), once the list read has its session; else its plan in place.
            const doneSession = rowDone ? doneOfDay(done?.thisWeek ?? [], row.day.id, row.session.workout?.id) : undefined;
            return (
              <WeekRow
                key={row.day.id}
                row={row}
                moves={moves}
                divided={index > 0}
                expanded={doneSession === undefined && openWeekDay === row.day.id}
                past={program.today !== undefined && row.session.date < program.today}
                done={rowDone}
                cardio={program.cardio?.sessions.some((s) => s.weekday === row.weekday) === true}
                onToggle={() => setOpened(openWeekDay === row.day.id ? null : { day: row.day.id, over: data })}
                onEdit={() => editDay(row.day.id)}
                onOpen={doneSession === undefined ? undefined : () => openDone(doneSession)}
                onStart={pick && startable(program, row, data?.records ?? []) ? () => start(row.day.id) : undefined}
              />
            );
          })}
        </View>
        {anyBlock}
        {addDay}
      </View>
      <DoneSessions title={t('doneSessions.thisWeek')} sessions={done?.thisWeek ?? []} program={program} onOpen={openDone} />
      <DoneSessions title={t('doneSessions.lastWeek')} sessions={done?.lastWeek ?? []} program={program} onOpen={openDone} />
      {doneKept}
    </Screen>
  );
}

/**
 * Whether today's undo did undo: the session no longer skipped, or back off the day it was moved to, on the same day of
 * the server's. Compared with what was sent, as the server answers 200 with nothing changed when there is nothing to undo.
 */
function undone(before: Schemas['Program'], after: Schemas['Program'], programDayId: string): boolean {
  if (after.today !== before.today) return false;
  const was = before.week?.find((s) => s.programDayId === programDayId);
  const now = after.week?.find((s) => s.programDayId === programDayId);
  if (was === undefined || now === undefined) return false;
  if (was.skipped === true) return now.skipped !== true;
  return now.date !== was.date || now.moved !== true;
}

/** A session of the week that can be started from its row: not skipped, not done already (the one rule of its tick, sessionDone). */
const startable = (program: Schemas['Program'], row: WeekSessionRow, records: LocalRecord[]) => row.session.skipped !== true && !sessionDone(program, row, records);

const SAID = { conflict: 'todayChange.conflict', offline: 'todayChange.offline', failed: 'todayChange.failed' } as const;

/** The tab's frame; with a program, "Edit" beside the title (prototype `#train` › `.tlink`) and `head`, the program, right under it. */
function Screen({ children, editable = false, head }: { children: ReactNode; editable?: boolean; head?: string }) {
  const { color } = useTheme();
  const edit = editable ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('editProgram.editLabel')}
      onPress={() => router.push('/edit-program')}
      style={({ pressed }) => [styles.edit, pressed && styles.dim]}>
      <Text style={[styles.text, styles.bold, { color: color.accent }]}>{t('editProgram.edit')}</Text>
    </Pressable>
  ) : null;
  // The program's line belongs to the title: the floor's card comes under both, not between them (K-1564).
  const under = head === undefined ? null : <Text style={[styles.text, { color: color.textSecondary }]}>{head}</Text>;
  return (
    // Bottom edge too: inside native tabs the bottom inset includes the tab bar, so the "+" floats above it (K-1050).
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <View style={styles.frame}>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.top}>
            <View style={styles.grow}>
              <ScreenTitle>{t('screens.train.title')}</ScreenTitle>
            </View>
            {edit}
          </View>
          {under}
          <FloorCard />
          {children}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  note: { gap: tokens.space.sm },
  week: { gap: tokens.space.sm },
  weekCard: { borderRadius: tokens.radius.card, paddingHorizontal: tokens.space.md },
  grow: { flex: 1 },
  loading: { alignSelf: 'flex-start', minHeight: tokens.size.touch },
  top: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  edit: { minHeight: tokens.size.touch, minWidth: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  restNote: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, borderRadius: tokens.radius.card, padding: tokens.space.md },
  applied: { minHeight: tokens.size.touch, borderRadius: tokens.radius.card, borderWidth: tokens.border.outline, padding: tokens.space.md, flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  bold: { fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
  hidden: { display: 'none' },
  heading: { fontSize: tokens.type.heading, fontWeight: tokens.weight.bold },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  frame: { flex: 1 },
});
