/**
 * A move the catalog does not have becomes the user's own from its name (K-1283, ADR-099 Ek 2 #4): its equipment, one joint
 * or several, its load and whether it is one side at a time, each from words in data/import/own-move-words.json, marked
 * inferred; a field no word says is missing (one tap for the user), never guessed.
 */
import { guessOwnMove } from '@/import/ownMoveGuess';

const values = (name: string) => {
  const guess = guessOwnMove(name);
  return { kind: guess.kind.value, load: guess.load.value, equipment: guess.equipment.value, unilateral: guess.unilateral.value };
};

test.each([
  ['Cable Curl', { kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'CABLE', unilateral: false }],
  ['Smith Machine Low Incline Press', { kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'MACHINE', unilateral: false }],
  ['Plate Loaded Wide Grip Row', { kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'PLATE_LOADED', unilateral: false }],
  ['One Arm Dumbbell Row', { kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'DUMBBELL', unilateral: true }],
  ['Weighted Dips', { kind: 'COMPOUND', load: 'BODYWEIGHT_PLUS_EXTERNAL', equipment: 'BODYWEIGHT', unilateral: false }],
  ['Pull-up', { kind: 'COMPOUND', load: 'BODYWEIGHT', equipment: 'BODYWEIGHT', unilateral: false }],
  ['Bulgarian Split Squat', { kind: 'COMPOUND', load: undefined, equipment: undefined, unilateral: true }],
])('%s', (name, expected) => {
  expect(values(name)).toEqual(expected);
});

test('what a word said is inferred; what no word said is missing; the name is as read', () => {
  const guess = guessOwnMove('Zercher Carry');
  expect(guess).toEqual({
    name: 'Zercher Carry',
    kind: { value: undefined, state: 'missing' },
    load: { value: undefined, state: 'missing' },
    equipment: { value: undefined, state: 'missing' },
    unilateral: { value: false, state: 'inferred' },
  });
  expect(guessOwnMove('Cable Curl').equipment).toEqual({ value: 'CABLE', state: 'inferred' });
});

test('a name longer than an own move takes is cut, whole characters', () => {
  expect([...guessOwnMove('x'.repeat(80)).name]).toHaveLength(60);
});
