/**
 * A move the catalog does not have becomes the user's own from its name (K-1283, ADR-099 Ek 2 #4; K-1383, ADR-180 #4): the two
 * plain questions (where it is felt, what is moved) answered from the name's words when they say it, marked inferred; a
 * question no word answers is missing (one tap for the user), never guessed. With both, the rest is worked out.
 */
import { guessOwnMove } from '@/import/ownMoveGuess';

const values = (name: string) => {
  const guess = guessOwnMove(name);
  return {
    region: guess.region.value,
    moveWith: guess.moveWith.value,
    kind: guess.kind.value,
    load: guess.load.value,
    equipment: guess.equipment.value,
    unilateral: guess.unilateral.value,
  };
};

test.each([
  ['Cable Curl', { region: 'biceps', moveWith: 'machine', kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'CABLE', unilateral: false }],
  ['Smith Machine Low Incline Press', { region: 'chest', moveWith: 'machine', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'MACHINE', unilateral: false }],
  ['Plate Loaded Wide Grip Row', { region: 'back', moveWith: 'machine', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'PLATE_LOADED', unilateral: false }],
  ['One Arm Dumbbell Row', { region: 'back', moveWith: 'free', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'DUMBBELL', unilateral: true }],
  ['Weighted Dips', { region: 'triceps', moveWith: 'body', kind: 'COMPOUND', load: 'BODYWEIGHT_PLUS_EXTERNAL', equipment: 'BODYWEIGHT', unilateral: false }],
  ['Landmine Twist', { region: 'core', moveWith: 'free', kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false }],
])('%s: both questions answered by its name, nothing asked', (name, expected) => {
  expect(values(name)).toEqual(expected);
});

test('a name that says where but not what with: that one is asked; nothing technical is', () => {
  const guess = guessOwnMove('Bulgarian Split Squat');
  expect(guess.region).toEqual({ value: 'quads', state: 'inferred' });
  expect(guess.moveWith).toEqual({ value: undefined, state: 'missing' });
  expect(guess.kind.state).toBe('missing');
  expect(guess.muscles).toEqual([]);
});

test('a name that says neither: both asked, the name as read', () => {
  const guess = guessOwnMove('Zercher Carry');
  expect(guess.name).toBe('Zercher Carry');
  expect(guess.region).toEqual({ value: undefined, state: 'missing' });
  expect(guess.moveWith).toEqual({ value: undefined, state: 'missing' });
});

test('with both, the muscles it is counted for come with it', () => {
  expect(guessOwnMove('Landmine Twist').muscles).toEqual(['abs', 'obliques']);
});

test('a name longer than an own move takes is cut, whole characters', () => {
  expect([...guessOwnMove('x'.repeat(80)).name]).toHaveLength(60);
});
