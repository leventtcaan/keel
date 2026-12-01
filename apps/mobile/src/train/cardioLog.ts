/**
 * The one place a cardio session is made (K-1274, ADR-098 #2 and #4): the Train card's Plan / Done row and the workout's last
 * step both keep it through here, so there is one record shape, one clientId rule and one removal (`POST /v1/cardio-sessions`,
 * taken back with `DELETE /v1/cardio-sessions/{id}` through takeBack). Minutes only: no pace, and the watch's energy never
 * typed (ADR-074 #5, #6); what it was and how it felt, when said (ADR-200). Training, not health data: no consent is
 * asked. Saved on the phone first and sent when it can be (K-304).
 */
import type { components } from '@/api/schema';
import type { Outbound } from '@/sync/queue';

type Services = { record: (outbound: Outbound) => Promise<unknown> };
type Schemas = components['schemas'];

/**
 * Keeps today's cardio, `clientId` and all: the same clientId is saved once, so a try that said it failed may be tried again.
 * The kind and the talk test go with it only when said (ADR-200 #3, #4): a session without them is still cardio.
 */
export function recordCardio(
  queue: Services,
  {
    clientId,
    day,
    minutes,
    kind,
    effort,
    source = 'MANUAL',
  }: { clientId: string; day: string; minutes: number; kind?: Schemas['CardioKind']; effort?: Schemas['CardioEffort']; source?: Schemas['CardioLogSource'] },
): Promise<unknown> {
  const body: Schemas['NewCardioSession'] = { clientId, day, minutes, source, ...(kind === undefined ? {} : { kind }), ...(effort === undefined ? {} : { effort }) };
  return queue.record({ kind: 'cardio', body });
}
