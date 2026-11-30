/**
 * What a cardio session was and how it felt (ADR-200 #3, #4). The kind is the person's, never the engine's: the next session
 * starts from the kind logged last (`ProgramCardio.lastKind`), so a person who rides the bike is offered the bike again without
 * a setting. No incline, speed or level: those differ from machine to machine; the pace is the talk test's (G2 K-33). The talk
 * test is kept with the session and changes no dose and no call; the line after it says the pace for next time.
 */
import type { SFSymbol } from 'expo-symbols';

import type { components } from '@/api/schema';
import type { LocalRecord } from '@/sync/store';
import { WEEK, addDays, weekdayOf } from '@/today/week';

type Schemas = components['schemas'];
export type CardioKind = Schemas['CardioKind'];
export type CardioEffort = Schemas['CardioEffort'];

/** The kinds in the order offered: the gym's machines first, then outside, then anything else steady. */
export const CARDIO_KINDS: readonly CardioKind[] = ['BIKE', 'WALK', 'WALK_OUTSIDE', 'ROWER', 'STAIRS', 'CROSS_TRAINER', 'OTHER'];

/** The talk test, easiest first; SHORT_SENTENCES is the pace (G2 K-33). */
export const CARDIO_EFFORTS: readonly CardioEffort[] = ['FULL_SENTENCES', 'SHORT_SENTENCES', 'FEW_WORDS'];

/** The pace the talk test aims at (G2 K-33: talking, in short sentences). */
export const TARGET_EFFORT: CardioEffort = 'SHORT_SENTENCES';

const SYMBOL: Record<CardioKind, SFSymbol> = {
  BIKE: 'figure.indoor.cycle',
  WALK: 'figure.walk',
  WALK_OUTSIDE: 'figure.hiking',
  ROWER: 'figure.rower',
  STAIRS: 'figure.stair.stepper',
  CROSS_TRAINER: 'figure.elliptical',
  OTHER: 'figure.mixed.cardio',
};

/** The symbol of a kind; with none said, the plain "cardio" figure. */
export function kindSymbol(kind: CardioKind | undefined): SFSymbol {
  return kind === undefined ? 'figure.mixed.cardio' : SYMBOL[kind];
}

/**
 * The kind the next session starts from: the one logged last, if any. A session typed on this phone and not read back yet is
 * newer than the server's word; with no cardio in the program (very active work) the phone's own records are all there is.
 */
export function startingKind(program: Schemas['Program'] | null, records: readonly LocalRecord[] = []): CardioKind | undefined {
  const own = [...records]
    .filter((r) => r.kind === 'cardio' && r.state !== 'REJECTED' && (r.body as Schemas['NewCardioSession']).kind !== undefined)
    .sort((a, b) => b.seq - a.seq)[0];
  return own === undefined ? program?.cardio?.lastKind : (own.body as Schemas['NewCardioSession']).kind;
}

/**
 * The line after a talk test (ADR-200 #4, G2 K-33): too hard, a little slower next time; too easy, a little brisker; the pace,
 * nothing to change. A copy key; the dose is not touched.
 */
export function effortNote(effort: CardioEffort | undefined): string | null {
  if (effort === 'FEW_WORDS') return 'cardio.effortNote.slower';
  if (effort === 'FULL_SENTENCES') return 'cardio.effortNote.brisker';
  return null;
}

/**
 * The week's count with a session just logged on `day` (ADR-200 #5): the days of that week (Monday to Sunday, ADR-074 Ek 1)
 * among the server's logged days, with `day` itself once when it was logged now; a copy of the program from another week
 * adds nothing to this one. Null with no weekly target (no cardio planned, or it is off): then there is no "of".
 */
export function weekCount(program: Schemas['Program'] | null, day: string, loggedNow: boolean): { done: number; of: number } | null {
  const cardio = program?.cardio;
  if (cardio === undefined || cardio.sessionsPerWeek === 0) return null;
  const monday = addDays(day, -WEEK.indexOf(weekdayOf(day)));
  const sunday = addDays(monday, 6);
  const days = new Set((cardio.loggedDays ?? []).filter((d) => d >= monday && d <= sunday));
  if (loggedNow) days.add(day);
  return { done: days.size, of: cardio.sessionsPerWeek };
}

/** Cardio the person turned off: their own plan with no session (ADR-074 #4). No row, no "log it" anywhere then. */
export function cardioOff(program: Schemas['Program'] | null): boolean {
  const cardio = program?.cardio;
  return cardio !== undefined && cardio.source === 'USER' && cardio.sessionsPerWeek === 0;
}
