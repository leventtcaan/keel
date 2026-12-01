/**
 * The cardio's time from Apple Health (K-1443, ADR-245): the cardio workout that overlaps the app's clock most is offered, its whole
 * minutes and its kind; none, or the same minutes, is nothing to offer.
 */
import { healthSuggestion, healthWindow } from '@/train/cardioFromHealth';
import { healthParams } from '@/health/params';

const START = Date.parse('2026-12-02T18:00:00Z');
const at = (minutes: number) => new Date(START + minutes * 60_000);

test('the workout overlapping most, its minutes and kind (13 cycling is BIKE)', () => {
  const workouts = [
    { start: at(-1), end: at(32), activityType: 13 },
    { start: at(25), end: at(28), activityType: 52 },
  ];
  expect(healthSuggestion(workouts, START, START + 30 * 60_000, 30)).toEqual({ minutes: 33, kind: 'BIKE' });
});

test('a type with no kind of its own is OTHER; walking is WALK', () => {
  expect(healthSuggestion([{ start: at(0), end: at(20), activityType: 37 }], START, START + 25 * 60_000, 25)?.kind).toBe('OTHER');
  expect(healthSuggestion([{ start: at(0), end: at(20), activityType: 52 }], START, START + 25 * 60_000, 25)?.kind).toBe('WALK');
});

test('none overlapping (before the margin, or after now), or the same minutes as the clock: nothing', () => {
  const margin = healthParams.workoutMarginMinutes;
  expect(healthSuggestion([{ start: at(-margin - 30), end: at(-margin - 1), activityType: 13 }], START, START + 20 * 60_000, 20)).toBeNull();
  expect(healthSuggestion([{ start: at(0), end: at(20), activityType: 13 }], START, START + 20 * 60_000, 20)).toBeNull();
  expect(healthSuggestion([], START, START + 20 * 60_000, 20)).toBeNull();
});

test('the window starts the margin before Start and ends now', () => {
  const { from, to } = healthWindow(START, START + 1000);
  expect(START - from.getTime()).toBe(healthParams.workoutMarginMinutes * 60_000);
  expect(to.getTime()).toBe(START + 1000);
});
