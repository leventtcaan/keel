import { t } from '@/copy';
import { weekdayDate } from '@/today/today';

import type { DeclaredState } from './stateService';

/** "Paused: a busy week, since Monday": the end when the user gave one (the server's `until`), else since when, until they are back. */
export function pausedLine({ kind, since, until }: DeclaredState): string {
  const state = t(`state.kind.${kind.toLowerCase()}.name`);
  return until === undefined ? t('today.state.paused', { state, since: weekdayDate(since) }) : t('today.state.pausedUntil', { state, until: weekdayDate(until) });
}
