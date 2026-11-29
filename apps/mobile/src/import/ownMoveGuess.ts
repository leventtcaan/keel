/**
 * A move the catalog does not have, made the user's own from its name as read (K-1283, ADR-099 Ek 2 #4): the engine's
 * four questions (one joint or several, what the load is, the equipment, one side at a time) answered from the name's words
 * (data/import/own-move-words.json). An answer a word gave is inferred, shown and changeable; a question no word answers is
 * missing, for the user to answer with one tap, never guessed (U3). One side at a time is no unless a word says so: most
 * moves are both sides, and the screen shows the answer.
 */
import type { components } from '@/api/schema';
import { workoutParams } from '@/train/params';

import words from '../../../../data/import/own-move-words.json';
import { foldText } from './match';

type Own = components['schemas']['NewCustomExercise'];
export type FieldState = 'read' | 'inferred' | 'missing';
export type Field<T> = { value: T | undefined; state: FieldState };
export type OwnGuess = { name: string; kind: Field<Own['kind']>; load: Field<Own['load']>; equipment: Field<Own['equipment']>; unilateral: Field<boolean> };

function known<T>(value: T | undefined): Field<T> {
  return value === undefined ? { value, state: 'missing' } : { value, state: 'inferred' };
}
/** Whether the folded name has the phrase as whole words. */
const says = (name: string, phrases: string[]) => phrases.some((phrase) => ` ${name} `.includes(` ${foldText(phrase)} `));

export function guessOwnMove(read: string): OwnGuess {
  const name = [...read.trim()].slice(0, workoutParams.ownMoveNameMaxChars).join('');
  const folded = foldText(name).replace(/[^\p{L}\p{N}-]+/gu, ' ').trim();
  const equipment = (words.equipment as [Own['equipment'], string[]][]).find(([, phrases]) => says(folded, phrases))?.[0];
  const isolation = says(folded, words.isolation);
  const compound = says(folded, words.compound);
  // Both or neither said: the user answers.
  const kind: Own['kind'] | undefined = isolation === compound ? undefined : isolation ? 'ISOLATION' : 'COMPOUND';
  let load: Own['load'] | undefined;
  if (equipment === 'BODYWEIGHT') load = says(folded, words.weighted) ? 'BODYWEIGHT_PLUS_EXTERNAL' : 'BODYWEIGHT';
  else if (equipment !== undefined) load = 'EXTERNAL';
  return { name, kind: known(kind), load: known(load), equipment: known(equipment), unilateral: { value: says(folded, words.unilateral), state: 'inferred' } };
}
