/**
 * Your weigh-ins (K-1356, ADR-150 #4): the list is read in windows of `weigh_in_list_days` (the most one request reads), the
 * newest window first, each window ending the day before the one after it. Pure: the screen and its tests share it.
 */
import type { components } from '@/api/schema';
import { healthParams } from '@/health/params';
import { localDay } from '@/today/today';

type WeighIn = components['schemas']['WeighIn'];

/** The calendar day `back` days before `today`: counted in days, not 24-hour blocks, so a clock change moves nothing. */
const dayBefore = (today: Date, back: number) => localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));

/** Window `index` back from `today` (0: the latest days, today included), as the request's local days. */
export function historyWindow(today: Date, index: number): { from: string; to: string } {
  const days = healthParams.listDays;
  return { from: dayBefore(today, index * days + days - 1), to: dayBefore(today, index * days) };
}

/** Newest first; one weigh-in once, however many windows it came in. */
export function sortedNewestFirst(weighIns: readonly WeighIn[]): WeighIn[] {
  const once = new Map(weighIns.map((w) => [w.id, w]));
  return [...once.values()].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
}
