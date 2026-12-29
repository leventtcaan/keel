/**
 * Which parts of Progress are open (K-979, ADR-078 #1-#3, Ek 1, Ek 2). Every condition is a field
 * the server sent: the first call (Consistency answers), the first workout (a lift), the trend (trendReady). Nothing is
 * counted on the phone.
 */
import type { ProgressRead } from '@/progress/read';
import { callsOf, phaseOf, weighInDots, weightOf } from '@/progress/sections';
import type { Loaded } from '@/today/today';

import { consistency, decision, decisionPage, summary, trendPoints, training } from './support/progressFixtures';

const none = { state: 'none' } as const;
const consent = { state: 'consent' } as const;
const failed = { state: 'failed', problem: 'NoConnection' } as const;
const ready = <T>(value: T): Loaded<T> => ({ state: 'ready', value });

const CONSISTENCY = consistency;
const TRAINING = training;

/** The first day: nothing sent yet, 3 weigh-ins. */
const FIRST_DAY: ProgressRead = {
  training: ready(TRAINING(0, 0)),
  consistency: none,
  summary: ready(summary(3)),
  calls: none,
  trend: null,
  moves: new Map(),
};
const WEEK_12: ProgressRead = {
  ...FIRST_DAY,
  training: ready(TRAINING(4, 5)),
  consistency: ready(CONSISTENCY({ weightChange: { kg: -3.8, direction: 'DOWN', since: '2026-07-20' } })),
  summary: ready(summary(80, true)),
  trend: ready(trendPoints([84, 83.5, 83])),
};
const with_ = (read: ProgressRead, over: Partial<ProgressRead>): ProgressRead => ({ ...read, ...over });

describe('the phase', () => {
  test('no first call yet (the consistency has none): the first days', () => {
    expect(phaseOf(FIRST_DAY)).toBe('first');
  });

  test('the first call made (the consistency answers): running', () => {
    expect(phaseOf(WEEK_12)).toBe('running');
  });

  test('without the health data consent the calls are not there to read: locked', () => {
    expect(phaseOf(with_(FIRST_DAY, { consistency: consent }))).toBe('locked');
  });

  test('the consistency not read: unknown, never taken for a first day', () => {
    expect(phaseOf(with_(WEEK_12, { consistency: failed }))).toBe('unknown');
  });
});

describe('the weigh-ins toward the trend', () => {
  test('3 of 7 so far', () => {
    expect(weighInDots(FIRST_DAY)).toEqual({ count: 3, min: 7 });
  });

  test('never more dots than the trend needs', () => {
    const nine = ready(summary(9));
    expect(weighInDots(with_(FIRST_DAY, { summary: nine }))).toEqual({ count: 7, min: 7 });
  });

  test('the trend ready: no dots (the trend takes the place)', () => {
    expect(weighInDots(WEEK_12)).toBeNull();
  });

  test('no consent or not read: no card', () => {
    expect(weighInDots(with_(FIRST_DAY, { summary: consent }))).toBeNull();
    expect(weighInDots(with_(FIRST_DAY, { summary: failed }))).toBeNull();
  });
});

describe('the weight part', () => {
  test('before the trend is ready: the weigh-ins so far', () => {
    expect(weightOf(FIRST_DAY)).toEqual({ kind: 'dots', count: 3, min: 7, note: 'after' });
  });

  test('ready, with the days the server has in the window: the chart from those points', () => {
    expect(weightOf(WEEK_12)).toEqual({ kind: 'chart', points: trendPoints([84, 83.5, 83]) });
  });

  test('ready and read, but no point in the window: the dots stay, saying the average needs a new weigh-in', () => {
    expect(weightOf(with_(WEEK_12, { trend: ready([]) }))).toEqual({ kind: 'dots', count: 7, min: 7, note: 'stale' });
  });

  test('the trend not read (failed, no consent, not found, not asked): the dots stay and say nothing of the user (U7, no blame)', () => {
    for (const trend of [failed, consent, none, null]) {
      expect(weightOf(with_(WEEK_12, { trend }))).toEqual({ kind: 'dots', count: 7, min: 7, note: null });
    }
  });

  test('no consent, or the summary not read: no weight part', () => {
    expect(weightOf(with_(FIRST_DAY, { summary: consent }))).toBeNull();
    expect(weightOf(with_(FIRST_DAY, { summary: failed }))).toBeNull();
  });
});

describe('the calls', () => {
  const page = decisionPage([decision('c2', '2026-10-12'), decision('c1', '2026-10-05', { application: { state: 'DECLINED' } })], 'cursor');

  test('the calls the server sent, newest first as sent', () => {
    expect(callsOf(with_(WEEK_12, { calls: ready(page) }))?.items.map((c) => c.id)).toEqual(['c2', 'c1']);
  });

  test('none, no consent, or not read: no card', () => {
    expect(callsOf(with_(WEEK_12, { calls: ready(decisionPage([])) }))).toBeNull();
    expect(callsOf(with_(WEEK_12, { calls: none }))).toBeNull();
    expect(callsOf(with_(WEEK_12, { calls: consent }))).toBeNull();
    expect(callsOf(with_(WEEK_12, { calls: failed }))).toBeNull();
  });
});
