import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { connectHealthJit } from '@/health/justInTime';
import type { MotionAccess } from '@/health/phoneSteps';
import { type StepsWay, stepsWay } from '@/health/stepsAccess';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = { onCounted: () => void };

/**
 * The way to count steps, under the tile that says "Not counted" (ADR-271, the ADR-221 pattern: why, then Continue, then iOS's
 * sheet; refused, one tap to iOS Settings). The call's steps part reads them, so the line says that and no more. Apple Health
 * first (its sheet, then the consent to it, as Settings records it), else the iPhone's own counter (Motion & Fitness). Back from
 * iOS Settings, it reads again. Nothing when there is nothing to offer; never asked by itself, the person taps.
 */
export function StepsCall({ onCounted }: Props) {
  const services = useAppServices();
  const { api, health, consents, healthAsk } = services;
  // A build or a test without the counter's access reads as nothing to offer.
  const motion = services.motion as MotionAccess | undefined;
  const { color } = useTheme();
  const [way, setWay] = useState<StepsWay>(null);
  const [problem, setProblem] = useState<string | null>(null);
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

  // Back from iOS Settings: Motion & Fitness may be on now.
  useEffect(() => {
    if (way !== 'motionOff') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void read().then((next) => {
        setWay(next);
        if (next === null) onCounted();
      });
    });
    return () => sub.remove();
  }, [way, read, onCounted]);

  if (way === null) return null;

  const go = async () => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (way === 'health') {
        const how = await connectHealthJit({ api, health, consents, healthAsk });
        if (how === 'connected') onCounted();
        else setProblem(t(how === 'sheetFailed' ? 'health.jit.sheetFailed' : 'health.jit.failed'));
        setWay(await read());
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

  const problemText = problem === null ? null : <Text style={[styles.small, { color: color.textSecondary }]}>{problem}</Text>;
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
      {problemText}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: tokens.space.sm, borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.sm },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: '55%' },
  small: { fontSize: tokens.type.bodySmall },
});
