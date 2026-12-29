import { useEffect, useRef, useState } from 'react';
import { type AccessibilityActionEvent, Linking, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { haptics } from './haptics';
import { workoutParams } from './params';
import type { RestBand } from './restBand';
import { bandText, restText } from './session';

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

/**
 * The rest after a set, counting DOWN to its end (Evre 7 C2), as a bar at the foot of the workout (ADR-288 §3, K-1585): 15 seconds
 * shorter, the clock, 15 seconds longer, Skip, under a line that empties as it counts. The page over it is not taken: it scrolls, a
 * set can be corrected or logged while it runs. From the low end of the band to aim for (G1 K-49, 2 minutes; or the user's own value,
 * K-1214). It runs from a timestamp, so it is right again whenever the app comes back to the front. The last seconds are felt, not
 * read: a light tick on each of the last `rest_tick_last_seconds`, a stronger one at zero. Past its end it says so, calmly, in the
 * accent, and waits: nothing blames a longer rest. The clock tapped, or pressed and held, opens what the bar has no room for: the band
 * suggested and the rest's sound; a screen reader swipes it up or down.
 */
type Props = {
  since: number;
  band: RestBand;
  onAdjust?: (seconds: number) => void;
  /** With the rest's sound on (K-1371): the second before the end felt with the first tone; null or left out, none. */
  warn?: number | null;
  /** The change already made to this rest, when the screen keeps it (the rest outlives the timer drawn for it); the timer's own otherwise. */
  shift?: number;
  /**
   * The rest between two moves (K-1370, ADR-170; K-1440, ADR-240): the dial with a title, the move it is before (already
   * translated), written over the clock. It counts and is felt the same; Next, under the bar, is the way past it.
   */
  between?: string;
  /** Skip, the rest's end: its spoken label names the set that comes ("Skip rest, ready for set 2"). None between two moves (Next). */
  skip?: { label: string; onPress: () => void };
  /**
   * The rest's sound in reach (K-1444, ADR-243: buried in Settings, it was never found): a tap on the clock, a switch turns it on
   * and off, and the first rest of someone who never touched it offers it once, calmly.
   */
  sound?: { on: boolean; offer: boolean; blocked?: boolean; inApp?: boolean; onToggle: (next: boolean) => void; onDecline: () => void };
};

/** The one-time offer of the sound, over the bar (K-1444). */
function SoundOffer({ sound }: { sound: NonNullable<Props['sound']> }) {
  const { color } = useTheme();
  return (
    <View testID="rest-sound-offer" style={[styles.offer, { backgroundColor: color.surface }]}>
      <Text style={[styles.offerTitle, { color: color.text }]}>{t('workout.rest.offerTitle')}</Text>
      <Text style={[styles.offerBody, { color: color.muted }]}>{t('workout.rest.offerBody')}</Text>
      <View style={styles.pair}>
        <Button label={t('workout.rest.offerYes')} variant="secondary" size="sm" onSurface onPress={() => sound.onToggle(true)} />
        <Button label={t('workout.rest.offerNo')} variant="secondary" size="sm" onSurface onPress={sound.onDecline} />
      </View>
    </View>
  );
}

/** The sound's switch, on the clock's sheet, its state said and shown (filled waves on, a slash off). */
function SoundSwitch({ sound }: { sound: NonNullable<Props['sound']> }) {
  const { color } = useTheme();
  // On, but iOS keeps the tones from playing: said under the speaker, with the way to allow them (as Settings › Rest says it).
  const blocked = sound.blocked !== true ? null : (
    <View testID="rest-sound-blocked" style={[styles.offer, { backgroundColor: color.surface }]}>
      {/* The app plays them itself with the screen on (K-1449): only the locked phone is without them. */}
      <Text style={[styles.offerBody, { color: color.text }]}>{t(sound.inApp === true ? 'settings.rest.soundBlockedLocked' : 'settings.rest.soundBlocked')}</Text>
      <Button label={t('settings.rest.soundOpenSettings')} variant="secondary" size="sm" onSurface onPress={() => void Linking.openSettings()} />
    </View>
  );
  return (
    <>
      <Pressable
        testID="rest-sound"
        accessibilityRole="switch"
        accessibilityLabel={t('workout.rest.soundToggle')}
        accessibilityState={{ checked: sound.on }}
        onPress={() => sound.onToggle(!sound.on)}
        style={[styles.speaker, { backgroundColor: color.surface }]}>
        <Text style={[styles.label, styles.grow, { color: color.text }]}>{t('workout.rest.soundToggle')}</Text>
        <Icon name={sound.on ? 'speaker.wave.2.fill' : 'speaker.slash'} tone={sound.on ? 'accent' : 'muted'} />
      </Pressable>
      {blocked}
    </>
  );
}

export function RestTimer({ since, band, onAdjust, shift, between, skip, warn = null, sound }: Props) {
  const { color } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  // The change the user made to this rest, in seconds: a new rest starts from the band again.
  const [adjusted, setAdjusted] = useState<{ since: number; seconds: number }>({ since, seconds: 0 });
  const [adjusting, setAdjusting] = useState(false);
  const change = shift ?? (adjusted.since === since ? adjusted.seconds : 0);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  const elapsed = Math.floor((now - since) / 1000);
  const length = band.low + change;
  const left = length - elapsed;
  const over = left <= 0;
  // Past the band's upper end (a fixed value has none): said once, plainly. The 15 s changes move the rest's own length and where "past" starts; "Suggested" is the engine's band and never moves (K-1523).
  const past = band.high !== null && elapsed >= band.high + change;
  const step = workoutParams.restAdjustSeconds;
  // The last seconds, once each: the clock is read once a second, and a second already felt is not felt again.
  const felt = useRef<number | null>(null);
  useEffect(() => {
    if (felt.current === left) return;
    felt.current = left;
    // The tones are the rest's own, played by the session screen whether or not this timer is drawn (K-1449, useRestTones).
    if (left === 0) haptics.restEnd();
    else if (warn !== null && left === warn) haptics.restWarn();
    else if (left > 0 && left <= workoutParams.restTickLastSeconds) haptics.restTick();
  }, [left]);
  const adjust = (by: number) => {
    setAdjusted({ since, seconds: change + by });
    onAdjust?.(change + by);
  };
  const time = restText(Math.max(0, left));
  const spoken = ({ nativeEvent: { actionName } }: AccessibilityActionEvent) => {
    if (actionName === 'increment') adjust(step);
    else if (actionName === 'decrement') adjust(-step);
  };
  const step15 = (by: number, key: 'less' | 'more') => (
    <Button
      label={t(`workout.rest.${key}`, { seconds: step })}
      accessibilityLabel={t(`workout.rest.${key}Label`, { seconds: step })}
      variant="secondary"
      onPress={() => adjust(by)}
    />
  );
  // What the clock has reached (no word of blame, U7); while it counts, the band is on the clock's sheet.
  const reached = past && band.high !== null ? t('workout.rest.past', { high: restText(band.high + change) }) : over ? t('workout.rest.over') : null;
  const suggested = band.high === null ? null : t('workout.rest.suggested', { band: bandText(band.low, band.high) });
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const titleLine = between === undefined ? null : <Text style={[styles.note, { color: color.text }]}>{between}</Text>;
  const reachedLine = reached === null ? null : <Text style={[styles.note, { color: color.muted }]}>{reached}</Text>;
  const bandLine =
    suggested === null ? null : (
      <Text testID="rest-band" style={[styles.label, { color: color.muted }]}>
        {suggested}
      </Text>
    );
  const switchRow = sound === undefined ? null : <SoundSwitch sound={sound} />;
  const offer = sound?.offer === true ? <SoundOffer sound={sound} /> : null;
  const said = [time, reached ?? suggested].filter((part) => part !== null).join(', ');
  const skipButton = skip === undefined ? null : <Button label={t('workout.rest.end')} accessibilityLabel={skip.label} onPress={skip.onPress} />;
  const sheet = !adjusting ? null : (
    <BottomSheet onClose={() => setAdjusting(false)} testID="rest-adjust">
      <Text style={[styles.title, { color: color.text }]}>{t('workout.rest.adjustTitle')}</Text>
      {bandLine}
      <View style={styles.pair}>
        <View style={styles.grow}>{step15(-step, 'less')}</View>
        <View style={styles.grow}>{step15(step, 'more')}</View>
      </View>
      {switchRow}
    </BottomSheet>
  );
  const share = length <= 0 ? 0 : Math.min(1, Math.max(0, left) / length);
  return (
    <View testID={between === undefined ? 'rest' : 'rest-between'} style={styles.rest}>
      <View testID="rest-track" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.track, { backgroundColor: color.track }]}>
        <View testID="rest-left" style={[styles.left, { width: `${share * 100}%`, backgroundColor: color.progress }]} />
      </View>
      {offer}
      {titleLine}
      <View testID="rest-steps" style={styles.bar}>
        {step15(-step, 'less')}
        <Pressable
          testID="rest-clock"
          accessibilityRole="adjustable"
          accessibilityLabel={between ?? t('workout.rest.label')}
          accessibilityValue={{ text: said }}
          accessibilityHint={t('workout.rest.adjustHint')}
          accessibilityActions={ACTIONS}
          onAccessibilityAction={spoken}
          onPress={() => setAdjusting(true)}
          onLongPress={() => setAdjusting(true)}
          delayLongPress={400}
          style={styles.clock}>
          <Text style={[styles.time, time.length > tokens.size.setNumberFitChars && styles.timeLong, { color: over ? color.accent : color.text }]}>
            {time}
          </Text>
        </Pressable>
        {step15(step, 'more')}
        {skipButton}
      </View>
      {reachedLine}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  rest: { gap: tokens.space.sm },
  track: { height: tokens.size.track, borderRadius: tokens.radius.track, overflow: 'hidden' },
  left: { height: tokens.size.track },
  // At a larger text size the buttons wrap under the clock instead of squeezing it.
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm },
  clock: { flex: 1, minWidth: tokens.size.restClockMin, minHeight: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  time: { ...tokens.face.display, fontSize: tokens.type.restBarClock, fontVariant: ['tabular-nums'], textAlign: 'center' },
  timeLong: { fontSize: tokens.type.setNumber },
  note: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold, textAlign: 'center' },
  label: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  title: { fontSize: tokens.type.heading, fontWeight: tokens.weight.bold },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  grow: { flex: 1 },
  speaker: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md, minHeight: tokens.size.touch, paddingHorizontal: tokens.space.md, borderRadius: tokens.radius.button },
  offer: { alignSelf: 'stretch', gap: tokens.space.xs, padding: tokens.space.md, borderRadius: tokens.radius.card },
  offerTitle: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  offerBody: { fontSize: tokens.type.bodySmall },
});
