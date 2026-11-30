/**
 * What the Progress tab reads (K-979, ADR-078): each part from its own endpoint with its own state, so a part that is
 * not there yet, or behind the health data consent, never blanks the others (the Today screen's way, K-401). Nothing here
 * counts or decides: the server's facts are kept as sent.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { type Loaded, load, localDay } from '@/today/today';
import type { Move } from '@/train/trainData';

import { progressParams } from './params';

const DAY_MS = 24 * 60 * 60 * 1000;

type Schemas = components['schemas'];

export type ProgressRead = {
  training: Loaded<Schemas['TrainingProgress']>;
  consistency: Loaded<Schemas['Consistency']>;
  summary: Loaded<Schemas['WeighInSummary']>;
  /** The latest calls (the Calls card): the first page of the ledger, as many as progress.json shows. */
  calls: Loaded<Schemas['DecisionPage']>;
  /** The 7-day average of the chart's window; asked only once the trend is ready (`trendReady`), null before. */
  trend: Loaded<Schemas['TrendPoint'][]> | null;
  /** The catalog's moves and the user's own, for the names of the lifts. */
  moves: ReadonlyMap<string, Move>;
};

/** The server's parts at once; `day` is today on the phone's calendar. */
export async function loadProgress(api: ApiClient, day: string): Promise<Omit<ProgressRead, 'moves'>> {
  // Today's numbers (the day's budget, the starting targets, the cardio count) are This week's, not this tab's (ADR-160 #1).
  const [training, consistency, summary, calls] = await Promise.all([
    load(() => api.GET('/v1/training-progress')),
    load(() => api.GET('/v1/consistency')),
    load(() => api.GET('/v1/weigh-ins/summary')),
    load(() => api.GET('/v1/decisions', { params: { query: { limit: progressParams.callsShown } } })),
  ]);
  // The weight chart is drawn from the server's points in its window, and only when the server says the trend is ready.
  const from = localDay(new Date(Date.parse(`${day}T12:00:00`) - (progressParams.weightChartDays - 1) * DAY_MS));
  const asksTrend = summary.state === 'ready' && summary.value.trendReady;
  const trend = asksTrend ? await load(() => api.GET('/v1/weight-trend', { params: { query: { from, to: day } } })) : null;
  return { training, consistency, summary, calls, trend };
}
