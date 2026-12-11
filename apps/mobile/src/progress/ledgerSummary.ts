/**
 * The call ledger's front page (K-1512, ADR-251): counts of the rows the server sent and the rows grouped by month, nothing worked
 * out beyond counting (U1). Measured, never judged: a count of calls that changed the plan is no verdict on them (U2, U7).
 */
import type { components } from '@/api/schema';
import { formatDate } from '@/copy/format';
import { changeRows } from '@/today/callChanges';
import { isLocked } from '@/today/today';
import type { UnitSystem } from '@/units/units';

type Call = components['schemas']['CallView'];

export type LedgerSummary = {
  /** Every call listed. */
  listed: number;
  /** Applied calls that moved at least one target of the plan. */
  changed: number;
  /** Calls the user kept off the plan. */
  notApplied: number;
};

export function summarize(items: Call[], units: UnitSystem): LedgerSummary {
  let changed = 0;
  let notApplied = 0;
  for (const call of items) {
    if (isLocked(call)) continue;
    if (call.application.state === 'DECLINED') notApplied += 1;
    if (call.application.state === 'APPLIED' && changeRows(call, units).length > 0) changed += 1;
  }
  return { listed: items.length, changed, notApplied };
}

export type MonthGroup = {
  /** "2026-12". */
  key: string;
  /** The month's title, in the user's language ("December"; with the year when it is not the newest call's year). */
  title: string;
  items: Call[];
};

/** Calls in the order the server sent them (newest first), cut into months; a month's calls keep that order. */
export function groupByMonth(items: Call[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  const newestYear = items.length === 0 ? '' : items[0].madeOn.slice(0, 4);
  for (const call of items) {
    const key = call.madeOn.slice(0, 7);
    const last = groups.at(-1);
    if (last !== undefined && last.key === key) {
      last.items.push(call);
      continue;
    }
    const day = new Date(`${key}-01T00:00:00Z`);
    const title = formatDate(day, key.slice(0, 4) === newestYear ? { month: 'long', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' });
    groups.push({ key, title, items: [call] });
  }
  return groups;
}
