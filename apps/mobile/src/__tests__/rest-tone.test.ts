/**
 * The rest's tones played by the app (K-1449, ADR-243 Ek 1): in silent mode, lowering the music while they sound and giving it back
 * after; a build without expo-audio plays nothing and says so (then the notification's sound is the one in front).
 */
type Listener = (status: { didJustFinish: boolean }) => void;

function load(options: { native: boolean }) {
  const listeners: Listener[] = [];
  const player = { volume: 0, seekTo: jest.fn(async (_s: number) => undefined), play: jest.fn(), addListener: jest.fn((_e: string, l: Listener) => (listeners.push(l), { remove: jest.fn() })) };
  const kit = {
    setAudioModeAsync: jest.fn(async (_mode: object) => undefined),
    setIsAudioActiveAsync: jest.fn(async (_active: boolean) => undefined),
    createAudioPlayer: jest.fn((_source: unknown) => player),
  };
  jest.doMock('@/train/nativeAudio', () => ({ hasNativeAudio: () => options.native }));
  jest.doMock('expo-audio', () => kit);
  let tone!: typeof import('@/train/restTone').restTone;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    tone = (require('@/train/restTone') as typeof import('@/train/restTone')).restTone;
  });
  return { tone, kit, player, finish: () => listeners.forEach((l) => l({ didJustFinish: true })) };
}

afterEach(() => jest.resetModules());

test('played in silent mode, the music lowered while it sounds, and given back once it is done', async () => {
  const { tone, kit, player, finish } = load({ native: true });
  expect(tone.inApp()).toBe(true);
  await tone.play('end');
  expect(kit.setAudioModeAsync).toHaveBeenCalledWith({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false, allowsRecording: false });
  expect(kit.setIsAudioActiveAsync).toHaveBeenLastCalledWith(true);
  expect(player.seekTo).toHaveBeenCalledWith(0);
  expect(player.play).toHaveBeenCalledTimes(1);
  expect(player.volume).toBe(1);
  finish();
  expect(kit.setIsAudioActiveAsync).toHaveBeenLastCalledWith(false);
});

test('each tone has its own player, made once', async () => {
  const { tone, kit } = load({ native: true });
  await tone.play('soon');
  await tone.play('soon');
  await tone.play('end');
  expect(kit.createAudioPlayer).toHaveBeenCalledTimes(2);
});

test('a build without expo-audio: nothing played, and it says so', async () => {
  const { tone, kit } = load({ native: false });
  expect(tone.inApp()).toBe(false);
  await tone.play('end');
  expect(kit.setAudioModeAsync).not.toHaveBeenCalled();
});

test('a refusal of the phone is swallowed', async () => {
  const { tone, kit } = load({ native: true });
  kit.setAudioModeAsync.mockRejectedValueOnce(new Error('session refused'));
  await expect(tone.play('end')).resolves.toBeUndefined();
});

test('a tone that cannot be played gives the music back and lets its listener go (Codex review)', async () => {
  const { tone, kit, player } = load({ native: true });
  player.seekTo.mockRejectedValueOnce(new Error('not ready'));
  await tone.play('end');
  expect(kit.setIsAudioActiveAsync).toHaveBeenLastCalledWith(false);
  const subscription = player.addListener.mock.results[0]?.value as { remove: jest.Mock };
  expect(subscription.remove).toHaveBeenCalled();
});
