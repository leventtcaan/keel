/**
 * The sessions done this week and the last (K-1488): what was logged and how long it took, after End workout and later. The
 * server's list of workouts (GET /v1/workouts, a copy kept on the phone) joined with what the phone has not sent yet, each workout
 * once (history.ts › sessionsOf); only a finished one. When it ended and how long it was paused are the finish's (WorkoutFinish:
 * endedAt, pausedSeconds): a finish still on the phone is newer than the server's copy. The active time is counted by the server's
 * rule (ProgressSummary.activeMinutes, K-998): the length less the time paused, in whole minutes rounded half up. The week is the
 * user's Monday week, by the day a session started on the phone's calendar.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import type { LocalRecord } from '@/sync/store';
import { localDay } from '@/today/today';

import { sessionsOf } from './history';
import type { TrainingCache } from './trainData';

type Schemas = components['schemas'];

export type DoneSession = {
  clientId: string;
  /** The server's workout, once it has it. */
  serverId?: string;
  /** The server has it finished: a past session to correct (workout-edit, K-416). */
  editable: boolean;
  startedAt: string;
  endedAt: string;
  pausedSeconds: number;
  /** The active time: the length less the time paused. */
  minutes: number;
  pausedMinutes: number;
  /** The day it started on the phone's calendar. */
  day: string;
  programDayId?: string;
  note?: string;
  sets: Schemas['NewSet'][];
  /** The moves in the order first done. */
  moves: string[];
  /** Work sets only, as the end of a workout counts them (SetType). */
  workingSets: number;
};

const SECONDS_PER_MINUTE = 60;
const DAYS_PER_WEEK = 7;

/** Whole minutes rounded half up, as the server rounds them. */
const wholeMinutes = (seconds: number) => Math.floor(seconds / SECONDS_PER_MINUTE + 0.5);

/** The server's rule (K-998): the length less the time paused, in whole minutes rounded half up; never below zero. */
export function activeMinutes(startedAt: string, endedAt: string, pausedSeconds: number): number {
  const length = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
  return wholeMinutes(Math.max(0, length - pausedSeconds));
}

/** A calendar day (YYYY-MM-DD) moved by whole days; read as a date only, so no time zone moves it. */
function plusDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** The Monday of the day's week (ISO: Monday first). */
export function mondayOf(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay(); // Sunday 0
  return plusDays(day, -((weekday + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
}

/** The days the Train tab asks the server for: the Monday week before this one, to today. */
export function recentRange(today: string): { from: string; to: string } {
  return { from: plusDays(mondayOf(today), -DAYS_PER_WEEK), to: today };
}

/** The phone's last finish of a workout that was not refused; none: undefined. */
export function phoneFinish(records: LocalRecord[], clientId: string): LocalRecord | undefined {
  return records.filter((r) => r.kind === 'finish' && r.parentClientId === clientId && r.state !== 'REJECTED').sort((a, b) => a.seq - b.seq).at(-1);
}

/** Every finished session once, newest first: the server's and the phone's own. */
export function doneSessions(server: Schemas['Workout'][] | null, records: LocalRecord[], fromDay = ''): DoneSession[] {
  const byId = new Map((server ?? []).map((w) => [w.clientId, w]));
  return sessionsOf(server, records, fromDay).flatMap((session): DoneSession[] => {
    const found = byId.get(session.clientId);
    const finish = phoneFinish(records, session.clientId);
    const body = finish?.body as Schemas['WorkoutFinish'] | undefined;
    // A refused finish is none (phoneFinish); a refused workout is not among them (sessionsOf).
    const unsent = body !== undefined && finish?.state !== 'SYNCED';
    const endedAt = unsent ? body.endedAt : (found?.endedAt ?? body?.endedAt);
    if (endedAt === undefined) return [];
    const pausedSeconds = (unsent ? body.pausedSeconds : (found?.pausedSeconds ?? body?.pausedSeconds)) ?? 0;
    const started = records.find((r) => r.kind === 'workout' && r.clientId === session.clientId)?.body as Schemas['NewWorkout'] | undefined;
    const programDayId = found?.programDayId ?? started?.programDayId;
    return [
      {
        clientId: session.clientId,
        ...(found === undefined ? {} : { serverId: found.id }),
        editable: found?.endedAt !== undefined,
        startedAt: session.startedAt,
        endedAt,
        pausedSeconds,
        minutes: activeMinutes(session.startedAt, endedAt, pausedSeconds),
        pausedMinutes: wholeMinutes(pausedSeconds),
        day: localDay(new Date(session.startedAt)),
        ...(programDayId === undefined ? {} : { programDayId }),
        ...(session.note === undefined ? {} : { note: session.note }),
        sets: session.sets,
        moves: [...new Set(session.sets.map((s) => s.exerciseId))],
        workingSets: session.sets.filter((s) => s.setType === 'WORKING').length,
      },
    ];
  });
}

/** This Monday week's sessions and the last's, newest first; older ones are left out. */
export function weeksOf(sessions: DoneSession[], today: string): { thisWeek: DoneSession[]; lastWeek: DoneSession[] } {
  const monday = mondayOf(today);
  const before = plusDays(monday, -DAYS_PER_WEEK);
  return {
    thisWeek: sessions.filter((s) => s.day >= monday),
    lastWeek: sessions.filter((s) => s.day >= before && s.day < monday),
  };
}

/**
 * The session done for a row of this week's plan (K-1488), so a tap on a done row opens what was done: the server's workout of
 * that session first, else this week's latest of the same program day (the row's tick matches by program day, not by date).
 * None when the list does not have it (unread, or the tick is the server's word alone): the row then opens its plan in place.
 */
export function doneOfDay(thisWeek: DoneSession[], programDayId: string, workoutId: string | undefined): DoneSession | undefined {
  return (workoutId === undefined ? undefined : thisWeek.find((s) => s.serverId === workoutId)) ?? thisWeek.find((s) => s.programDayId === programDayId);
}

export type DoneRead = {
  sessions: DoneSession[];
  /** Not the server's list just now: its copy kept on the phone, or the phone's own sessions alone. */
  kept: boolean;
};

export type DoneDeps = {
  api: ApiClient;
  training: Pick<TrainingCache, 'recent'>;
  workoutRecords(): Promise<LocalRecord[]>;
};

/** The finished sessions from last Monday week to `today`: the Train tab's list and a session's summary read the same. */
export async function readDone(deps: DoneDeps, today: string): Promise<DoneRead> {
  const { from, to } = recentRange(today);
  const [recent, records] = await Promise.all([deps.training.recent(deps.api, from, to), deps.workoutRecords()]);
  const server = recent.read.state === 'ready' ? recent.read.value : null;
  return { sessions: doneSessions(server, records, from), kept: recent.kept || server === null };
}
