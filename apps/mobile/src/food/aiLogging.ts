/**
 * Logging a meal by photo or sentence needs the AI, which is off in production (ADR-080 #4) and so is its screen: the meal photo is
 * one of the screens taken away (navigation/tabs RETIRED, K-909, K-1277). It is available when that screen is back on the surface, so there is
 * one place to switch it on, and the upgrade moment of the meal log (ADR-091 #1, K-1202) cannot offer a way that leads nowhere.
 */
import type { ApiClient } from '@/api/client';
import { RETIRED } from '@/navigation/tabs';
import { load } from '@/today/today';

export function aiLoggingAvailable(retired: readonly string[] = RETIRED): boolean {
  return !retired.includes('meal-photo');
}

/**
 * Whether the server's coach model is on (K-1268): its AI offer (GET /v1/consents/ai-offer), 404 while it has no provider
 * (production until the coach is switched on, ADR-064 #5, ADR-092 #4). Unread is off: what is sold is never guessed (Apple 3.1.2).
 */
export async function readCoachOffered(api: ApiClient): Promise<boolean> {
  const offer = await load(() => api.GET('/v1/consents/ai-offer'));
  return offer.state === 'ready';
}
