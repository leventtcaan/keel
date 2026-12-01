import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { t } from '@/copy';
import { palettes } from '@/theme/tokens';

import { type LiveAction, type LiveColors, type SessionLiveProps, liveSession } from './liveSession';
import { workoutParams } from './params';

/** What the session screen knows of itself; the words of the activity's frame and its colours are added here. */
export type SessionNow = Pick<SessionLiveProps, 'phase' | 'move' | 'detail' | 'count' | 'then' | 'since' | 'endsAt' | 'canDone' | 'canRest' | 'doneKey'>;

/** Buttons on a Live Activity reach the app from iOS 17 (`LiveActivityIntent`). */
const INTERACTIVE = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 17;

const colors = (side: 'light' | 'dark'): LiveColors => {
  const p = palettes[side];
  return { ground: p.background, ink: p.text, muted: p.muted, action: p.accent, progress: p.progress };
};

/**
 * Draws nothing: while the session screen holds it, the session is on the lock screen and in the Dynamic Island too (K-1390). It
 * moves the activity whenever what the screen says changes (a set logged, a rest started or moved, a pause), and ends it when the
 * screen gives `null` (discarded) or goes (Finish, Later, back with nothing kept). The system clock does the counting.
 */
export function SessionLive({ now, onAction }: { now: SessionNow | null; onAction?: (action: LiveAction, key: string) => void }) {
  // The screen's latest way to act: a press comes in long after the render that drew the button.
  const act = useRef(onAction);
  useEffect(() => {
    act.current = onAction;
  });
  useEffect(() => liveSession.onAction((action, key) => act.current?.(action, key)), []);
  const key = now === null ? null : JSON.stringify(now);
  // Shown once on this screen: a `null` before that is the screen still loading, and must not end the activity a killed run left,
  // which the first `show` takes over.
  const shown = useRef(false);
  useEffect(() => {
    if (now === null) {
      if (shown.current) liveSession.stop();
      shown.current = false;
      return;
    }
    shown.current = true;
    liveSession.show({
      ...now,
      interactive: INTERACTIVE,
      restWord: t('workout.rest.label'),
      stale: t('workout.live.stale'),
      doneWord: t('workout.live.done'),
      skipWord: t('workout.live.skip'),
      moreWord: t('workout.live.more', { seconds: workoutParams.restAdjustSeconds }),
      logWord: t('workout.cardio.logIt'),
      light: colors('light'),
      dark: colors('dark'),
    });
    // `key` is `now` by value: a new object with the same words is no change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => liveSession.stop(), []);
  return null;
}
