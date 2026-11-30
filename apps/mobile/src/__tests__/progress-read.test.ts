/**
 * What the Progress tab asks of the server (K-979, ADR-160 #1): the parts at once, and the weight average once the trend is
 * ready; nothing of today (This week's).
 */
import type { ApiClient } from '@/api/client';
import { loadProgress } from '@/progress/read';

import { consistency, summary } from './support/progressFixtures';

type Held = { path: string; release: () => void };

/** An API whose answers wait until the test lets them go; it records what was asked, and when. */
function gatedApi(answers: Record<string, unknown>) {
  const asked: string[] = [];
  const held: Held[] = [];
  const api = {
    GET: (path: string) => {
      asked.push(path);
      return new Promise((resolve) => {
        const answer =
          path in answers
            ? { data: answers[path], response: new Response(null, { status: 200 }) }
            : { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) };
        held.push({ path, release: () => resolve(answer) });
      });
    },
  } as unknown as ApiClient;
  return { api, asked, held };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

// K1 (ADR-160 #1): the day's budget, the program and the starting targets were read for the target boxes, which are This week's
// now; Progress asks only what it shows. Tightened: those three are never asked.
test('the parts go out together, the weight average after them once the trend is ready; nothing of today is asked', async () => {
  const { api, asked, held } = gatedApi({ '/v1/weigh-ins/summary': summary(80, true) });
  const reading = loadProgress(api, '2026-10-15');
  await flush();
  expect([...asked].sort()).toEqual(['/v1/consistency', '/v1/decisions', '/v1/training-progress', '/v1/weigh-ins/summary']);
  for (const h of held.splice(0)) h.release();
  await flush();
  expect(asked).toContain('/v1/weight-trend');
  for (const h of held.splice(0)) h.release();
  const read = await reading;
  expect(read.trend?.state).toBe('none');
  for (const path of ['/v1/targets/starting', '/v1/days/{day}/budget', '/v1/program']) expect(asked).not.toContain(path);
});

test('before the trend is ready the average is not asked', async () => {
  const { api, asked, held } = gatedApi({ '/v1/consistency': consistency(), '/v1/weigh-ins/summary': summary(3) });
  const reading = loadProgress(api, '2026-10-15');
  await flush();
  for (const h of held.splice(0)) h.release();
  const read = await reading;
  expect(asked).not.toContain('/v1/weight-trend');
  expect(read.trend).toBeNull();
});
