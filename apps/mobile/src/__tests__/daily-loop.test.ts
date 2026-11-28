/**
 * The daily loop (K-1278, ADR-098 #5): the weigh-in counter every week, and the numbers a call that changes nothing read.
 * The server's count and the server's numbers (U1); no red, no streak, no blame (U7); no number made up when the server gave none (U3).
 */
import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import { callEvidence } from '@/today/callEvidence';
import { counterOf } from '@/today/weighInWeek';
import type { Loaded, TodayData } from '@/today/today';
import { addDays, heroOf } from '@/today/week';

type Schemas = components['schemas'];

const ready = <T>(value: T): Loaded<T> => ({ state: 'ready', value });
const none = { state: 'none' } as const;

const BLOCK: Schemas['WeighInWeek'] = { from: '2026-12-22', to: '2026-12-28', weighedDays: ['2026-12-22', '2026-12-24'], needed: 4 };
const CONSISTENCY: Schemas['Consistency'] = {
  weekOf: '2026-12-21',
  training: { planned: 3, done: 2 },
  protein: { planned: 4, done: 3 },
  steps: { planned: 5, done: 5 },
  weighIns: { planned: 4, done: 2 },
  planned: 16,
  done: 12,
  record: { onTrackWeeks: 11, countedWeeks: 12, currentRun: 4, forgivenWeeks: 1 },
  weeks: [],
};
const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-21',
  action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
  reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' } }],
  confidence: 'HIGH',
  nextReview: '2027-01-04',
  nextCallOn: '2026-12-28',
  copyKey: 'decision.continue.toward_goal',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});
const data = (extra: Partial<TodayData> = {}): TodayData => ({
  consistency: ready(CONSISTENCY),
  decision: ready(decision()),
  program: none,
  weighIns: ready([]),
  targets: none,
  budget: none,
  checkIn: none,
  state: none,
  prompts: none,
  firstWeeks: none,
  ...extra,
});

describe('the weigh-in counter, every week', () => {
  test("a call that has read the scale still has the counter: the block comes from the consistency, which the server answers every week", () => {
    const hero = heroOf(data({ consistency: ready({ ...CONSISTENCY, weighInWeek: BLOCK }) }));
    expect(hero).toMatchObject({ kind: 'call', weighInWeek: BLOCK });
  });

  test('the first weeks keep theirs: the block from the first weeks when the consistency has none yet', () => {
    const firstWeeks = ready({ week: 2, risk: [], readsRisk: false, training: true, firstCallOn: '2026-12-28', weighInWeek: BLOCK });
    expect(heroOf(data({ decision: none, consistency: none, firstWeeks }))).toMatchObject({ kind: 'firstWeek', weighInWeek: BLOCK });
  });

  test('no block from the server, no counter: none is worked out here (U1)', () => {
    expect(heroOf(data())).not.toHaveProperty('weighInWeek');
  });

  test('it never resets mid-week: the same weigh-ins give the same count on every day of the block, and a new weigh-in only adds', () => {
    const days = Array.from({ length: 9 }, (_, i) => addDays('2026-12-21', i));
    const counts = days.map((today) => counterOf(BLOCK, today).count);
    expect(new Set(counts)).toEqual(new Set([2]));
    const more = { ...BLOCK, weighedDays: [...BLOCK.weighedDays, '2026-12-25'] };
    expect(days.map((today) => counterOf(more, today).count)).toEqual(days.map(() => 3));
  });

  test("a week with no weigh-in at all still says what is needed, not what was missed: no blame, no streak, no make-up (U7)", () => {
    const empty = { ...BLOCK, weighedDays: [] };
    const words: string[] = [];
    for (const today of ['2026-12-22', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']) {
      const note = counterOf(empty, today).note;
      words.push(t(note.key, note.vars));
    }
    words.push(t('thisWeek.counter.title'), t('thisWeek.counter.label', { count: 0, needed: 4 }), t('thisWeek.counter.short', { day: 'Monday', date: 'Wed, Dec 30' }));
    for (const line of words) expect(line).not.toMatch(/missed|failed|behind schedule|late|streak|lost|catch up|make up|red\b|only \d/i);
  });
});

describe("the numbers a call that changes nothing read", () => {
  const evidence = (extra: Partial<Schemas['DecisionEvidence']> = {}): Schemas['DecisionEvidence'] => ({ sessionsDone: 8, sessionsPlanned: 8, weighIns: 9, ...extra });

  test('sessions, weigh-ins, and the pace, exactly as the server said them', () => {
    const line = callEvidence(decision({ evidence: evidence({ kgPerWeek: -0.3, weeks: 3 }) }), 'METRIC');
    expect(line).toBe(t('callScreen.evidence.line', { sessions: tp('callScreen.evidence.sessions', 8, { done: 8, planned: 8 }), weighIns: tp('callScreen.evidence.weighIns', 9), pace: t('callScreen.evidence.pace', { kgPerWeek: '-0.3 kg' }) }));
    expect(line).toContain('8/8');
    expect(line).toContain('9');
    expect(line).toContain('0.3');
  });

  test("a pound screen says pounds once, never a kilogram (ADR-029)", () => {
    const line = callEvidence(decision({ evidence: evidence({ kgPerWeek: -0.5, weeks: 3 }) }), 'IMPERIAL');
    expect(line).not.toMatch(/\bkg\b/);
    expect(line).toMatch(/lb/);
  });

  test('without a pace from the server the line says the two counts and no third thing', () => {
    const line = callEvidence(decision({ evidence: evidence() }), 'METRIC');
    expect(line).toBe(t('callScreen.evidence.lineCounts', { sessions: tp('callScreen.evidence.sessions', 8, { done: 8, planned: 8 }), weighIns: tp('callScreen.evidence.weighIns', 9) }));
  });

  test("a reason that already says the pace keeps the line from saying it twice", () => {
    const withPace = decision({ evidence: evidence({ kgPerWeek: -0.3, weeks: 3 }), reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' }, facts: { kgPerWeek: -0.3, weeks: 3 } }] });
    expect(callEvidence(withPace, 'METRIC')).not.toContain('0.3');
  });

  test('one session and one weigh-in are said in the singular', () => {
    const line = callEvidence(decision({ evidence: evidence({ sessionsDone: 1, sessionsPlanned: 1, weighIns: 1 }) }), 'METRIC');
    expect(line).toMatch(/1\/1 session\b/);
    expect(line).toMatch(/1 weigh-in\b/);
  });

  test('a call kept before the numbers has no line: none is made up (U3)', () => {
    expect(callEvidence(decision(), 'METRIC')).toBeNull();
  });

  test('only a call that changes nothing has one: a call that changes the plan says its reasons and its changes instead', () => {
    expect(callEvidence(decision({ action: { type: 'ADJUST_CALORIES' } as Schemas['Decision']['action'], evidence: evidence() }), 'METRIC')).toBeNull();
    expect(callEvidence(decision({ action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'], evidence: evidence() }), 'METRIC')).toBeNull();
    expect(callEvidence(decision({ evidence: evidence() }), 'METRIC')).not.toBeNull();
    // A continue that still moves a target (the steps) says that change, not this line.
    const steps: Schemas['DecisionChange'] = { what: 'STEPS', before: { stepsPerDay: 6000 }, after: { stepsPerDay: 7000 } };
    expect(callEvidence(decision({ evidence: evidence(), changes: [steps] }), 'METRIC')).toBeNull();
  });
});
