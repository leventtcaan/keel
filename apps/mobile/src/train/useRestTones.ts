/**
 * The rest's tones and its awake screen, tied to the rest itself, not to the timer drawn for it (K-1449, Codex review): a rest goes on
 * while the person looks at another move's card, and a busy JS thread may skip a second. Each tone is played once a rest, when its
 * moment is crossed (not when one exact second is seen), and only near it: back in front long after, nothing is played late. With the
 * sound on, the screen is kept awake until the rest's end, then let sleep (a finished rest left on the bench does not hold the screen).
 */
import { useEffect, useRef, useState } from 'react';

import { workoutParams } from './params';
import type { ToneKind } from './restTone';

/** How late a tone may still be played, in ms: a tone a few seconds late still helps; one minutes late is noise. */
export const LATE_MS = 5000;

/**
 * The tones due now for a rest from `since` ending at `endsAt` (ms), with the warning `warnSeconds` before it; `played` the ones
 * already played this rest. Pure: the hook calls it each tick.
 */
export function tonesDue(now: number, endsAt: number, warnSeconds: number, played: ReadonlySet<ToneKind>): ToneKind[] {
  const due: ToneKind[] = [];
  const warnAt = endsAt - warnSeconds * 1000;
  if (!played.has('soon') && now >= warnAt && now < endsAt && now - warnAt <= LATE_MS) due.push('soon');
  if (!played.has('end') && now >= endsAt && now - endsAt <= LATE_MS) due.push('end');
  return due;
}

type Options = {
  /** The rest's start (ms), null when no rest counts. */
  since: number | null;
  /** Its end as moved by -15 / +15 (ms). */
  endsAt: number;
  soundOn: boolean;
  play: (kind: ToneKind) => void;
  /** The screen held awake (true) or let sleep (false). */
  awake: (on: boolean) => void;
  now?: () => number;
};

export function useRestTones({ since, endsAt, soundOn, play, awake, now = Date.now }: Options): void {
  const played = useRef<{ rest: number | null; kinds: Set<ToneKind> }>({ rest: null, kinds: new Set() });
  // The rest that reached its end, with that end: +15 after it gives the rest a new end, which counts again.
  const [over, setOver] = useState<string | null>(null);
  const counting = soundOn && since !== null && over !== `${since}:${endsAt}`;
  useEffect(() => {
    if (!counting) return;
    // A new rest starts afresh: nothing played yet (the same rest moved by +15 keeps what it played).
    if (played.current.rest !== since) played.current = { rest: since, kinds: new Set() };
    awake(true);
    const tick = setInterval(() => {
      const at = now();
      for (const kind of tonesDue(at, endsAt, workoutParams.restWarnSeconds, played.current.kinds)) {
        played.current.kinds.add(kind);
        play(kind);
      }
      if (at >= endsAt) setOver(`${since}:${endsAt}`);
    }, workoutParams.restToneTickMs);
    return () => {
      clearInterval(tick);
      awake(false);
    };
    // `play`, `awake` and `now` are the caller's ports, the same for the screen's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counting, endsAt, since]);
}
