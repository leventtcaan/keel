/**
 * On which sets the workout asks how many more reps were possible (K-1585; the server's reading of it, K-1584): the last two sets of a
 * compound move, never an isolation move, and every set of a move whose weight is not found yet. Two fewer questions a move, and the
 * strength trend still sees a real drop (LastSetRirTests).
 */
import { asksRepsLeft } from '@/train/repsLeftAsk';

const asked = (sets: number, about: Partial<Parameters<typeof asksRepsLeft>[0]> = {}) =>
  Array.from({ length: sets }, (_, set) => asksRepsLeft({ kind: 'COMPOUND', set, sets, weightUnknown: false, ...about }));

test('a compound move: its last two sets', () => {
  expect(asked(4)).toEqual([false, false, true, true]);
  expect(asked(3)).toEqual([false, true, true]);
});

test('one or two sets are all of them the last two', () => {
  expect(asked(2)).toEqual([true, true]);
  expect(asked(1)).toEqual([true]);
});

test('an isolation move: never', () => {
  expect(asked(3, { kind: 'ISOLATION' })).toEqual([false, false, false]);
});

test('a weight not found yet: every set, isolation too, or no heavier weight could be offered', () => {
  expect(asked(3, { weightUnknown: true })).toEqual([true, true, true]);
  expect(asked(3, { weightUnknown: true, kind: 'ISOLATION' })).toEqual([true, true, true]);
});

test('a move of no known kind is asked as a compound one: an answer too many is skipped, one too few is lost', () => {
  expect(asked(3, { kind: undefined })).toEqual([false, true, true]);
});
