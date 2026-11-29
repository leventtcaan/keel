/**
 * The one place a cardio session is made (K-1274, ADR-098 #2 and #4): the Train card's Plan / Done row and the workout's last
 * step both keep it through here, so there is one record shape, one clientId rule and one removal (`POST /v1/cardio-sessions`,
 * taken back with `DELETE /v1/cardio-sessions/{id}` through takeBack). Minutes only: no pace, and the watch's energy never
 * typed (ADR-074 #5, #6). Training, not health data: no consent is asked. Saved on the phone first and sent when it can be (K-304).
 */
import type { Outbound } from '@/sync/queue';

type Services = { record: (outbound: Outbound) => Promise<unknown> };

/** Keeps today's cardio, `clientId` and all: the same clientId is saved once, so a try that said it failed may be tried again. */
export function recordCardio(queue: Services, { clientId, day, minutes }: { clientId: string; day: string; minutes: number }): Promise<unknown> {
  return queue.record({ kind: 'cardio', body: { clientId, day, minutes, source: 'MANUAL' } });
}
