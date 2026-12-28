/**
 * The plan before the account (K-1588, ADR-287): what the answers so far ask the server to work out. It is the same computation the
 * account gets later, and the server keeps none of it. Health data goes only with the consent, naming the text agreed to.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { consentVersion } from '@/consent/consents';
import type { UnitSystem } from '@/units/units';

import { type Draft, heightCm, startingWeightKg } from './draft';

type Schemas = components['schemas'];
export type PlanRequest = Schemas['PlanPreviewRequest'];

/** null when the answers ask for neither a program nor the food: there is nothing to work out, and nothing is sent. */
export function previewRequest(draft: Draft, units: UnitSystem, timeZone: string): PlanRequest | null {
  const program =
    draft.programChoice === 'BUILD_ONE_FOR_ME' && draft.equipment !== null ? { trainingDays: draft.trainingDays, equipment: draft.equipment } : null;
  const health = healthOf(draft, units);
  if (program === null && health === null) return null;
  return { timeZone, ...program, ...(health === null ? {} : { health }) };
}

function healthOf(draft: Draft, units: UnitSystem): Schemas['PlanPreviewHealth'] | null {
  const height = heightCm(draft.height, units);
  const weightKg = startingWeightKg(draft.weight, units);
  if (draft.healthConsent !== 'granted' || height === null || weightKg === null || draft.sex === null) return null;
  return {
    consentTextVersion: consentVersion('HEALTH_DATA'),
    sex: draft.sex,
    birthYear: Number(draft.birthYear.trim()),
    heightCm: height,
    weightKg,
    ...(draft.activityLevel === null ? {} : { activityLevel: draft.activityLevel }),
  };
}

export type PlanAnswer = { kind: 'ready'; plan: Schemas['PlanPreview'] } | { kind: 'offline' } | { kind: 'failed' };

/** Asks for the plan. A failure is an answer, not an error: the plan can wait, the way to an account stays open. */
export async function readPreview(api: Pick<ApiClient, 'POST'>, request: PlanRequest): Promise<PlanAnswer> {
  try {
    const { data } = await api.POST('/v1/auth/plan-preview', { body: request });
    return data === undefined ? { kind: 'failed' } : { kind: 'ready', plan: data };
  } catch {
    return { kind: 'offline' };
  }
}
