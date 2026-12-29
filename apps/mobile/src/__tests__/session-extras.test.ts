/** The moves added and the supersets linked in the open session, kept on the phone (K-1591): read back whole, for that session only. */
import { NO_EXTRAS, type SessionExtras, beforeFirstSet, createSessionExtras } from '@/train/sessionExtras';

import { memoryKv } from './support/profileServer';

const EXTRAS: SessionExtras = {
  added: ['lat_pulldown', 'bench_press'],
  after: { lat_pulldown: 'squat' },
  reps: { lat_pulldown: 6 },
  sets: { lat_pulldown: 1 },
  formed: [['s1', ['lat_pulldown', 'bench_press']]],
  unlinked: ['s0'],
};

test('read back as it was kept, for its own session; another session has none', async () => {
  const store = createSessionExtras(memoryKv());
  await store.keep('w1', EXTRAS);
  expect(await store.read('w1')).toEqual(EXTRAS);
  expect(await store.read('w2')).toEqual(NO_EXTRAS);
  await store.forget();
  expect(await store.read('w1')).toEqual(NO_EXTRAS);
});

test('before the first set a session is known by its day and what it was opened for', () => {
  const names = [beforeFirstSet('2026-12-29', undefined), beforeFirstSet('2026-12-30', undefined), beforeFirstSet('2026-12-29', 'day-a')];
  expect(new Set(names).size).toBe(3);
});

test.each(['not json', '[]', '{"session":"w1"}', '{"session":"w1","added":[1,"",null],"after":{"a":2},"reps":{"a":"x"},"sets":7,"formed":[1,[2,["a"]]],"unlinked":"s"}'])(
  'what cannot be read is nothing added: %s',
  async (raw) => {
    const kv = memoryKv();
    await kv.setItemAsync('train.extras', raw);
    expect(await createSessionExtras(kv).read('w1')).toEqual(NO_EXTRAS);
  },
);
