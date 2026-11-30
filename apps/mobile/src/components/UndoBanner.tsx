import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { announce } from '@/components/ProblemText';
import { t } from '@/copy';
import { InverseSurface, useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { workoutParams } from '@/train/params';

type Props = {
  /** The first word, "Saved" unless the screen says otherwise ("Deleted"). Already translated. */
  lead?: string;
  /** What was saved, one short line after "Saved" ("72.5 kg"). Already translated. */
  detail?: string;
  /** The person tapped Undo. Absent when the thing cannot be taken back (a rebuilt program): the band says it and goes, with no Undo. */
  onUndo?: () => void;
  /** The banner is done, by Undo or by time: the screen stops showing it. */
  onDismiss: () => void;
  /** How long it stays; the parameter `undo_banner_ms` when not given. */
  durationMs?: number;
  /** Lift it above something at the bottom (the tab bar), in points from the bottom edge. */
  bottomOffset?: number;
  /**
   * In the flow of its screen instead of over it (a sheet that stays open after a save, Evre 7 A): it stands in its column, above the dock,
   * so it lifts with the keyboard and never covers a button.
   */
  inline?: boolean;
};

/**
 * After a save (a weigh-in, cardio, a meal, a set), the one confirmation of the app: a band at the bottom, "Saved · Undo",
 * that goes by itself (ADR-070 Ek 2 #6). The screen shows it by rendering it and stops on `onDismiss`; a new save is a new
 * banner (give it a new `key`). It is the inverse surface, as the decision block is, so it reads on any page.
 */
export function UndoBanner({ lead, detail, onUndo, onDismiss, durationMs = workoutParams.undoBannerMs, bottomOffset = tokens.space.xl, inline = false }: Props) {
  const { color } = useTheme();
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(true);
  const [fade] = useState(() => new Animated.Value(0));
  // The latest callback, without restarting the timer when the screen re-renders.
  const dismissed = useRef(onDismiss);
  useEffect(() => {
    dismissed.current = onDismiss;
  });

  useEffect(() => {
    // With no Undo the line is said as it stands: "Undo is available" would be false.
    if (onUndo === undefined) announce([lead, detail].filter((word) => word !== undefined).join(t('undoBanner.join')));
    else if (detail === undefined) announce(t('undoBanner.announceBare'));
    else announce(lead === undefined ? t('undoBanner.announce', { detail }) : t('undoBanner.announceLead', { lead, detail }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said when the words change, not when Undo's closure does
  }, [lead, detail]);

  // The time is up: the banner goes. A tap on Undo ends it first (`shown` false), which clears the timer: nothing is dismissed twice.
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => {
      setShown(false);
      dismissed.current();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [durationMs, shown]);

  // Reduce Motion: it is there whole at once, not faded in (the style below).
  useEffect(() => {
    if (reduce) return undefined;
    const coming = Animated.timing(fade, { toValue: 1, duration: tokens.motion.bannerMs, useNativeDriver: true });
    coming.start();
    return () => coming.stop();
  }, [reduce, fade]);

  if (!shown) return null;
  // Built outside the JSX children (the raw-text guard reads them).
  const undoButton = onUndo === undefined ? null : <Button label={t('undoBanner.undo')} variant="text" onPress={undo} />;
  function undo() {
    setShown(false);
    onUndo?.();
    onDismiss();
  }
  return (
    <Animated.View
      testID="undo-banner"
      style={[styles.band, inline ? styles.inline : { bottom: bottomOffset }, { backgroundColor: color.surface, borderColor: color.line, opacity: reduce ? 1 : fade }]}>
      <InverseSurface>
        <BannerWords lead={lead} detail={detail} />
        {undoButton}
      </InverseSurface>
    </Animated.View>
  );
}

/** Inside the inverse surface: the block's own text colours. */
function BannerWords({ lead, detail }: { lead?: string; detail?: string }) {
  const { color } = useTheme();
  return (
    <View style={styles.words}>
      <Text style={[styles.saved, { color: color.text }]}>{lead ?? t('undoBanner.saved')}</Text>
      {detail !== undefined && <Text style={[styles.detail, { color: color.textSecondary }]}>{detail}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    left: tokens.space.lg,
    right: tokens.space.lg,
    minHeight: tokens.size.banner,
    borderRadius: tokens.radius.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.space.sm,
    paddingLeft: tokens.space.lg,
    paddingRight: tokens.space.xs,
    // A sand band over the content needs its edge: on a sand card it would otherwise melt into it (ADR-094 §3).
    borderWidth: tokens.border.hairline,
  },
  inline: { position: 'relative', left: 0, right: 0, marginHorizontal: tokens.space.lg, marginBottom: tokens.space.sm },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: tokens.space.sm },
  saved: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  detail: { fontSize: tokens.type.bodySmall },
});
