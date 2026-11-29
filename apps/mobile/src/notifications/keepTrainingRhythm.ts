import type { ApiClient } from '@/api/client';
import { load, localDay } from '@/today/today';

import { notificationParams as P } from './params';
import type { Reminders } from './reminders';
import { learnTraining, learnWeighIns } from './trainingRhythm';

/**
 * Reads the sessions of the learning window and keeps the training rhythm for the training reminder (ADR-120 #2-#3). A read that did not
 * land says nothing new: what was kept stays. The only request is for the user's own sessions.
 */
export async function keepTrainingRhythm(api: ApiClient, reminders: Pick<Reminders, 'keepTrainingRhythm'>, now: Date, era: number): Promise<void> {
  const from = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (P.trainingRhythmWindowDays - 1)));
  const answer = await load(() => api.GET('/v1/workouts', { params: { query: { from, to: localDay(now) } } }));
  if (answer.state === 'ready') await reminders.keepTrainingRhythm(learnTraining(answer.value, now), era);
}

/** The same for the weigh-ins (ADR-120 #5): the usual weigh-in time and whether today has one. */
export async function keepWeighInRhythm(api: ApiClient, reminders: Pick<Reminders, 'keepWeighInRhythm'>, now: Date, era: number): Promise<void> {
  const from = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (P.weighInRhythmWindowDays - 1)));
  const answer = await load(() => api.GET('/v1/weigh-ins', { params: { query: { from, to: localDay(now) } } }));
  if (answer.state === 'ready') await reminders.keepWeighInRhythm(learnWeighIns(answer.value, now), era);
}
