/**
 * The cardio's time from Apple Health (K-1443, ADR-245): the cardio workout that overlaps the app's clock most is offered, Health's own
 * length (pauses left out) and its kind; none, or the same minutes, is nothing to offer.
 */
import { healthSuggestion, healthWindow } from '@/train/cardioFromHealth';
import { healthParams } from '@/health/params';

const START = Date.parse('2026-12-02T18:00:00Z');
const at = (minutes: number) => new Date(START + minutes * 60_000);
const workout = (from: number, to: number, activityType: number, minutes = to - from) => ({ start: at(from), end: at(to), activityType, seconds: minutes * 60 });

test('the workout overlapping most, its Health length and kind (13 cycling is BIKE)', () => {
  const workouts = [workout(-1, 32, 13), workout(25, 28, 52)];
  expect(healthSuggestion(workouts, START, START + 30 * 60_000, 30)).toEqual({ minutes: 33, kind: 'BIKE' });
});

test("Health's own length counts, not its end less its start: a pause on the watch is left out (Codex review)", () => {
  expect(healthSuggestion([workout(0, 35, 13, 25)], START, START + 35 * 60_000, 35)).toEqual({ minutes: 25, kind: 'BIKE' });
});

test('a type with no kind of its own is OTHER; walking is WALK', () => {
  expect(healthSuggestion([workout(0, 20, 37)], START, START + 25 * 60_000, 25)?.kind).toBe('OTHER');
  expect(healthSuggestion([workout(0, 20, 52)], START, START + 25 * 60_000, 25)?.kind).toBe('WALK');
});

test('one that ended before Start is not this cardio, even inside the search margin (Codex review)', () => {
  expect(healthSuggestion([workout(-4, -1, 52)], START, START + 20 * 60_000, 20)).toBeNull();
});

test('none at all, or the same minutes as the clock: nothing', () => {
  expect(healthSuggestion([workout(0, 20, 13)], START, START + 20 * 60_000, 20)).toBeNull();
  expect(healthSuggestion([], START, START + 20 * 60_000, 20)).toBeNull();
});

test('the search starts the margin before Start and ends at Done', () => {
  const { from, to } = healthWindow(START, START + 1000);
  expect(START - from.getTime()).toBe(healthParams.workoutMarginMinutes * 60_000);
  expect(to.getTime()).toBe(START + 1000);
});
