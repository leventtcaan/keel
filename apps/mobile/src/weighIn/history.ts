/**
 * Your weigh-ins (K-1356, ADR-150 #4): the list is read in windows of `weigh_in_list_days` (the most one request reads), the
 * newest window first, each window ending the day before the one after it. Pure: the screen and its tests share it.
 */
import type { components } from '@/api/schema';
import { healthParams } from '@/health/params';
import { localDay } from '@/today/today';

type WeighIn = components['schemas']['WeighIn'];
const DAY_MS = 24 * 3600 * 1000;

/** Window `index` back from `today` (0: the latest days, today included), as the request's local days. */
export function historyWindow(today: Date, index: number): { from: string; to: string } {
  const days = healthParams.listDays;
  const end = today.getTime() - index * days * DAY_MS;
  return { from: localDay(new Date(end - (days - 1) * DAY_MS)), to: localDay(new Date(end)) };
}

/** Newest first; one weigh-in once, however many windows it came in. */
export function sortedNewestFirst(weighIns: readonly WeighIn[]): WeighIn[] {
  const once = new Map(weighIns.map((w) => [w.id, w]));
  return [...once.values()].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
}
