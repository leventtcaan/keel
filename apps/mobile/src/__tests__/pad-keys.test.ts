/** What a key of the workout's own number pad does to the text in the box (K-1585). */
import { pressKey } from '@/train/padKeys';

const typed = (keys: string[], from = '', { fresh = true, decimals = 2 } = {}) =>
  keys.reduce((at, key) => ({ text: pressKey(at.text, key, { fresh: at.fresh, decimals }), fresh: false }), { text: from, fresh }).text;

test('the first key takes the place of the number that was there', () => {
  expect(typed(['8'], '62.5')).toBe('8');
  expect(typed(['8', '0'], '62.5')).toBe('80');
});

test('the decimal mark: one of it, and a zero before it when it comes first', () => {
  expect(typed(['6', '2', '.', '5'])).toBe('62.5');
  expect(typed(['.', '5'])).toBe('0.5');
  expect(typed(['1', '.', '.', '5'])).toBe('1.5');
  expect(typed(['6', '2', ',', '5'])).toBe('62,5');
});

test('no mark where the number is whole (reps), and no more decimals than the load keeps', () => {
  expect(typed(['1', '.', '2'], '', { decimals: 0 })).toBe('12');
  expect(typed(['1', '.', '2', '5', '7'])).toBe('1.25');
});

test('delete takes the last key back; on a number just opened it clears the box', () => {
  expect(typed(['8', '0', 'delete'])).toBe('8');
  expect(typed(['delete'], '62.5')).toBe('');
  expect(typed(['delete'], '')).toBe('');
});

test('no leading zero stays before a digit, and no more digits than a load or a set can have', () => {
  expect(typed(['0', '8'])).toBe('8');
  expect(typed(['1', '2', '3', '4', '5', '6'])).toBe('1234');
});
