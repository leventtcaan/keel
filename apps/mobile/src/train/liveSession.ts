/**
 * The session on the lock screen and in the Dynamic Island (K-1390, ADR-190; K-1215's rest grown into the whole session): one Live
 * Activity from the moment the session screen opens on a move until it goes (Finish, Later, a discard, sign-out). It says the move,
 * which set ("Set 3 of 4"), the move after it, and while a rest runs its countdown and the next set. Local only: no push token, no
 * server; what it carries stays on the phone. The clock is the system's (`Text(timerInterval:)`), so the app speaks to it only when
 * something changes (a set logged, a rest moved, a pause), never each second.
 *
 * Killed or in the background, it stays right by itself: the countdown is the system's, and each update carries a stale date (the
 * end of the rest, or `live_activity_stale_minutes` after a set) after which the activity says "Open the app to carry on" instead
 * of a moment it can no longer vouch for. The session itself is kept on the phone, so the app opened again finds it and takes the
 * activity over (`getInstances`) instead of starting a second one.
 *
 * Like `haptics.ts`, a port that cannot hurt a set: `expo-widgets` and the layout are read on first use, inside a try, so a build
 * without the native module (an older development build, Expo Go) still starts (K-1026's lesson: a native module that threw at load
 * crashed the app), and anything the phone refuses is not the user's problem.
 */
import { hasNativeWidgets } from '@/widgets/nativeWidgets';

import { workoutParams } from './params';

type Factory = typeof import('./liveSessionActivity').sessionActivity;
type Activity = ReturnType<Factory['start']>;

/** One side's colours (the theme's, ADR-094): the lock screen's paper or dark ground, its ink, and the two accents. */
export type LiveColors = { ground: string; ink: string; muted: string; action: string; progress: string };

/** What the activity shows: all words from the copy file, colours from the theme; times are ms since the epoch. */
export type SessionLiveProps = {
  /** `set`: a set to do; `rest`: the rest between two; `paused`: the session is paused (no clock); `cardio`: its clock counts up (K-1442). */
  phase: 'set' | 'rest' | 'paused' | 'cardio';
  /** The move the next set is of. */
  move: string;
  /** Under the name: "Set 3 of 4", or in a rest "Up next · Set 3 · 80 kg × 8", or "Paused". */
  detail: string;
  /** The short count for the Dynamic Island: "3/4". Empty when the move has no set left to name. */
  count: string;
  /** "Then Bench press": the move after this one, or empty. */
  then: string;
  /** The island's word for a rest: "Rest". */
  restWord: string;
  /** Said once the activity is out of date (the app killed and the rest long over). */
  stale: string;
  /**
   * The buttons (K-1441, ADR-241): "Set done" while a set with a known load is to do; "Skip rest" and "+15 s" while a rest counts.
   * Pressed on the lock screen, the system runs the press in the app's process (a `LiveActivityIntent`), and the session screen does
   * what its own buttons do (`onAction`). Off, the button is not drawn.
   */
  canDone: boolean;
  canRest: boolean;
  /** The set "Set done" is for (the screen's row key): a press on an older drawing, for a set since done, is let go (Codex review). */
  doneKey: string;
  /** Buttons only where they reach the app: iOS 17 and later (`LiveActivityIntent`); before it the activity is read-only. */
  interactive: boolean;
  doneWord: string;
  skipWord: string;
  moreWord: string;
  /** The cardio's button: "Log it" (K-1442). */
  logWord: string;
  /** The rest, for its clock: began and ends (the band's low end, moved by -15 / +15). Zero outside a rest. */
  since: number;
  endsAt: number;
  light: LiveColors;
  dark: LiveColors;
};

/** What a button on the lock screen or in the Dynamic Island asks for (its `target`). */
export type LiveAction = 'done' | 'skip' | 'more';
const ACTIONS: readonly string[] = ['done', 'skip', 'more'];

/** The button's `target` read back: "done:<row key>", "skip", "more". */
export function readTarget(target: string): { action: LiveAction; key: string } | null {
  const [action, ...rest] = target.split(':');
  return action !== undefined && ACTIONS.includes(action) ? { action: action as LiveAction, key: rest.join(':') } : null;
}

let loaded: Factory | null | undefined;
let current: Activity | null = null;
let shown: string | null = null;

/** The layout and the native module, read once and only when asked for; null when this build has none. */
function native(): Factory | null {
  if (loaded === undefined) {
    try {
      if (!hasNativeWidgets()) throw new Error('ExpoWidgets is not in this binary');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = (require('./liveSessionActivity') as typeof import('./liveSessionActivity')).sessionActivity;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

/** The system's clock needs a range: a rest moved shorter than it has run ends a second after it began, never before. */
function ranged(props: SessionLiveProps): SessionLiveProps {
  if (props.phase === 'cardio') return props;
  if (props.phase !== 'rest') return { ...props, since: 0, endsAt: 0 };
  return { ...props, endsAt: Math.max(props.endsAt, props.since + 1000) };
}

/** When the activity stops vouching for itself: the rest's end, or a while after a set (the app may have been killed meanwhile). */
export function staleAt(props: SessionLiveProps, now: number): Date {
  const minutes = workoutParams.liveActivityStaleMinutes * 60_000;
  if (props.phase === 'cardio') return new Date(Math.max(props.endsAt, now));
  return new Date(props.phase === 'rest' ? Math.max(props.endsAt, now) + minutes : now + minutes);
}

export const liveSession = {
  /** The session as it stands now: takes over the activity an earlier run left, moves the one under way, or starts one. */
  show(props: SessionLiveProps, now: number = Date.now()): void {
    try {
      const factory = native();
      if (factory === null) return;
      const next = ranged(props);
      const key = JSON.stringify(next);
      if (current !== null && key === shown) return; // nothing changed: the system clock does the counting
      const stale = staleAt(next, now);
      if (current === null) {
        // The one an earlier run of the app left (killed mid-session) is this session's: taken over, the others go.
        const [kept, ...others] = factory.getInstances();
        for (const other of others) void other.end('immediate').catch(() => undefined);
        current = kept ?? null;
        if (current === null) {
          current = factory.start(next, undefined, stale);
          shown = key;
          return;
        }
      }
      shown = key;
      void current.update(next, stale).catch(() => undefined);
    } catch {
      current = null; // Nothing to show; the session on the screen is the same.
      shown = null;
    }
  },
  /**
   * A button pressed on the activity (K-1441): `handler` gets what it asks for while the screen holds it. The press reaches JS
   * only while the app's process is alive (the system wakes a suspended one for it); a killed app's first run does not see it,
   * and the activity says it is out of date. Returns the way to stop listening.
   */
  onAction(handler: (action: LiveAction, key: string) => void): () => void {
    try {
      const factory = native();
      if (factory === null) return () => undefined;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const widgets = require('expo-widgets') as typeof import('expo-widgets');
      const subscription = widgets.addUserInteractionListener((event) => {
        // A Live Activity's press names the activity by its id (expo-widgets 57.0.28 draws it with `context.activityID`), not the
        // layout's name: this session's activity, or one a killed run left and the screen has not taken over yet.
        const ours = current?.getId() === event.source || factory.getInstances().some((one) => one.getId() === event.source);
        const read = ours ? readTarget(event.target) : null;
        if (read !== null) handler(read.action, read.key);
      });
      return () => subscription.remove();
    } catch {
      return () => undefined;
    }
  },
  /** The session is over or left (Finish, Later, discarded, signed out): every activity of it goes at once. */
  stop(): void {
    try {
      const factory = native();
      const ended = current;
      current = null;
      shown = null;
      if (factory === null) return;
      if (ended !== null) void ended.end('immediate').catch(() => undefined);
      // One a killed run left, never taken over: leaving the session clears it too.
      for (const stale of factory.getInstances()) void stale.end('immediate').catch(() => undefined);
    } catch {
      // Nothing to end.
    }
  },
};
