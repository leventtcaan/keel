/**
 * What stands of the coach an earlier version had (ADR-286 #4, K-1591): the AI consent, what it was asked to remember and the
 * conversation, all on the server. This version has no coach, but whoever gave it something can still take it back.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { loadConsents } from '@/consent/consents';
import { load } from '@/today/today';

export type AiData = {
  /** The AI consent stands: given, or given to an earlier text. Null where it could not be read. */
  allowed: boolean | null;
  /** Who it was given to, for the text as consented to; null while the server has no provider. */
  provider: string | null;
  memory: components['schemas']['CoachMemoryItem'][] | null;
  /** Whether any message is kept. */
  talked: boolean | null;
};

export async function readAiData(api: ApiClient): Promise<AiData> {
  const [states, offer, memory, history] = await Promise.all([
    loadConsents(api).catch(() => null),
    load(() => api.GET('/v1/consents/ai-offer')),
    load(() => api.GET('/v1/coach/memory')),
    load(() => api.GET('/v1/coach/history')),
  ]);
  return {
    allowed: states === null ? null : states.THIRD_PARTY_AI === 'GRANTED' || states.THIRD_PARTY_AI === 'OUTDATED',
    provider: offer.state === 'ready' ? offer.value.provider : null,
    memory: memory.state === 'ready' ? memory.value.items : null,
    talked: history.state === 'ready' ? history.value.messages.length > 0 : null,
  };
}

/** Something of it stands, so there is something to take back. */
export const standing = (data: AiData): boolean => data.allowed === true || (data.memory ?? []).length > 0 || data.talked === true;
