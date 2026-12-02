/**
 * The rest's tones played by the app itself while it is in front (K-1449, ADR-243 Ek 1; the founder in build 28: with music in his
 * earbuds he heard nothing). A notification's sound follows the phone's ring/silent switch and its alert volume, and in front it
 * is only as loud as iOS lets a notification be; this plays them as audio: in silent mode too (`playsInSilentMode`), lowering the
 * music while it sounds (`duckOthers`), then giving it back (`setIsAudioActiveAsync(false)`, notifyOthersOnDeactivation). Never in
 * the background (no background audio mode): there, the notification's sound is the voice.
 *
 * A port that cannot hurt a rest: `expo-audio` is read on first use, inside a try, and only where the binary has its native module
 * (K-1026's lesson), so an older build plays the notification's sound in front as before (`inApp()` false).
 */
import { hasNativeAudio } from './nativeAudio';

type Audio = typeof import('expo-audio');
type Player = ReturnType<Audio['createAudioPlayer']>;
export type ToneKind = 'soon' | 'end';

// The files the notifications use too (app.config.ts › expo-notifications sounds; tools/rest_tones.py makes them).
const SOURCES: Record<ToneKind, number> = { soon: require('../../assets/sounds/rest_soon.wav'), end: require('../../assets/sounds/rest_end.wav') };

let audio: Audio | null | undefined;
const players: Partial<Record<ToneKind, Player>> = {};

function load(): Audio | null {
  if (audio === undefined) {
    try {
      if (!hasNativeAudio()) throw new Error('ExpoAudio is not in this binary');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      audio = require('expo-audio') as Audio;
    } catch {
      audio = null;
    }
  }
  return audio;
}

export const restTone = {
  /** Whether this build plays the tones itself in front (then the notification's sound is not played there as well). */
  inApp(): boolean {
    return load() !== null;
  },
  /** One tone now: the music lowered while it sounds and given back after. Any refusal of the phone is swallowed. */
  async play(kind: ToneKind): Promise<void> {
    const kit = load();
    if (kit === null) return;
    let active = false;
    let done: { remove(): void } | null = null;
    try {
      await kit.setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers', shouldPlayInBackground: false, allowsRecording: false });
      await kit.setIsAudioActiveAsync(true);
      active = true;
      const player = players[kind] ?? (players[kind] = kit.createAudioPlayer(SOURCES[kind]));
      player.volume = 1;
      done = player.addListener('playbackStatusUpdate', (status) => {
        if (!status.didJustFinish) return;
        done?.remove();
        void kit.setIsAudioActiveAsync(false).catch(() => undefined);
      });
      await player.seekTo(0);
      player.play();
    } catch {
      // No tone: the haptics still mark the rest's end. A session made active is given back, or the music would stay low (Codex review).
      done?.remove();
      if (active) void kit.setIsAudioActiveAsync(false).catch(() => undefined);
    }
  },
};
