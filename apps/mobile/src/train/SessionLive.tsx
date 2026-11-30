import { useEffect, useRef } from 'react';

import { t } from '@/copy';
import { palettes } from '@/theme/tokens';

import { type LiveColors, type SessionLiveProps, liveSession } from './liveSession';

/** What the session screen knows of itself; the words of the activity's frame and its colours are added here. */
export type SessionNow = Pick<SessionLiveProps, 'phase' | 'move' | 'detail' | 'count' | 'then' | 'since' | 'endsAt'>;

const colors = (side: 'light' | 'dark'): LiveColors => {
  const p = palettes[side];
  return { ground: p.background, ink: p.text, muted: p.muted, action: p.accent, progress: p.progress };
};

/**
 * Draws nothing: while the session screen holds it, the session is on the lock screen and in the Dynamic Island too (K-1390). It
 * moves the activity whenever what the screen says changes (a set logged, a rest started or moved, a pause), and ends it when the
 * screen gives `null` (discarded) or goes (Finish, Later, back with nothing kept). The system clock does the counting.
 */
export function SessionLive({ now }: { now: SessionNow | null }) {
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
    liveSession.show({ ...now, restWord: t('workout.rest.label'), stale: t('workout.live.stale'), light: colors('light'), dark: colors('dark') });
    // `key` is `now` by value: a new object with the same words is no change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => () => liveSession.stop(), []);
  return null;
}
