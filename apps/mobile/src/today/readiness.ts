/**
 * Where the next call stands, said mid-week (K-1453, ADR-252): the server's Readiness, the engine run on today's data as of the next
 * check-in day. One line: ready, or what it waits on and from when. Never the call it would make (U2), never a count of the phone's (U1).
 * Weigh-ins short is the counter's to say (ADR-089): no second line for it.
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';

import { weekdayDate } from './today';
import { callDayName } from './weighInWeek';

type Readiness = components['schemas']['Readiness'];

/** The rules with their own words; any other "not yet" is said by its title. */
const OWN_WORDS: Record<string, string> = {
  observing: 'thisWeek.readiness.observing',
  window_not_full: 'thisWeek.readiness.window',
  fat_estimate_needed: 'thisWeek.readiness.waist',
  profile_needed: 'thisWeek.readiness.profile',
};

/**
 * {@code weighInsEnough}: the counter's block has its count. "Everything is in" is said only then: the call can read a thinner week (the
 * window flexes, K-1204) while the counter still asks for more mornings, and the two lines would contradict each other.
 */
export function readinessLine(readiness: Readiness | undefined, weighInsEnough = true): string | null {
  if (readiness === undefined) return null;
  const day = callDayName(readiness.callOn);
  if (readiness.ready) return weighInsEnough ? t('thisWeek.readiness.ready', { day }) : null;
  const rule = readiness.waitingOn;
  if (rule === undefined) return null;
  // Weigh-ins short this week is the counter's to say; short in an earlier week of the window, with this one full, is this line's.
  if (rule === 'data_insufficient') return weighInsEnough && readiness.from !== undefined ? t('thisWeek.readiness.weeks', { day, date: weekdayDate(readiness.from) }) : null;
  const date = readiness.from === undefined ? '' : weekdayDate(readiness.from);
  const own = OWN_WORDS[rule];
  if (own !== undefined) return t(own, { day, date });
  return t('thisWeek.readiness.waiting', { day, what: t(`decision.no_decision_yet.${rule}.title`) });
}
