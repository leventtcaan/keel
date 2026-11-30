/**
 * Adding a move, thought for the user (K-1382, ADR-180 #4): a move the catalog has asks nothing (its muscles, joints and
 * equipment are the catalog's); its sets and reps start from the program's own pattern, with the reason in one line, and it
 * goes at the end of the day or after a move the user picks. Pure: the picker, the program editor, the session and the tests
 * share it. Nothing here decides for the engine: it is where the user's own numbers start, changed with the steppers.
 */
import type { components } from '@/api/schema';

import { workoutParams as P } from './params';
import type { Move } from './trainData';

type Schemas = components['schemas'];
type Kind = Schemas['Exercise']['kind'];
export type RepRange = Schemas['RepRange'];

/** A move of a day as the program has it: its sets and rep range. */
export type Planned = { exerciseId: string; sets: number; reps: RepRange };

/** Where the numbers came from, for the one line under them. */
export type Basis = 'day' | 'program' | 'start';
export type Suggestion = { sets: number; reps: RepRange; basis: Basis };

/** Where the move goes: after the last move, or after one the day has. */
export type Placement = { after: string | null };

/** The value most moves have; on a tie the first of them in the day's order. */
function most<T>(values: T[], key: (value: T) => string): T | undefined {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(key(value), (counts.get(key(value)) ?? 0) + 1);
  let best: T | undefined;
  let bestCount = 0;
  for (const value of values) {
    const count = counts.get(key(value)) ?? 0;
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

/**
 * The sets and reps a move starts with: those most of the day's moves of its kind have (a one-joint move like the day's other
 * one-joint moves); else the whole program's moves of its kind; else program_new_move_sets and the engine's range of its
 * kind (K-968), for a program with no move of that kind yet.
 */
export function suggestion(kind: Kind, day: Planned[], program: Planned[], byId: ReadonlyMap<string, Move>): Suggestion {
  const ofKind = (moves: Planned[]) => moves.filter((m) => byId.get(m.exerciseId)?.kind === kind);
  for (const [basis, moves] of [['day', ofKind(day)], ['program', ofKind(program)]] as const) {
    const sets = most(moves, (m) => String(m.sets))?.sets;
    const reps = most(moves, (m) => `${m.reps.min}-${m.reps.max}`)?.reps;
    if (sets !== undefined && reps !== undefined) return { sets, reps: { ...reps }, basis };
  }
  return { sets: P.programNewMoveSets, reps: { ...P.programNewMoveReps[kind] }, basis: 'start' };
}

/** The day's moves with the new one in its place; the day unchanged when it has the move already. */
export function placed<T extends { exerciseId: string }>(day: T[], move: T, placement: Placement): T[] {
  if (day.some((m) => m.exerciseId === move.exerciseId)) return day;
  const at = placement.after === null ? -1 : day.findIndex((m) => m.exerciseId === placement.after);
  const index = at < 0 ? day.length : at + 1;
  return [...day.slice(0, index), move, ...day.slice(index)];
}

/** One step of a rep range: both ends move together, never under one rep or past the contract's most. */
export function steppedReps(reps: RepRange, by: number, max: number): RepRange {
  if (reps.min + by < 1 || reps.max + by > max) return reps;
  return { min: reps.min + by, max: reps.max + by };
}
