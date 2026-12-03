import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import type { MotionAccess } from '@/health/phoneSteps';
import { type StepsWay, stepsWay } from '@/health/stepsAccess';
import { useAppServices } from '@/services/ServicesProvider';
import { openDetail } from '@/settings/detail';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { onCounted: () => void };

/**
 * The way to count steps, under the tile that says "Not counted" (ADR-271, the ADR-221 pattern: why, then Continue, then iOS's
 * sheet; refused, one tap to iOS Settings). The call's steps part reads them, so the line says that and no more. Apple Health
 * first: Continue opens its consent page (what it reads, steps and weight, and the text agreed to, then Apple's sheet; ADR-083 §4),
 * never a consent recorded from this line. Else the iPhone's own counter (Motion & Fitness), asked here only. The screen mounts it
 * afresh with each read of the week (a return from Settings or from iOS Settings), so the way is read again then, once.
 */
export function StepsCall({ onCounted }: Props) {
  const services = useAppServices();
  const { health, consents } = services;
  // A build or a test without the counter's access reads as nothing to offer.
  const motion = services.motion as MotionAccess | undefined;
  const { color } = useTheme();
  const [way, setWay] = useState<StepsWay>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  const read = useCallback(
    () => (motion === undefined ? Promise.resolve<StepsWay>(null) : stepsWay({ health, consents, motion }).catch((): StepsWay => null)),
    [health, consents, motion],
  );

  useEffect(() => {
    let live = true;
    void read().then((next) => live && setWay(next));
    return () => {
      live = false;
    };
  }, [read]);

  if (way === null) return null;

  const go = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      if (way === 'health') {
        openDetail('apple');
      } else if (way === 'motion' && motion !== undefined) {
        const state = await motion.ask();
        if (state === 'granted') onCounted();
        setWay(await read());
      } else {
        await Linking.openSettings();
      }
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <View testID="steps-call" style={[styles.line, { borderTopColor: color.line }]}>
      <Text style={[styles.small, styles.grow, { color: color.textSecondary }]}>{t(`thisWeek.stepsCall.${way}`)}</Text>
      <Button
        label={t(way === 'motionOff' ? 'thisWeek.stepsCall.settings' : 'thisWeek.stepsCall.continue')}
        variant="secondary"
        size="sm"
        onSurface
        busy={busy}
        onPress={() => void go()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm, borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: '55%' },
  small: { fontSize: tokens.type.bodySmall },
});
