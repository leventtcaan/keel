/**
 * A move the catalog does not have, made the user's own from its name as read (K-1283, ADR-099 Ek 2 #4; K-1383, ADR-180 #4):
 * the same two plain questions as adding a move by hand, "Where do you feel it?" (a region) and "What do you move?" (a
 * machine or cable, free weights, your body), each answered from the name's words when they say it (inferred, shown,
 * changeable) and missing otherwise, for one tap. With both, the rest is worked out as by hand (train/ownAnswers.ts): one joint
 * or several, the load, the exact equipment, one side at a time and the muscles it is counted for. Nothing is guessed past
 * what the words say (U3): a name that says neither asks both, nothing technical.
 */
import type { components } from '@/api/schema';
import { type MoveWith, type Region, moveWithOf, regionOf, workedOut } from '@/train/ownAnswers';
import { workoutParams } from '@/train/params';

type Own = components['schemas']['NewCustomExercise'];
export type FieldState = 'read' | 'inferred' | 'missing';
export type Field<T> = { value: T | undefined; state: FieldState };
export type OwnGuess = {
  name: string;
  region: Field<Region>;
  moveWith: Field<MoveWith>;
  kind: Field<Own['kind']>;
  load: Field<Own['load']>;
  equipment: Field<Own['equipment']>;
  unilateral: Field<boolean>;
  /** The muscles it is counted for, main first; none until the region is known. */
  muscles: string[];
};

function missing<T>(): Field<T> {
  return { value: undefined, state: 'missing' };
}

function known<T>(value: T | undefined): Field<T> {
  return value === undefined ? { value, state: 'missing' } : { value, state: 'inferred' };
}

/** The guess with its two answers as given (each keeps its state) and everything else worked out from them. */
export function withAnswers(name: string, region: Field<Region>, moveWith: Field<MoveWith>): OwnGuess {
  const worked = workedOut({ name, region: region.value ?? null, moveWith: moveWith.value ?? null });
  function derived<T>(value: T | undefined): Field<T> {
    return worked === null ? missing() : known(value);
  }
  return {
    name,
    region,
    moveWith,
    kind: derived(worked?.body.kind),
    load: derived(worked?.body.load),
    equipment: derived(worked?.body.equipment),
    unilateral: derived(worked?.body.unilateral),
    muscles: worked?.muscles ?? [],
  };
}

export function guessOwnMove(read: string): OwnGuess {
  const name = [...read.trim()].slice(0, workoutParams.ownMoveNameMaxChars).join('');
  return withAnswers(name, known(regionOf(name)), known(moveWithOf(name)));
}
