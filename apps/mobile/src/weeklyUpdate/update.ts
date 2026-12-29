/**
 * What the weekly update says (K-1589, ADR-286), read from the engine's decision as the server sent it: which number leads, what
 * stands beside it, where the plan stands and what may be pressed. Nothing is decided or worked out here (U1).
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { Undone } from '@/saved/saved';
import type { ApiClient } from '@/api/client';
import { declineCall, variantOf } from '@/today/call';
import { type ChangeRow, changeRows } from '@/today/callChanges';
import type { UnitSystem } from '@/units/units';

type Decision = components['schemas']['Decision'];

/** The update's own rows, old to new, whatever became of it: one turned down still says what it was (U2). */
function ownRows(decision: Decision, units: UnitSystem): ChangeRow[] {
  const changes = decision.changes.map((change) => ({ ...change, inForce: undefined }));
  return changeRows({ ...decision, application: { state: 'APPLIED' }, changes }, units);
}

/** The number that leads (the calories when they move, else the first target that does) and the rest under it. */
export function numbersOf(decision: Decision, units: UnitSystem): { main: ChangeRow | null; also: ChangeRow[] } {
  const rows = ownRows(decision, units);
  const moves = rows.filter((row) => row.kind === 'change' || row.kind === 'new');
  const main = moves.find((row) => row.id === 'CALORIES') ?? moves[0] ?? null;
  return { main, also: rows.filter((row) => row !== main) };
}

/** The headline when no number leads: the plan stays, or the engine's own short line (a wait, advice). */
export function headlineOf(decision: Decision): string {
  return variantOf(decision) === 'hold' ? t('weeklyUpdate.keepPlan') : t(`${decision.copyKey}.title`);
}

/** Where the plan stands on this update; null for one that asks nothing of the plan. */
export function standingOf(decision: Decision, units: UnitSystem, readOnly: boolean): string | null {
  switch (decision.application.state) {
    case 'APPLIED':
      return t(readOnly ? 'weeklyUpdate.standing.used' : 'weeklyUpdate.standing.inPlan');
    case 'PENDING':
      return t('weeklyUpdate.standing.pending');
    case 'UNDONE':
      return t('weeklyUpdate.standing.undone');
    case 'DECLINED': {
      const main = numbersOf(decision, units).main;
      const inForce = changeRows(decision, units).find((row) => row.kind === 'inForce' && row.id === main?.id);
      return inForce === undefined ? t('weeklyUpdate.standing.kept') : t('weeklyUpdate.standing.keptAt', { value: inForce.to });
    }
    default:
      return null;
  }
}

/** What may be done with it: put it in the plan, or keep the plan as it was, only where the server allows it (U13). */
export function waysOf(decision: Decision): { use: boolean; keep: boolean } {
  const { state } = decision.application;
  return { use: state === 'PENDING' || state === 'DECLINED', keep: (state === 'APPLIED' || state === 'PENDING') && decision.declinable };
}

/**
 * The banner's Undo after "Use new plan": the current plan is kept again. Not the server's undo, which is for good: this way the
 * new plan can still be chosen until the next update.
 */
export async function keepAgain(api: ApiClient, id: string): Promise<Undone> {
  try {
    await declineCall(api, id);
    return { done: true, said: t('weeklyUpdate.standing.kept') };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { done: false, message: t(problemKey(name)), again: name !== 'DeclineRefused' };
  }
}

/** Why nothing changed, by the error's name: no connection, past changing (409), or our side. */
export function problemKey(name: string): string {
  if (name === 'NoConnection') return 'weeklyUpdate.problem.offline';
  return name === 'DeclineRefused' || name === 'ApplyRefused' ? 'weeklyUpdate.problem.past' : 'weeklyUpdate.problem.failed';
}
