/**
 * What came after a call, in words (K-1452, ADR-251): the server's CallOutcome, each measure with both its ends. Measured, never judged
 * (U2): no "worked", no green or red, nothing said of a measure the server did not give (U7: a call not used is not blamed either).
 */
import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import { formatNumber } from '@/copy/format';
import { progressParams } from '@/progress/params';
import { formatWeight, type UnitSystem } from '@/units/units';

type Outcome = components['schemas']['CallOutcome'];


/** The one line under a call in the ledger; null when the call has none (a locked call, an old server). */
export function outcomeLine(outcome: Outcome | undefined, units: UnitSystem): string | null {
  if (outcome === undefined) return null;
  // Under ledger_too_early_days since the call and still running: too early to say anything of it.
  if (!outcome.settled && outcome.days < progressParams.ledgerTooEarlyDays) return tp('progress.calls.outcome.early', outcome.days);
  const parts: string[] = [];
  if (outcome.weightFromKg !== undefined && outcome.weightToKg !== undefined) {
    parts.push(t('progress.calls.outcome.weight', { from: formatWeight(outcome.weightFromKg, units), to: formatWeight(outcome.weightToKg, units) }));
  }
  if (outcome.stepsBefore !== undefined && outcome.stepsAfter !== undefined) {
    parts.push(t('progress.calls.outcome.steps', { from: formatNumber(outcome.stepsBefore), to: formatNumber(outcome.stepsAfter) }));
  }
  if (outcome.training !== undefined) parts.push(t(`progress.calls.outcome.training.${outcome.training}`));
  const lead = tp(outcome.settled ? 'progress.calls.outcome.after' : 'progress.calls.outcome.soFar', outcome.days);
  return parts.length === 0 ? t('progress.calls.outcome.nothing', { lead }) : t('progress.calls.outcome.line', { lead, parts: parts.join(' · ') });
}
