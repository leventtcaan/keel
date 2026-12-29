import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useStacked } from '@/food/useStacked';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type Pause, pausedFor } from './pause';
import { clockText } from './session';

type Props = {
  /**
   * When the session began (ms): the workout's startedAt, or the moment it was opened while nothing is kept yet. Null
   * shows no time (a session left open past the server's close).
   */
  since: number | null;
  /** Finish: the finish itself, or its question while sets are left (the screen's). Null where there is nothing to finish (a workout just discarded). */
  onEnd: (() => void) | null;
  /** The finish is being kept: its button says so and cannot be pressed again. */
  ending?: boolean;
  /** Down: out of the session with the workout left open (the screen's `later`). Null where there is none to leave open. */
  onLeave?: (() => void) | null;
  /** The session's pause (K-972): its time is not the session's, and while paused the time stands still. */
  pause: Pause;
  /** Pause, or Resume while paused: beside the time it stops. Null where there is nothing to pause (a workout just discarded). */
  onPause: (() => void) | null;
  /** The moment the time stands at, not paused: a workout just discarded (K-1493). Null while it runs. */
  stoppedAt?: number | null;
};

/**
 * The session's top bar (ADR-288 §3): the way down on the left (the workout stays open), the session's time in the middle, counting
 * every second from its real start, so it begins at 0:00, belongs to this session only and runs on after a restart, with
 * Pause beside it (K-972), which stops it until Resume; Finish on the right, always in reach. Nothing under the time (K-1207: the day's name and "x of y exercises" are gone).
 */
export function SessionHeader({ since, onEnd, ending = false, onLeave = null, pause, onPause, stoppedAt = null }: Props) {
  const { color } = useTheme();
  const stacked = useStacked();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    // Back in front, the time is now's at once, not the last tick's before the app went away.
    const shown = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      clearInterval(tick);
      shown.remove();
    };
  }, []);
  // Paused or resumed, from this moment at once: a tick up to a second old would set the time back.
  useEffect(() => {
    const at = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(at);
  }, [pause.pausedAt]);
  // Paused, the time is where the pause began; the pauses before it are not the session's.
  const at = pause.pausedAt ?? stoppedAt ?? now;
  const time = since === null ? null : clockText(Math.max(0, Math.floor((at - since - pausedFor(pause, at)) / 1000)));
  const paused = pause.pausedAt !== null;
  const clock =
    time === null ? null : (
      <Text
        testID="session-clock"
        accessibilityLabel={t(paused ? 'workout.clock.pausedLabel' : 'workout.clock.label', { time })}
        style={[styles.clock, { color: color.text }, paused && styles.dim]}>
        {time}
      </Text>
    );
  const pauseButton =
    onPause === null ? null : (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(paused ? 'workout.resumeLabel' : 'workout.pauseLabel')}
        onPress={onPause}
        hitSlop={tokens.space.sm}
        style={({ pressed }) => [styles.control, pressed && styles.dim]}>
        <Icon name={paused ? 'play.fill' : 'pause.fill'} size="small" />
      </Pressable>
    );
  const leave =
    onLeave === null ? null : (
      <Pressable accessibilityRole="button" accessibilityLabel={t('workout.leaveLabel')} onPress={onLeave} hitSlop={tokens.space.sm} style={({ pressed }) => [styles.control, pressed && styles.dim]}>
        <Icon name="chevron.down" />
      </Pressable>
    );
  const finish =
    onEnd === null ? null : (
      <Button label={t(ending ? 'workout.saving' : 'workout.end')} accessibilityLabel={t(ending ? 'workout.saving' : 'workout.endLabel')} size="touch" onPress={onEnd} disabled={ending} busy={ending} />
    );
  return (
    <View testID="session-header" style={styles.bar}>
      <View style={styles.side}>{leave}</View>
      <View style={styles.middle}>
        {clock}
        {pauseButton}
      </View>
      <View testID="session-finish" style={[styles.side, styles.right, stacked && styles.whole]}>{finish}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  side: { flex: 1, alignItems: 'flex-start' },
  // A row: a small button keeps to the start of a column (Button.tsx), so its end is the row's.
  right: { flexDirection: 'row', justifyContent: 'flex-end' },
  // Large text: Finish takes the width of its word, not a third of the bar ("Fini/sh"); the time gives way.
  whole: { flex: 0 },
  middle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center' },
  control: { minHeight: tokens.size.touch, minWidth: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  clock: { ...tokens.face.display, fontSize: tokens.type.decisionTitle, fontVariant: ['tabular-nums'] },
  dim: { opacity: tokens.opacity.dim },
});
