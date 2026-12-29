/**
 * The answers given before there was an account, written to it right after sign-in (K-1588, ADR-287 #3): the health data consent
 * first, since what follows needs it; then the profile and the first weigh-in; then the program, built for the days and the
 * equipment. Only for an account with no profile: one that has its own never comes here (app/onboarding/_layout.tsx). Every step
 * can be sent again without a second effect, so a failure is tried again from the start.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import type { ConsentState } from '@/consent/consentState';
import { grantConsent } from '@/consent/consents';
import type { SyncQueue } from '@/sync/queue';
import type { UnitSystem } from '@/units/units';

import type { AnyProfile, Draft } from './draft';
import { finishOnboarding } from './finish';
import { sendPlanSeen } from './planSeen';
import { NO_PROGRAM, answer } from './prepare';
import { weightsToSend } from './weights';

export type SaveOptions = {
  draft: Draft;
  api: ApiClient;
  units: UnitSystem;
  now: Date;
  timeZone: string;
  /** Stored with onboarding still open: the offer comes before the tabs. */
  profile: { store: (profile: AnyProfile) => Promise<unknown> };
  queue: Pick<SyncQueue, 'record' | 'drain'>;
  consents: Pick<ConsentState, 'remember' | 'held'>;
  withdrawHealthData: () => Promise<void>;
  /** Where the first weekly update stands, for the reminders (K-992). */
  keepFirstCall: (firstCall: 'off' | 'weekly' | { on: string }) => Promise<void>;
  /** A problem, by name only (V3). */
  report: (problem: { name: string }) => void;
};

/** `ownProgram`: everything is kept, and the program they said they have is still to be brought in. Fails by name. */
export async function saveAnswers(options: SaveOptions): Promise<'saved' | 'ownProgram'> {
  const { draft, api, units, now, timeZone, profile, queue, consents, withdrawHealthData, keepFirstCall, report } = options;
  const consented = draft.healthConsent === 'granted';
  if (consented) {
    await grantConsent(api, 'HEALTH_DATA');
    await consents.remember('HEALTH_DATA', 'GRANTED').catch(() => undefined);
  } else if ((await consents.held('HEALTH_DATA')) !== false) {
    await withdrawHealthData(); // an earlier walk's grant: the last choice counts (GDPR Art. 7(3))
  }

  const keep = { save: async (finished: AnyProfile) => void (await profile.store(finished)) };
  await finishOnboarding({ draft, units, queue, profile: keep, now, timeZone });

  if (draft.programChoice === 'BUILD_ONE_FOR_ME') await buildProgram(draft, api);
  else if (!draft.justLog && !draft.ownLater) {
    if (draft.ownProgram === null) return 'ownProgram';
    const weights = weightsToSend(draft.startingWeights, draft.ownProgram);
    if (weights.length > 0) await answer(() => api.PUT('/v1/program/starting-weights', { body: { weights } }));
  }

  // The weigh-in goes now if it can; it waits in the queue otherwise, and nothing here waits for it.
  await queue.drain().catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
  if (!consented) {
    await keepFirstCall('off'); // no weekly update without the consent, so nothing starts with the plan being seen
    return 'saved';
  }
  const seen = await sendPlanSeen(api, consented, report);
  const firstCall = seen.sent ? seen.firstCall : undefined;
  await keepFirstCall(typeof firstCall === 'string' ? { on: firstCall } : 'weekly');
  return 'saved';
}

/** Built once: tried again after a failure, or opened again, the program already there is the one that stays. */
async function buildProgram(draft: Draft, api: ApiClient): Promise<void> {
  const found: components['schemas']['Program'] | null = await answer(() => api.GET('/v1/program'), NO_PROGRAM);
  if (found?.source === 'GENERATED') return;
  await answer(() => api.POST('/v1/program/generate', { body: { trainingDays: draft.trainingDays, equipment: draft.equipment! } }));
}
