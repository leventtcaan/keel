/**
 * The rest's sound (K-1371, ADR-170 #2): a phone setting, off until turned on; turning it on asks iOS only when iOS has not answered.
 */
import { createRestSound, tonesAllowed } from '@/train/restSound';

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

// Review of K-1371: quiet delivery (provisional) and the app's sounds off in iOS are no tones.
test('quiet delivery plays no tone: turning it on asks iOS for the full answer', async () => {
  const ask = jest.fn(async () => ({ granted: true, canAskAgain: false }));
  const sound = await createRestSound({ kv: memoryKv(), permission: async () => ({ granted: true, canAskAgain: true, provisional: true }), ask });
  await sound.turnOn();
  expect(ask).toHaveBeenCalledTimes(1);
});

test('the tones are allowed only when iOS allows notifications, not quietly, with sound', () => {
  expect(tonesAllowed({ granted: true, canAskAgain: false })).toBe(true);
  expect(tonesAllowed({ granted: true, canAskAgain: true, provisional: true })).toBe(false);
  expect(tonesAllowed({ granted: true, canAskAgain: false, sound: false })).toBe(false);
  expect(tonesAllowed({ granted: false, canAskAgain: false })).toBe(false);
});

// K-1444 (ADR-243): the first rest offers the sound once, to someone who never touched it.
test('offered once: never touched, the offer stands; answered, it is gone for good', async () => {
  const kv = memoryKv();
  const sound = await createRestSound({ kv, permission: answer(true), ask: answer(true) });
  expect(sound.offer()).toBe(true);
  await sound.offered();
  expect(sound.offer()).toBe(false);
  expect((await createRestSound({ kv, permission: answer(true), ask: answer(true) })).offer()).toBe(false);
});

test('someone who already chose in Settings (on or off) is not offered it', async () => {
  for (const choice of ['on', 'off']) {
    const sound = await createRestSound({ kv: memoryKv({ 'train.restSound': choice }), permission: answer(true), ask: answer(true) });
    expect(sound.offer()).toBe(false);
  }
});

test('a choice made in Settings ends the offer at once, without a restart (Codex review of K-1444)', async () => {
  const sound = await createRestSound({ kv: memoryKv(), permission: answer(true), ask: answer(true) });
  await sound.set(true);
  await sound.set(false);
  expect(sound.offer()).toBe(false);
});
