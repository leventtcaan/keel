/**
 * A move the catalog does not have, made the user's own with at most two questions in plain words (K-1382, ADR-180 #4):
 * "Where do you feel it?" (a region: the muscles it is counted for) and "What do you move?" (a machine or cable, free
 * weights, your body). Everything else is worked out and shown, changeable: one joint or several from the name's words, else
 * the region's usual kind; the exact equipment from the name (a cable, a barbell) inside the answer; one side at a time from
 * the name. A question whose answer the name already gives starts answered (still changeable). U1 holds: these describe the
 * move, they decide nothing; the engine's rules read them as they read a catalog move's.
 */
import type { components } from '@/api/schema';
import { foldText } from '@/import/match';

import words from '../../../../data/import/own-move-words.json';
import { workoutParams as P } from './params';

type Schemas = components['schemas'];
type Equipment = Schemas['Equipment'];
export type Region = string;
export type MoveWith = 'machine' | 'free' | 'body';

/** The chips of "Where do you feel it?", in order (data/parameters/workout.json own_move_regions). */
export const regionsOf = (): Region[] => Object.keys(P.ownMoveRegions);
export const MOVE_WITH: readonly MoveWith[] = ['machine', 'free', 'body'];

const folded = (name: string) => ` ${foldText(name).replace(/[^\p{L}\p{N}-]+/gu, ' ').trim()} `;
const says = (name: string, phrases: string[]) => phrases.some((phrase) => folded(name).includes(` ${foldText(phrase)} `));
const equipmentWord = (name: string): Equipment | undefined =>
  (words.equipment as [Equipment, string[]][]).find(([, phrases]) => says(name, phrases))?.[0];

/** The region the name's words say, the first of own-move-words.json's order; none when no word says one. */
export function regionOf(name: string): Region | undefined {
  return (words.regions as [Region, string[]][]).find(([region, phrases]) => region in P.ownMoveRegions && says(name, phrases))?.[0];
}

/** What is moved, from the name's equipment word; none when no word says. */
export function moveWithOf(name: string): MoveWith | undefined {
  const equipment = equipmentWord(name);
  if (equipment === undefined) return undefined;
  return equipment === 'BODYWEIGHT' ? 'body' : equipment === 'DUMBBELL' || equipment === 'BARBELL' ? 'free' : 'machine';
}

export type OwnAnswers = { name: string; region: Region | null; moveWith: MoveWith | null };
export type Worked = { body: Omit<Schemas['NewCustomExercise'], 'clientId'>; muscles: string[] };

/**
 * The move to make from the two answers; null while one is missing or the name is not one the server takes. The equipment
 * inside "machine or cable" is a cable or a plate-loaded machine when the name says so, else a machine; inside "free
 * weights" a barbell when the name says so, else a dumbbell. Your body: bodyweight with a load that may be added (a plate,
 * a vest), so an empty load is the body alone.
 */
export function workedOut({ name: typed, region, moveWith }: OwnAnswers): Worked | null {
  const name = typed.trim();
  const length = [...name].length;
  if (length < 1 || length > P.ownMoveNameMaxChars || region === null || moveWith === null) return null;
  const { muscles, kind: usual } = P.ownMoveRegions[region];
  const isolation = says(name, words.isolation);
  const compound = says(name, words.compound);
  const kind = isolation !== compound ? (isolation ? 'ISOLATION' : 'COMPOUND') : usual;
  const word = equipmentWord(name);
  let equipment: Equipment;
  if (moveWith === 'body') equipment = 'BODYWEIGHT';
  else if (moveWith === 'free') equipment = word === 'BARBELL' ? 'BARBELL' : 'DUMBBELL';
  else equipment = word === 'CABLE' || word === 'PLATE_LOADED' ? word : 'MACHINE';
  const load = equipment === 'BODYWEIGHT' ? 'BODYWEIGHT_PLUS_EXTERNAL' : 'EXTERNAL';
  return { body: { name, kind, load, equipment, unilateral: says(name, words.unilateral), muscles: [...muscles] }, muscles: [...muscles] };
}

/** What a save of the user's own move came to (K-416): kept, kept on the phone to send later, or refused by the server. */
export type SaveOutcome = 'saved' | 'offline' | 'refused';
