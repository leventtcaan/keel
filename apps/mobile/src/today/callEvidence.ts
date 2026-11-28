/**
 * The one line under a call that changes nothing (K-1278, ADR-098 #5): what the call read, in the server's numbers — the sessions done
 * of the planned, the days weighed, and the pace of the weight (`Decision.evidence`). The server says the numbers, the app the words
 * (U1); a call the server kept no numbers for has no line (U3), and a pace a reason already says is not said twice.
 */
import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import type { UnitSystem } from '@/units/units';

import { pace } from './callReasons';

type Decision = components['schemas']['Decision'];

export function callEvidence(decision: Decision, units: UnitSystem): string | null {
  const evidence = decision.evidence;
  // Only a call that changes nothing: one that moves a target says what changes (the change rows stand where this line would).
  if (decision.action.type !== 'CONTINUE' || decision.changes.length > 0 || evidence === undefined) return null;
  const sessions = tp('callScreen.evidence.sessions', evidence.sessionsPlanned, { done: evidence.sessionsDone, planned: evidence.sessionsPlanned });
  const weighIns = tp('callScreen.evidence.weighIns', evidence.weighIns);
  const said = decision.reasons.some((reason) => reason.facts?.kgPerWeek !== undefined);
  if (evidence.kgPerWeek === undefined || said) return t('callScreen.evidence.lineCounts', { sessions, weighIns });
  return t('callScreen.evidence.line', { sessions, weighIns, pace: t('callScreen.evidence.pace', { kgPerWeek: pace(evidence.kgPerWeek, units) }) });
}
