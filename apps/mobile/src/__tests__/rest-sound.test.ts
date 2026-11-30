/**
 * The rest's sound (K-1371, ADR-170 #2): a phone setting, off until turned on; turning it on asks iOS only when iOS has not answered.
 */
import { createRestSound } from '@/train/restSound';

function memoryKv(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItemAsync: async (key: string) => map.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void map.set(key, value),
    removeItemAsync: async (key: string) => void map.delete(key),
  };
}
const answer = (granted: boolean, canAskAgain = !granted) => async () => ({ granted, canAskAgain });

test('off until turned on, and kept on the phone', async () => {
  const kv = memoryKv();
  const sound = await createRestSound({ kv, permission: answer(true), ask: answer(true) });
  expect(sound.current()).toBe(false);
  await sound.set(true);
  expect((await createRestSound({ kv, permission: answer(true), ask: answer(true) })).current()).toBe(true);
});

test('turned on where iOS has not answered: iOS is asked, and its answer returned', async () => {
  const ask = jest.fn(answer(false, false));
  const sound = await createRestSound({ kv: memoryKv(), permission: answer(false, true), ask });
  expect(await sound.turnOn()).toEqual({ granted: false, canAskAgain: false });
  expect(ask).toHaveBeenCalledTimes(1);
  expect(sound.current()).toBe(true); // on all the same: the haptics need nothing, and allowed later the tones play
});

test('turned on where iOS already allows it, or said no for good: nothing is asked', async () => {
  for (const permission of [answer(true), answer(false, false)]) {
    const ask = jest.fn(answer(true));
    await (await createRestSound({ kv: memoryKv(), permission, ask })).turnOn();
    expect(ask).not.toHaveBeenCalled();
  }
});

test('forgotten at sign-out: off for the next person, and listeners told', async () => {
  const sound = await createRestSound({ kv: memoryKv({ 'train.restSound': 'on' }), permission: answer(true), ask: answer(true) });
  const heard = jest.fn();
  sound.subscribe(heard);
  await sound.forget();
  expect(sound.current()).toBe(false);
  expect(heard).toHaveBeenCalled();
});
