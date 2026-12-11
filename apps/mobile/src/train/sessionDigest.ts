import type { components } from '@/api/schema';
import type { UnitSystem } from '@/units/units';

import { exerciseName } from './program';
import { setText } from './session';
import type { Move } from './trainData';

type Schemas = components['schemas'];

/** A move this app version no longer has is read as a plain load (its load model unknown), never left out: it was done. */
const PLAIN = { load: 'EXTERNAL' } as Schemas['Exercise'];

export type MoveDigest = {
  id: string;
  name: string;
  /** Work sets; a move of warm-ups only counts those it has. */
  sets: number;
  /** The heaviest work set in the app's own set wording ("75 kg × 10"); null when the move had no work set. */
  best: string | null;
};

export type SessionDigest = { minutes: number; workSets: number; moves: MoveDigest[] };

/**
 * A finished session in three numbers and one line per move (K-1513, K-1514): the active minutes the record has, the work
 * sets (warm-ups not counted) and the moves; each move with its work-set count and its best set (the heaviest, ties to the
 * most reps). Counting only; no new math beyond it.
 */
export function sessionDigest(
  session: { minutes: number; moves: readonly string[]; sets: readonly Schemas['NewSet'][] },
  known: ReadonlyMap<string, Move>,
  units: UnitSystem,
): SessionDigest {
  const work = session.sets.filter((s) => s.setType !== 'WARM_UP');
  const moves = session.moves.map((id): MoveDigest => {
    const all = session.sets.filter((s) => s.exerciseId === id);
    const mine = work.filter((s) => s.exerciseId === id);
    const best = mine.reduce<Schemas['NewSet'] | null>((top, s) => (top === null || s.loadKg > top.loadKg || (s.loadKg === top.loadKg && s.reps > top.reps) ? s : top), null);
    return {
      id,
      name: exerciseName(id, known),
      sets: mine.length > 0 ? mine.length : all.length,
      best: best === null ? null : setText(best, known.get(id) ?? PLAIN, units),
    };
  });
  return { minutes: session.minutes, workSets: work.length, moves };
}
