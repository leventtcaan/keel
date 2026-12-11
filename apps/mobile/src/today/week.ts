/**
 * This week (K-969, ADR-077 #1): which face the screen shows, read from what the server said. The week is the server's:
 * its Monday from the program (Program.weekOf, K-995), else the consistency (Consistency.weekOf), its number from the
 * first eight weeks (FirstWeeks.week) and the record from the consistency. The phone lays that week's days out and
 * counts the days to a date the server gave (ADR-077 Ek 2); it works out no week, no call day and no state. Today is the
 * server's (Program.today, K-995) on the whole screen, as the training screens read it (src/train/week.ts › todayFor); the
 * phone's calendar day only without the server's word (offline, a copy kept, an older server).
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { t } from '@/copy';

import { type Loaded, type LockedCall, type TodayData, load, localDay } from './today';

type Schemas = components['schemas'];
export type Weekday = Schemas['Weekday'];

/** The week as the strip shows it, Monday first (the server's week, Consistency.WEEK_STARTS_ON). */
export const WEEK: readonly Weekday[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const DAY_MS = 24 * 60 * 60 * 1000;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The weekday of a calendar day (YYYY-MM-DD), read as a date only: no time zone moves it. */
export function weekdayOf(day: string): Weekday {
  return WEEK[(new Date(time(day)).getUTCDay() + 6) % 7];
}

/** The calendar day `days` on from `day` (back when negative). */
export function addDays(day: string, days: number): string {
  return new Date(time(day) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The days from `from` to `to`: 0 the same day, 1 the next, negative once past. Counted, not decided. */
export function daysBetween(from: string, to: string): number {
  return Math.round((time(to) - time(from)) / DAY_MS);
}

const mondayOf = (day: string) => addDays(day, -WEEK.indexOf(weekdayOf(day)));

/**
 * The Monday this week began, the server's: the program's week, the one its sessions are laid out on (Program.weekOf,
 * K-995); without a program, the consistency's. Neither (no program, no call yet or no consent), the week of today on
 * the phone's calendar: the strip still has seven days to lay out, with nothing planned on them.
 */
export function weekMonday(consistency: Loaded<Schemas['Consistency']>, program: Loaded<Schemas['Program']>, today: string): string {
  if (program.state === 'ready' && program.value.weekOf !== undefined) return program.value.weekOf;
  if (consistency.state === 'ready') return consistency.value.weekOf;
  return mondayOf(today);
}

export type StripDay = { weekday: Weekday; date: string; trained: boolean; logged: boolean; planned: boolean; today: boolean };

/**
 * The week's seven days: a session done (✓), a log (a weigh-in), a session still to come, today or later (the server's
 * week: a moved one on its new day, a skipped one no more). A day with none of them is only empty: nothing says missed (U7).
 */
export function stripDays(monday: string, today: string, week: Schemas['WeekSession'][], trainedOn: string[], loggedOn: string[]): StripDay[] {
  return WEEK.map((weekday, i) => {
    const date = addDays(monday, i);
    const trained = trainedOn.includes(date);
    // Only today and the days to come: a session of a day gone by, not done, is no ring (nothing reads as missed, U7).
    const planned = !trained && date >= today && week.some((s) => s.date === date && s.skipped !== true);
    return { weekday, date, trained, logged: loggedOn.includes(date), planned, today: date === today };
  });
}

export type WeekHead = {
  /** The week's number, while the server names it (the first eight weeks and the ninth); none after. */
  week: number | null;
  record: { onTrack: number; counted: number } | null;
  /** No week over yet: the record counts by week ("Counted by week"). */
  countedByWeek: boolean;
};

export function weekHead(consistency: Loaded<Schemas['Consistency']>, firstWeeks?: Loaded<Schemas['FirstWeeks']>): WeekHead {
  const week = firstWeeks?.state === 'ready' ? firstWeeks.value.week : null;
  const counted = consistency.state === 'ready' ? consistency.value.record : null;
  const record = counted !== null && counted.countedWeeks > 0 ? { onTrack: counted.onTrackWeeks, counted: counted.countedWeeks } : null;
  // Without the consent the record is not there to explain (ADR-072 Ek 1: no consent, no line).
  const countedByWeek = record === null && (consistency.state === 'ready' || consistency.state === 'none');
  return { week, record, countedByWeek };
}

/**
 * The record of weeks on track as one line, for This week and Progress alike (K-1045, T-8): the server's two numbers
 * (Consistency.record: the weeks counted, the weeks on track among them) in one wording, so the two screens never say
 * the same thing two ways. Not the week's number (WeekHead.week), which is where the user stands in the first eight weeks.
 */
export function weekRecordText(record: { onTrack: number; counted: number }): string {
  return t(record.counted === 1 ? 'thisWeek.onTrackOne' : 'thisWeek.onTrack', record);
}

/**
 * The first session still to come after today in the server's week (not skipped), for a day with none: its program day
 * and its date. With none left this week, the program's first training day of next week (by its weekday, Monday first),
 * so a rest day at the week's end still names what comes (K-1521, O09). None when the days carry no weekday.
 * The week is the server's; nothing is chosen here.
 */
export function nextSession(week: Schemas['WeekSession'][] | undefined, days: Schemas['ProgramDay'][], today: string): { day: Schemas['ProgramDay']; date: string } | null {
  const next = (week ?? []).filter((s) => s.date > today && s.skipped !== true).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const day = next === undefined ? undefined : days.find((d) => d.id === next.programDayId);
  if (next !== undefined && day !== undefined) return { day, date: next.date };
  const nextMonday = addDays(mondayOf(today), WEEK.length);
  const first = days
    .filter((d) => d.weekday !== undefined)
    .sort((a, b) => WEEK.indexOf(a.weekday as Weekday) - WEEK.indexOf(b.weekday as Weekday))[0];
  return first === undefined ? null : { day: first, date: addDays(nextMonday, WEEK.indexOf(first.weekday as Weekday)) };
}

export type Hero =
  | { kind: 'paused' }
  | { kind: 'monday'; week: number | null; questions: number }
  | { kind: 'call'; decision: Schemas['Decision']; declined: boolean; weighInWeek?: Schemas['WeighInWeek']; readiness?: Schemas['Readiness'] }
  | { kind: 'locked'; call: LockedCall; weighInWeek?: Schemas['WeighInWeek']; readiness?: Schemas['Readiness'] }
  | { kind: 'firstWeek'; firstCallOn: string | null; weighInWeek?: Schemas['WeighInWeek'] }
  | { kind: 'callsOff' }
  | { kind: 'none' };

/**
 * The one block at the top (ADR-077 #1), most pressing first: the check-in open ("Open your call", ADR-077 #2), in a
 * paused week too (the state's card stays above it); a week paused (the state's card, with "I'm back"); this week's call (declined: "Not applied", K-963); no call yet, the first
 * week and the first call's day (ADR-077 Ek 2); without the health data consent, the calls are off (ADR-072 Ek 1).
 */
export function heroOf(data: TodayData): Hero {
  // The check-in first, a paused week too: in a paused week it asks whether the state still holds (STATE_STILL).
  const checkIn = data.checkIn;
  if (checkIn?.state === 'ready' && !checkIn.value.answered) {
    const week = data.firstWeeks?.state === 'ready' ? data.firstWeeks.value.week : null;
    // The server says the call is open (due now): the hero says Today, never a weekday (the check-in week is named by an earlier day when back after a gap).
    return { kind: 'monday', week, questions: checkIn.value.questions.length };
  }
  if (data.state?.state === 'ready') return { kind: 'paused' };
  const { decision } = data;
  // The week's weigh-ins (ADR-089 Ek 1, every week since K-1278): on a call as on "Your start".
  // After the first call the consistency has the block every week (K-1278, ADR-098 #5); before it, the first weeks have it.
  const weighInWeek =
    (data.consistency.state === 'ready' ? data.consistency.value.weighInWeek : undefined) ?? (data.firstWeeks?.state === 'ready' ? data.firstWeeks.value.weighInWeek : undefined);
  const counter = weighInWeek === undefined ? {} : { weighInWeek };
  // Where the next call stands (K-1453, ADR-252): after the first call, on the call's block.
  const readiness = data.consistency.state === 'ready' ? data.consistency.value.readiness : undefined;
  const ready = readiness === undefined ? {} : { readiness };
  // A locked call keeps the next call's standing too (K-1458): it is about the next call, never this one's content.
  if (decision.state === 'ready')
    return { kind: 'call', decision: decision.value, declined: decision.value.application.state === 'DECLINED', ...counter, ...ready };
  // A call the account has not unlocked (ADR-091 Ek 1): ready, nothing of what it says.
  if (decision.state === 'locked') return { kind: 'locked', call: decision.value, ...counter, ...ready };
  if (decision.state === 'consent') return { kind: 'callsOff' };
  if (decision.state === 'none') {
    const firstCallOn = data.firstWeeks?.state === 'ready' ? (data.firstWeeks.value.firstCallOn ?? null) : null;
    return { kind: 'firstWeek', firstCallOn, ...counter };
  }
  return { kind: 'none' };
}

/**
 * Whether the hero is the weekly call itself, the part the first-use guide's "Your weekly call" step points at. "Calls are off", a paused
 * week and a week with nothing to show have a hero (or none) that is not a call: the guide leaves that step out (Evre 7).
 */
export const guideCallStep = (hero: Hero): boolean => hero.kind === 'monday' || hero.kind === 'call' || hero.kind === 'locked' || hero.kind === 'firstWeek';

export type WeekLogs = { workouts: Loaded<Schemas['Workout'][]>; weighIns: Loaded<Schemas['WeighIn'][]> };

/**
 * The week's workouts and weigh-ins, Monday to today; the weigh-ins are health data (CONSENT_REQUIRED without it). The
 * Monday and today are the server's (Program.today, K-995; the phone's day without it): a Monday after today (the server
 * already in a new week) reads today alone, never a range that turns over.
 */
export async function loadWeekLogs(api: ApiClient, monday: string, today: string): Promise<WeekLogs> {
  const query = { from: monday <= today ? monday : today, to: today };
  const [workouts, weighIns] = await Promise.all([
    load(() => api.GET('/v1/workouts', { params: { query } })),
    load(() => api.GET('/v1/weigh-ins', { params: { query } })),
  ]);
  return { workouts, weighIns };
}

const daysOf = (times: string[]) => [...new Set(times.map((at) => localDay(new Date(at))))];

/** The days a workout was finished, on the phone's calendar; one still open is no session done yet. */
export function trainedDays(workouts: Loaded<Schemas['Workout'][]> | undefined): string[] {
  return workouts?.state === 'ready' ? daysOf(workouts.value.filter((w) => w.endedAt !== undefined).map((w) => w.startedAt)) : [];
}

/** The days with a weigh-in. */
export function loggedDays(weighIns: Loaded<Schemas['WeighIn'][]> | undefined): string[] {
  return weighIns?.state === 'ready' ? daysOf(weighIns.value.map((w) => w.measuredAt)) : [];
}
