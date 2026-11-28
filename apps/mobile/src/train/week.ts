/**
 * This week's sessions as the Train tab reads them (K-970, ADR-073 Ek 3). Every date, move and flag is the server's
 * (`Program.week`: moved, skipped, short, today's swaps; `Program.today`); nothing here moves a session or works out a chain. The phone
 * finds today's date among the server's dates, puts a session's moves in its order with today's swaps in their place,
 * and names the split from the days' names (a day's copy says which split it is from).
 */
import type { components } from '@/api/schema';
import { has, t } from '@/copy';
import type { LocalRecord } from '@/sync/store';

import { localDay } from '@/today/today';
import { addDays } from '@/today/week';

import { type ActiveWorkout, activeWorkout } from './workout';

type Schemas = components['schemas'];
type Weekday = Schemas['Weekday'];

export type Found = { session: Schemas['WeekSession']; day: Schemas['ProgramDay'] };
/** A move of the session; `insteadOf`: the planned move it stands in for today (a swap, today only). */
export type SessionMove = { planned: Schemas['PlannedExercise']; insteadOf?: Schemas['PlannedExercise'] };
export type WeekRow = Found & { weekday: Weekday };

const BY_UTC_DAY: readonly Weekday[] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

/** The weekday of a calendar day (YYYY-MM-DD), read as a date only: no time zone moves it. */
export function weekdayOf(date: string): Weekday {
  return BY_UTC_DAY[new Date(`${date}T00:00:00Z`).getUTCDay()];
}

function found(program: Schemas['Program'], session: Schemas['WeekSession']): Found | null {
  const day = program.days.find((d) => d.id === session.programDayId);
  return day === undefined ? null : { session, day };
}

const sessions = (program: Schemas['Program']): Found[] =>
  [...(program.week ?? [])]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((s) => found(program, s) ?? []);

/**
 * The week's session on a calendar day, with its program day: the one rule of "today's session" (K-1274). The server laid
 * the week out (`Program.week`: moved and skipped sessions carry the date they stand on), so a day's session is the one
 * whose date it is, never the one whose weekday it is. Every screen that asks which session is today reads it here
 * (sessionState, todaySession, programToday).
 */
export function sessionOnDay(program: Schemas['Program'], day: string): Found | null {
  return sessions(program).find((f) => f.session.date === day) ?? null;
}

/**
 * The week's session on the server's today (`Program.today`, the user's calendar; K-995), with its program day; none on a
 * day without one. Never the phone's clock: travelling, the phone's date is another day than the server's. Without the
 * server's word on today, no session is taken for today.
 */
export function todaySession(program: Schemas['Program']): Found | null {
  if (program.today === undefined) return null;
  return sessionOnDay(program, program.today);
}

/**
 * The session the server moved off today ("Move it"): the one moved that can still be undone, as only today's move can
 * (`undoable`); today is rest, and where it went is its date. Not by `movedFrom`: that is the session's own day in the
 * program, which a session moved twice, or pushed along in a chain, does not share with today.
 */
export function movedOffToday(program: Schemas['Program']): Found | null {
  return sessions(program).find((f) => f.session.moved === true && f.session.undoable === true) ?? null;
}

/**
 * Today's session, as the Train tab and This week read it (K-970, K-969, K-995):
 * - `onPhone`: a workout on this phone not finished (its sets may still be in the queue): it is continued, never a second
 *   one started; today's session is under way when it is that session.
 * - `done`: a workout finished today, any session or none (a free workout), on this phone (the finish may still be in the
 *   queue) or the server's DONE for today's session; `finished`: that workout, today's session's own first.
 * - `openElsewhere`: the server's OPEN with nothing of it on this phone: it goes on there, this phone starts none.
 * The phone's records come first; the server's word only after them. `stale`: the program is the copy kept offline;
 * then today is the phone's day and the copy's session states (OPEN, undoable, the move's preview) are not believed: they
 * were the server's when it was kept. Its DONE is: a finished session does not come undone.
 */
export type SessionStatus = 'onPhone' | 'done' | 'openElsewhere' | 'none';
export type SessionState = {
  today: string;
  stale: boolean;
  found: Found | null;
  status: SessionStatus;
  onPhone: ActiveWorkout | null;
  finished: Done | null;
};

/** A workout finished today: its server id (none yet when the phone's finish has not been sent), and its program day (none: a free workout). */
export type Done = { workoutId: string | null; programDayId: string | null };

export type TodayKind = 'restWeek' | 'done' | 'openElsewhere' | 'skipped' | 'session' | 'moved' | 'rest';

/**
 * What today's card says, in the one order both cards read it (the Train card, This week): a week off in force; a workout
 * done today (any session, a free one too); a session under way on another phone; today's session, skipped or not; the
 * session moved off today; rest. A workout under way on this phone is continued wherever the card puts it. A week off is
 * in force while today is not past `restUntil` (a copy kept offline may hold one that has ended); a move is believed only
 * from the server's own read, not from a copy.
 */
export function todayKind(program: Schemas['Program'], state: SessionState): TodayKind {
  if (program.restUntil !== undefined && state.today <= program.restUntil) return 'restWeek';
  if (state.status === 'done') return 'done';
  if (state.status === 'openElsewhere') return 'openElsewhere';
  if (state.found !== null) return state.found.session.skipped === true ? 'skipped' : 'session';
  if (!state.stale && movedOffToday(program) !== null) return 'moved';
  return 'rest';
}

/**
 * The program day the workout finished today names (as the Train card's title and This week's card): that workout's own,
 * not today's planned session; none for a free workout, or when nothing is done.
 */
export function finishedDay(program: Schemas['Program'], state: SessionState): Schemas['ProgramDay'] | null {
  const id = state.finished?.programDayId;
  return program.days.find((d) => d.id === id) ?? null;
}

/**
 * Today, as every training screen reads it (the Train card, Change, swap, the session): the server's (`Program.today`, the
 * user's calendar), unless the program is the copy kept offline or says none: then the phone's own day.
 */
export function todayFor(program: Schemas['Program'] | null, kept: boolean, now: Date): string {
  return program === null || kept || program.today === undefined ? localDay(now) : program.today;
}

export function sessionState({ program, kept, records, now }: { program: Schemas['Program']; kept: boolean; records: LocalRecord[]; now: Date }): SessionState {
  const stale = kept || program.today === undefined;
  const today = todayFor(program, kept, now);
  const found = sessionOnDay(program, today);
  // One left open past the server's close is closed there already: not under way, so today's session can start (K-972).
  const onPhone = activeWorkout(records, now.getTime());
  // A workout started on the server's day or on the phone's is today's: the two differ in the hours around midnight
  // (past it on the phone, not yet on the user's calendar), and a workout started before it is still today's.
  const days = [...new Set([today, localDay(now)])];
  const reported = found?.session.workout;
  // OPEN is not believed from a copy kept offline (it may be closed since); DONE is, from either (a finished session does not
  // come undone: the card and the week's rows, sessionDone, say the same).
  const server = stale ? undefined : reported;
  // The workout that makes today done: today's session's own (the phone's, else the server's); else any finished here.
  const own = found === null ? null : finishedOnPhone(records, days, found.day.id);
  const serverDone = found !== null && reported?.state === 'DONE' ? { workoutId: reported.id, programDayId: found.day.id } : null;
  const finished = own !== null ? { ...own, workoutId: serverDone?.workoutId ?? own.workoutId } : (serverDone ?? finishedOnPhone(records, days));
  let status: SessionStatus = 'none';
  if (found !== null && onPhone !== null && onPhone.programDayId === found.day.id && days.includes(localDay(new Date(onPhone.startedAt)))) status = 'onPhone';
  else if (finished !== null) status = 'done';
  else if (found !== null && server?.state === 'OPEN') status = onPhone !== null && onPhone.programDayId === found.day.id ? 'onPhone' : 'openElsewhere';
  return { today, stale, found, status, onPhone, finished };
}

/**
 * The newest workout on this phone started on `days` whose finish is kept (sent, or waiting to be): done, even before the
 * server has it; its server id once it has one. With `programDayId`, only that program day's.
 */
export function finishedOnPhone(records: LocalRecord[], days: string | readonly string[], programDayId?: string | null): Done | null {
  const on = [days].flat();
  const kept = (r: LocalRecord) => r.state !== 'REJECTED';
  const finished = new Set(records.filter((r) => r.kind === 'finish' && kept(r)).map((r) => r.parentClientId));
  const done = records
    .filter((r) => r.kind === 'workout' && kept(r) && finished.has(r.clientId))
    .filter((r) => {
      const body = r.body as Schemas['NewWorkout'];
      return on.includes(localDay(new Date(body.startedAt))) && (programDayId === undefined || (body.programDayId ?? null) === programDayId);
    })
    .sort((a, b) => b.seq - a.seq)[0];
  if (done === undefined) return null;
  return { workoutId: done.serverId, programDayId: (done.body as Schemas['NewWorkout']).programDayId ?? null };
}

/** The session's moves in its order: the short version's only, and a move swapped for today in its planned move's place. */
export function sessionMoves(day: Schemas['ProgramDay'], session: Schemas['WeekSession']): SessionMove[] {
  return session.exerciseIds.flatMap((id): SessionMove[] => {
    const swap = session.swaps?.find((s) => s.exercise.exerciseId === id);
    if (swap !== undefined) {
      const insteadOf = day.exercises.find((e) => e.exerciseId === swap.insteadOf);
      return [insteadOf === undefined ? { planned: swap.exercise } : { planned: swap.exercise, insteadOf }];
    }
    const planned = day.exercises.find((e) => e.exerciseId === id);
    return planned === undefined ? [] : [{ planned }];
  });
}

/**
 * What "Move it" would do now, as the server says (`WeekSession.movePreview`, K-995): each session it puts on a new day,
 * with its program day and the weekday of the new date; `conflict` when the server would refuse it. None without a preview.
 */
export function moveShifts(
  program: Schemas['Program'],
  session: Schemas['WeekSession'],
): { shifts: { day: Schemas['ProgramDay']; date: string; weekday: Weekday }[]; conflict: NonNullable<Schemas['MovePreview']['conflict']> | null } | null {
  const preview = session.movePreview;
  if (preview === undefined) return null;
  const shifts = preview.shifts.flatMap((shift) => {
    const day = program.days.find((d) => d.id === shift.programDayId);
    return day === undefined ? [] : [{ day, date: shift.date, weekday: weekdayOf(shift.date) }];
  });
  return { shifts, conflict: preview.conflict ?? null };
}

/**
 * Whether a session of the week is done: a workout of its program day finished on this phone this week (its finish may
 * still wait to be sent; the day it was done on does not matter: SessionWorkout is the program day's latest workout of the
 * week, so a session done a day late or early still counts), or the server's DONE (`WeekSession.workout`). A finished
 * session does not come undone, so the server's DONE is believed from a copy kept offline too (unlike OPEN, which is not).
 * The week is the server's (`Program.weekOf`); without it the session's own date. The one rule for a row's tick and its Start.
 */
export function sessionDone(program: Schemas['Program'], row: Found, records: LocalRecord[]): boolean {
  if (row.session.workout?.state === 'DONE') return true;
  // The week is the server's (`weekOf`); the phone only matches its not yet sent records to it, seven days on from that Monday
  // by the phone's calendar (a workout near midnight in another time zone can fall on the edge: a known limit).
  const week = program.weekOf === undefined ? [row.session.date] : Array.from({ length: 7 }, (_, i) => addDays(program.weekOf as string, i));
  return finishedOnPhone(records, week, row.day.id) !== null;
}

/** The week's sessions but today's (the server's today), in date order, each on the weekday of its date. */
export function weekRows(program: Schemas['Program'], today: string | undefined = program.today): WeekRow[] {
  return sessions(program)
    .filter((f) => f.session.date !== today)
    .map((f) => ({ ...f, weekday: weekdayOf(f.session.date) }));
}

/** A day of the program on no weekday, and whether a workout of it was finished this week. */
export type AnyDayRow = { day: Schemas['ProgramDay']; done: boolean };

/**
 * The program's days on no weekday ("any day": a program typed or brought in): the server puts no session of the week on them
 * (`Program.week` is the calendar, and a day on no weekday is not on it), so nothing else can start them. Each is a row of its
 * own, started on any day; done once a workout of it was finished this week on this phone (the week is the server's `weekOf`,
 * as for the dated sessions). Evre 7, issue 684: without these rows such a program left Train at "Rest" with no way to a workout.
 */
export function anyDayRows(program: Schemas['Program'], records: LocalRecord[], today: string): AnyDayRow[] {
  const week = program.weekOf === undefined ? [today] : Array.from({ length: 7 }, (_, i) => addDays(program.weekOf as string, i));
  return program.days.filter((day) => day.weekday === undefined).map((day) => ({ day, done: finishedOnPhone(records, week, day.id) !== null }));
}

/**
 * The program's split in words: the user's own is their own; a generated one is each split its days are from, once, in
 * the days' order ("Upper / Lower + Push / Pull / Legs"), never one name for the whole.
 */
export function splitName(program: Schemas['Program']): string {
  if (program.source === 'OWN') return t('train.split.own');
  // The server names a generated day by its whole copy key ("programDays.upper_a.name", K-996); its split sits beside it.
  const names = program.days.flatMap((day) => {
    const key = day.nameKey?.replace(/\.name$/, '.split');
    return key !== undefined && key !== day.nameKey && has(key) ? [t(key)] : [];
  });
  return [...new Set(names)].join(t('train.split.join'));
}
