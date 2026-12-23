import { useEffect, useRef, useState } from 'react';
import { type AccessibilityActionEvent, Linking, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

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

/**
 * The one coral arc round the clock (ADR-094 Ek 2; ADR-070 #8: one ring, never rings inside rings): the share of this rest still
 * to go, from the top round to the left, emptying from its far end as it counts. Coral, "how far you came" (ADR-094 §1); gone
 * once the rest is over. A picture: the clock says the time.
 */
function RestArc({ share }: { share: number }) {
  const { color } = useTheme();
  const size = tokens.size.restArc;
  const width = tokens.size.restArcStroke;
  const radius = (size - width) / 2;
  const around = 2 * Math.PI * radius;
  const left = Math.min(1, Math.max(0, share));
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const arc =
    left === 0 ? null : (
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color.progress}
        strokeWidth={width}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${around} ${around}`}
        strokeDashoffset={around * (1 - left)}
        transform={`rotate(90 ${size / 2} ${size / 2}) scale(-1 1) translate(${-size} 0)`}
      />
    );
  return (
    <Svg testID="rest-arc" accessible={false} width={size} height={size} style={StyleSheet.absoluteFill}>
      {arc}
    </Svg>
  );
}

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

/**
 * The rest after a set, counting DOWN to its end (Evre 7 C2; it counted up before), and since K-1207 the one big thing on the screen
 * while it runs: the clock and nothing else of its own. From the low end of the band to aim for (G1 K-49, 2 minutes; or the user's own value, K-1214), with the band (2-3 min) said quietly under the clock. It runs from a
 * timestamp, so it is right again whenever the app comes back to the front. The last seconds are felt, not read: a light tick on each
 * of the last `rest_tick_last_seconds`, a stronger one at zero. Past its end it says so, calmly, in the accent (the clock is what the
 * accent is for), and waits: nothing blames a longer rest. A tap on the minus or plus beside it, or a press and hold on the clock, makes this rest 15 seconds shorter or longer
 * (`onAdjust` moves the timer in the background with it); a minus and a plus beside the clock do the same with a tap; a screen reader swipes it up or down. Ending the rest is the screen's Ready.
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
   * translated). It is the page's main thing, as between sets; it counts and is felt the same; Next is the way past it.
   */
  between?: string;
  /** With `between`: one line over the dock's Next (the move done's card is open to edit a set), not the dial. */
  compact?: boolean;
  /**
   * The rest's sound in reach (K-1444, ADR-243: buried in Settings, it was never found): a speaker beside -15 / +15 turns it on
   * and off, and the first rest of someone who never touched it offers it once, calmly.
   */
  sound?: { on: boolean; offer: boolean; blocked?: boolean; inApp?: boolean; onToggle: (next: boolean) => void; onDecline: () => void };
};

/** The speaker beside the 15 s steps, and the one-time offer under them (K-1444). */
function RestSound({ sound }: { sound: NonNullable<Props['sound']> }) {
  const { color } = useTheme();
  const offer = !sound.offer ? null : (
    <View testID="rest-sound-offer" style={[styles.offer, { backgroundColor: color.surface }]}>
      <Text style={[styles.offerTitle, { color: color.text }]}>{t('workout.rest.offerTitle')}</Text>
      <Text style={[styles.offerBody, { color: color.muted }]}>{t('workout.rest.offerBody')}</Text>
      <View style={styles.pair}>
        <View style={styles.grow}>
          <Button label={t('workout.rest.offerYes')} variant="secondary" size="sm" onSurface onPress={() => sound.onToggle(true)} />
        </View>
        <View style={styles.grow}>
          <Button label={t('workout.rest.offerNo')} variant="secondary" size="sm" onSurface onPress={sound.onDecline} />
        </View>
      </View>
    </View>
  );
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
      {offer}
      {blocked}
    </>
  );
}

export function RestTimer({ since, band, onAdjust, shift, between, compact = false, warn = null, sound }: Props) {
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
  const row = (by: number, key: 'less' | 'more') => (
    <Button
      label={t(`workout.rest.${key}`, { seconds: step })}
      accessibilityLabel={t(`workout.rest.${key}Label`, { seconds: step })}
      variant="secondary"
      onPress={() => adjust(by)}
    />
  );
  // Visible next to the clock (review of K-1207): 15 seconds either way is a tap; the press and hold on the clock stays as the other way.
  const step15 = (by: number, key: 'less' | 'more') => (
    <Button
      label={t(`workout.rest.${key}`, { seconds: step })}
      accessibilityLabel={t(`workout.rest.${key}Label`, { seconds: step })}
      variant="secondary"
      size="touch"
      onPress={() => adjust(by)}
    />
  );
  // The speaker (K-1444): a switch, its state said and shown (filled waves on, a slash off).
  const speaker =
    sound === undefined ? null : (
      <Pressable
        testID="rest-sound"
        accessibilityRole="switch"
        accessibilityLabel={t('workout.rest.soundToggle')}
        accessibilityState={{ checked: sound.on }}
        onPress={() => sound.onToggle(!sound.on)}
        style={[styles.speaker, { backgroundColor: color.surface }]}>
        <Icon name={sound.on ? 'speaker.wave.2.fill' : 'speaker.slash'} tone={sound.on ? 'accent' : 'muted'} />
      </Pressable>
    );
  const soundOffer = sound === undefined ? null : <RestSound sound={sound} />;
  const sheet = !adjusting ? null : (
    <BottomSheet onClose={() => setAdjusting(false)} testID="rest-adjust">
      <Text style={[styles.title, { color: color.text }]}>{t('workout.rest.adjustTitle')}</Text>
      <View style={styles.pair}>
        <View style={styles.grow}>{row(-step, 'less')}</View>
        <View style={styles.grow}>{row(step, 'more')}</View>
      </View>
    </BottomSheet>
  );
  // One quiet line under the clock: the band while it counts, then what the clock has reached (no word of blame, U7).
  const lineText =
    past && band.high !== null
      ? t('workout.rest.past', { high: restText(band.high + change) })
      : over
        ? t('workout.rest.over')
        : band.high !== null
          ? t('workout.rest.suggested', { band: bandText(band.low, band.high) })
          : null;
  const line =
    past && band.high !== null ? (
      <Text style={[styles.label, { color: color.muted }]}>{t('workout.rest.past', { high: restText(band.high + change) })}</Text>
    ) : over ? (
      <Text style={[styles.label, { color: color.muted }]}>{t('workout.rest.over')}</Text>
    ) : band.high !== null ? (
      <Text testID="rest-band" style={[styles.label, { color: color.muted }]}>
        {t('workout.rest.suggested', { band: bandText(band.low, band.high) })}
      </Text>
    ) : null;
  const dial = (
    <View style={styles.dial}>
      <RestArc share={length <= 0 ? 0 : Math.max(0, left) / length} />
      <Text style={[styles.time, { color: over ? color.accent : color.text }]}>{time}</Text>
    </View>
  );
  // The rest between two moves (K-1440, ADR-240): the same dial as between sets, the page's one big thing, titled with the move it is
  // before. The whole of it is the adjustable element (a screen reader swipes it; a press and hold opens the 15 s sheet).
  if (between !== undefined && compact)
    return (
      <Pressable
        testID="rest-between"
        accessibilityRole="adjustable"
        accessibilityLabel={between}
        accessibilityValue={{ text: lineText === null ? time : `${time}, ${lineText}` }}
        accessibilityHint={t('workout.rest.adjustHint')}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={spoken}
        onLongPress={() => setAdjusting(true)}
        delayLongPress={400}
        style={[styles.between, { backgroundColor: color.surface }]}>
        <View style={styles.betweenText}>
          <Text style={[styles.label, { color: color.text }]}>{between}</Text>
          {line}
        </View>
        <Text style={[styles.betweenTime, { color: over ? color.accent : color.text }]}>{time}</Text>
        {sheet}
      </Pressable>
    );
  const head =
    between === undefined ? null : (
      <Pressable
        testID="rest-between"
        accessibilityRole="adjustable"
        accessibilityLabel={between}
        accessibilityValue={{ text: lineText === null ? time : `${time}, ${lineText}` }}
        accessibilityHint={t('workout.rest.adjustHint')}
        accessibilityActions={ACTIONS}
        onAccessibilityAction={spoken}
        onLongPress={() => setAdjusting(true)}
        delayLongPress={400}
        style={styles.dialHead}>
        <Text style={[styles.label, { color: color.text }]}>{between}</Text>
        {dial}
        {line}
        {sheet}
      </Pressable>
    );
  // The steps and the sound beside the adjustable clock, not inside it, so a screen reader reaches each of them (K-1444).
  if (between !== undefined)
    return (
      <View style={styles.rest}>
        {head}
        <View testID="rest-steps" style={styles.line}>
          {step15(-step, 'less')}
          {step15(step, 'more')}
          {speaker}
        </View>
        {soundOffer}
      </View>
    );
  return (
    <View testID="rest" accessibilityRole="timer" style={styles.rest}>
      <View style={styles.dial}>
        <RestArc share={length <= 0 ? 0 : Math.max(0, left) / length} />
        <Pressable
          testID="rest-clock"
          accessibilityRole="adjustable"
          accessibilityLabel={t('workout.rest.label')}
          accessibilityValue={{ text: time }}
          accessibilityHint={t('workout.rest.adjustHint')}
          accessibilityActions={ACTIONS}
          onAccessibilityAction={spoken}
          onLongPress={() => setAdjusting(true)}
          delayLongPress={400}>
          <Text style={[styles.time, { color: over ? color.accent : color.text }]}>
            {time}
          </Text>
        </Pressable>
      </View>
      {line}
      {/* One centred row under the clock, never over its digits (simulator check of K-1207). */}
      <View testID="rest-steps" style={styles.line}>
        {step15(-step, 'less')}
        {step15(step, 'more')}
        {speaker}
      </View>
      {soundOffer}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  // Tight under the steps: the next weight and a line of the wall fit above the dock on one screen (K-1560).
  rest: { alignItems: 'center', gap: tokens.space.sm, paddingTop: tokens.space.lg, paddingBottom: tokens.space.sm },
  // The dial of the rest between two moves sits in `rest` with its steps: the room round it is that one's, not its own again.
  dialHead: { alignItems: 'center', gap: tokens.space.sm },
  dial: { width: tokens.size.restArc, height: tokens.size.restArc, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: tokens.space.md },
  time: { flexShrink: 1, ...tokens.face.display, fontSize: tokens.type.restClock, fontVariant: ['tabular-nums'], textAlign: 'center' },
  label: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  title: { fontSize: tokens.type.heading, fontWeight: tokens.weight.bold },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  grow: { flex: 1 },
  speaker: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.radius.button, alignItems: 'center', justifyContent: 'center' },
  offer: { alignSelf: 'stretch', gap: tokens.space.xs, padding: tokens.space.md, borderRadius: tokens.radius.card },
  offerTitle: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  offerBody: { fontSize: tokens.type.bodySmall },
  between: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.sm, borderRadius: tokens.radius.card },
  betweenText: { flex: 1, gap: tokens.space.xs },
  betweenTime: { ...tokens.face.displayBold, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
});
