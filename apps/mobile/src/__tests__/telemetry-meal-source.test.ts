/**
 * MEAL_LOGGED's source (ADR-230 #3): a recipe, the person's own food and a favourite are told apart from the way the meal was
 * reached; only item ids are read.
 */
import { mealSource } from '@/telemetry/mealSource';

const none = { own: () => false, favorites: new Set<string>() };

test('a recipe in the meal counts as RECIPE whatever else is in it', () => {
  expect(mealSource(['food-1', 'recipe:abc'], 'SEARCH', { own: () => true, favorites: new Set(['food-1']) })).toBe('RECIPE');
});

test("the person's own food counts as OWN_FOOD, before a favourite", () => {
  expect(mealSource(['food-1', 'mine'], 'SEARCH', { own: (id) => id === 'mine', favorites: new Set(['food-1']) })).toBe('OWN_FOOD');
});

test('a favourite counts as FAVORITE', () => {
  expect(mealSource(['food-1'], 'RECENT', { own: () => false, favorites: new Set(['food-1']) })).toBe('FAVORITE');
});

test('otherwise the way it was reached', () => {
  expect(mealSource(['food-1'], 'PHOTO', none)).toBe('PHOTO');
  expect(mealSource([], 'OTHER', none)).toBe('OTHER');
});
