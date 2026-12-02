/** What came after a call, in words (K-1452, ADR-251): both ends or nothing, never a verdict. */
import { t, tp } from '@/copy';
import { outcomeLine } from '@/progress/outcome';
import { formatWeight } from '@/units/units';

const settled = { until: '2026-11-30', days: 14, settled: true };

test('settled: weight, steps and what the next call read of training, after its days', () => {
  const line = outcomeLine({ ...settled, weightFromKg: 84.1, weightToKg: 83.5, stepsBefore: 6200, stepsAfter: 8100, training: 'IMPROVING' }, 'METRIC');
  const parts = [
    t('progress.calls.outcome.weight', { from: formatWeight(84.1, 'METRIC'), to: formatWeight(83.5, 'METRIC') }),
    t('progress.calls.outcome.steps', { from: '6,200', to: '8,100' }),
    t('progress.calls.outcome.training.IMPROVING'),
  ].join(' · ');
  expect(line).toBe(t('progress.calls.outcome.line', { lead: tp('progress.calls.outcome.after', 14), parts }));
});

test('the latest call under a week in: too early, nothing else', () => {
  expect(outcomeLine({ until: '2026-12-03', days: 3, settled: false, weightFromKg: 84, weightToKg: 83.9 }, 'METRIC')).toBe(
    tp('progress.calls.outcome.early', 3),
  );
});

test('the latest call past a week runs "so far"; nothing on both ends says so', () => {
  expect(outcomeLine({ until: '2026-12-03', days: 9, settled: false }, 'METRIC')).toBe(
    t('progress.calls.outcome.nothing', { lead: tp('progress.calls.outcome.soFar', 9) }),
  );
});

test('pounds for an imperial account; no outcome (a locked call, an older server) is no line', () => {
  expect(outcomeLine({ ...settled, weightFromKg: 84.1, weightToKg: 83.5 }, 'IMPERIAL')).toContain(formatWeight(83.5, 'IMPERIAL'));
  expect(outcomeLine(undefined, 'METRIC')).toBeNull();
});

test('the words judge nothing (U2, U7)', () => {
  const words = ['IMPROVING', 'STABLE', 'DECLINING'].map((read) => t(`progress.calls.outcome.training.${read}`)).join(' ');
  expect(words).not.toMatch(/work|fail|good|bad|wrong/i);
});
