/**
 * The recap after days away is counted when it was kept, never what it said (ADR-280 #2, V3); a refused or unsent one is not.
 */
import { createApiClient } from '@/api/client';
import { answerRecap } from '@/return/recap';

const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

const plan = { lastLogOn: '2026-12-10', days: [] };

function api(status: number) {
  return createApiClient({
    baseUrl: 'https://api.example.test',
    accessToken: async () => 'token',
    fetch: async () => new Response(JSON.stringify(status === 200 ? plan : { code: 'X', message: 'x' }), { status, headers: { 'Content-Type': 'application/json' } }),
  });
}

beforeEach(() => mockTrack.mockClear());

test('kept: one count, with no field at all', async () => {
  await answerRecap(api(200), { lastLogOn: '2026-12-10', blocks: [] } as never);
  expect(mockTrack.mock.calls).toEqual([['RECAP_ANSWERED']]);
});

test('refused: nothing is counted', async () => {
  await expect(answerRecap(api(409), { lastLogOn: '2026-12-10', blocks: [] } as never)).rejects.toMatchObject({ name: 'RecapRefused' });
  expect(mockTrack).not.toHaveBeenCalled();
});
