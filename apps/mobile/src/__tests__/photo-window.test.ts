/**
 * PhotoWindowTests (K-614, ADR-220, H1 §2.5): the starting photo is offered from the first day; after it, a photo every
 * `weeks` weeks — a window, not a fixed day. It opens that many weeks after the last photo and stays open until the next
 * one: no "missed", no "late" (U7). The gap is the person's choice among the source's band (2-4 weeks), 4 unless chosen.
 */
import { onboardingParams } from '@/onboarding/params';
import { photoParams } from '@/photos/params';
import { photoOpensOn, photoWeeksOf, photoWindow } from '@/photos/window';

const TODAY = '2026-10-07';

test('the default gap is photo_interval_weeks, inside the choices the source allows (H1 2.5: 2 to 4 weeks, never weekly)', () => {
  expect(onboardingParams.photoIntervalWeeks).toBe(4);
  expect(photoParams.intervalChoices).toEqual([2, 3, 4]);
  expect(photoParams.intervalChoices).toContain(onboardingParams.photoIntervalWeeks);
});

describe('the gap kept on the phone', () => {
  test.each([2, 3, 4])('%i weeks is kept', (weeks) => {
    expect(photoWeeksOf(weeks)).toBe(weeks);
  });

  test.each([null, undefined, 1, 5, 8, 0, Number.NaN])('%p is not a choice: the default', (kept) => {
    expect(photoWeeksOf(kept)).toBe(onboardingParams.photoIntervalWeeks);
  });
});

describe('before the first photo (ADR-220 #1)', () => {
  test('the starting photo is offered at once, whatever the gap', () => {
    for (const weeks of [2, 3, 4]) expect(photoWindow(null, TODAY, weeks)).toEqual({ kind: 'start' });
  });
});

describe('after a photo', () => {
  test('the window opens four weeks after it', () => {
    expect(photoWindow('2026-09-10', TODAY, 4)).toEqual({ kind: 'next', opensOn: '2026-10-08' });
  });

  test('a gap of two or three weeks opens it that much sooner', () => {
    expect(photoWindow('2026-09-30', TODAY, 2)).toEqual({ kind: 'next', opensOn: '2026-10-14' });
    expect(photoWindow('2026-09-16', TODAY, 3)).toEqual({ kind: 'open', since: TODAY });
  });

  test('on the day it opens it is open', () => {
    expect(photoWindow('2026-09-09', TODAY, 4)).toEqual({ kind: 'open', since: TODAY });
  });

  test('it stays open, however long, from the day it opened', () => {
    expect(photoWindow('2026-06-01', TODAY, 4)).toEqual({ kind: 'open', since: '2026-06-29' });
  });

  test('the day it opens is the same weekday, the gap later, across a month and a year end', () => {
    expect(photoOpensOn('2026-11-30', 4)).toBe('2026-12-28');
    expect(photoOpensOn('2026-12-20', 2)).toBe('2027-01-03');
  });
});
