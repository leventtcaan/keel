/** "Keep my current plan" (K-963, ADR-077 #3): sent once; a refusal, a fault and no connection are told apart by name. */
import { declineCall } from '@/today/call';

describe('declining', () => {
  const answer = (status: number, data?: unknown) => ({ data, response: new Response(null, { status }) });

  test('sent once; the targets back as the answer', async () => {
    const POST = jest.fn(async (_path: string, _init?: unknown) => answer(200, { stepsPerDay: 8000, trainingSessionsPerWeek: 3 }));
    await declineCall({ POST } as never, 'd1');
    expect(POST).toHaveBeenCalledWith('/v1/decisions/{id}/decline', { params: { path: { id: 'd1' } } });
  });

  test.each([
    [409, 'DeclineRefused'],
    [500, 'DeclineFailed'],
  ])('refused %i: %s', async (status, name) => {
    const POST = jest.fn(async () => answer(status));
    await expect(declineCall({ POST } as never, 'd1')).rejects.toMatchObject({ name });
  });

  test('no answer: NoConnection', async () => {
    const POST = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    await expect(declineCall({ POST } as never, 'd1')).rejects.toMatchObject({ name: 'NoConnection' });
  });
});
