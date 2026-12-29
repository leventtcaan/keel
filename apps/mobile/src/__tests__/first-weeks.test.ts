/** The day the app was opened before today (K-521, ADR-041 #66), kept on the phone only. */
import { createOpens } from '@/today/opens';

describe('createOpens', () => {
  const memory = () => {
    const kept = new Map<string, string>();
    return {
      getItemAsync: async (key: string) => kept.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void kept.set(key, value),
      removeItemAsync: async (key: string) => kept.delete(key),
    };
  };

  test('the day the app was opened before today, kept on the phone: none the first time; the same day again changes nothing', async () => {
    const kv = memory();
    let today = '2026-10-01';
    const opens = createOpens({ kv, today: () => today });
    expect(await opens.previous()).toBeNull();
    expect(await opens.previous()).toBeNull();
    today = '2026-10-04';
    expect(await opens.previous()).toBe('2026-10-01');
    expect(await opens.previous()).toBe('2026-10-01');
    today = '2026-10-05';
    expect(await opens.previous()).toBe('2026-10-04');
  });

  test('forgotten: the next account on the phone starts with no open days', async () => {
    const kv = memory();
    const opens = createOpens({ kv, today: () => '2026-10-01' });
    await opens.previous();
    await opens.forget();
    expect(await createOpens({ kv, today: () => '2026-10-20' }).previous()).toBeNull();
  });
});
