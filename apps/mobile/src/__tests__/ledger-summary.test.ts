/** The call ledger's front page (K-1512): counts of what the server sent, and the months the rows fall in. */
import type { components } from '@/api/schema';
import { groupByMonth, summarize } from '@/progress/ledgerSummary';

type Decision = components['schemas']['Decision'];
type CallView = components['schemas']['CallView'];

const call = (id: string, madeOn: string, state: Decision['application']['state'] = 'NOT_NEEDED', changes: Decision['changes'] = []): Decision => ({
  id,
  madeOn,
  action: { type: 'CONTINUE' },
  reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' } }],
  confidence: 'HIGH',
  nextReview: '2026-12-28',
  nextCallOn: '2026-12-21',
  copyKey: 'decision.continue.toward_goal',
  application: { state },
  declinable: false,
  changes,
});
const STEPS: Decision['changes'] = [{ what: 'STEPS', before: { stepsPerDay: 7000 }, after: { stepsPerDay: 10000 } }];
const LOCKED: CallView = { id: 'l', madeOn: '2026-12-21', weekOf: '2026-12-21', nextCallOn: '2026-12-28', locked: true };

test('counts the rows: all listed, the applied ones that moved a target, the ones kept off the plan', () => {
  const items: CallView[] = [
    call('a', '2026-12-09', 'APPLIED', STEPS),
    call('b', '2026-12-02', 'DECLINED', STEPS),
    call('c', '2026-11-25', 'NOT_NEEDED'),
    call('d', '2026-11-18', 'APPLIED'),
    LOCKED,
  ];
  expect(summarize(items, 'METRIC')).toEqual({ listed: 5, changed: 1, notApplied: 1 });
});

test('no calls: all zero', () => {
  expect(summarize([], 'METRIC')).toEqual({ listed: 0, changed: 0, notApplied: 0 });
});

test('months, in the order sent; a month holds its calls in that order', () => {
  const groups = groupByMonth([call('a', '2026-12-09'), call('b', '2026-12-02'), call('c', '2026-11-25')]);
  expect(groups.map((g) => [g.key, g.title, g.items.map((c) => c.id)])).toEqual([
    ['2026-12', 'December', ['a', 'b']],
    ['2026-11', 'November', ['c']],
  ]);
});

test('an earlier year says its year; the newest year does not', () => {
  const groups = groupByMonth([call('a', '2026-01-05'), call('b', '2025-12-29')]);
  expect(groups.map((g) => g.title)).toEqual(['January', 'December 2025']);
});

test('no calls: no months', () => {
  expect(groupByMonth([])).toEqual([]);
});
