import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Signals = components['schemas']['ProgressSignals'];
type State = Signals['signals'][number]['state'];

const MARK: Record<State, 'checkmark.circle.fill' | 'circle' | 'minus.circle'> = {
  ON_TRACK: 'checkmark.circle.fill',
  NOT_YET: 'circle',
  UNKNOWN: 'minus.circle',
};

/**
 * Progress at a glance (K-1454, ADR-253): "3 of 4 signals on track", the server's count, and each signal in one line with its mark: on
 * track, not yet (never red, U7), or nothing to read yet (not counted). No score out of ten. Under it the way to the details (strength
 * and the muscle map), shut at first.
 */
export function SignalsCard({ signals, open, onToggle }: { signals: Signals; open: boolean; onToggle: () => void }) {
  const { color } = useTheme();
  const title =
    signals.counted === 0
      ? t('progress.signals.none')
      : t(signals.counted === signals.signals.length ? 'progress.signals.title' : 'progress.signals.titleOf', {
          onTrack: signals.onTrack,
          counted: signals.counted,
          all: signals.signals.length,
        });
  const rows = signals.signals.map((signal) => {
    const tint = signal.state === 'ON_TRACK' ? color.accent : color.muted;
    const words = t(`progress.signals.${signal.kind}.${signal.state}`);
    return (
      <View key={signal.kind} testID={`signal-${signal.kind}`} style={styles.row} accessible accessibilityLabel={`${t(`progress.signals.${signal.kind}.name`)}: ${words}`}>
        <SymbolView name={MARK[signal.state]} size={tokens.type.body} tintColor={tint} />
        <View style={styles.grow}>
          <Text style={[styles.name, { color: color.text }]}>{t(`progress.signals.${signal.kind}.name`)}</Text>
          <Text style={[styles.words, { color: color.textSecondary }]}>{words}</Text>
        </View>
      </View>
    );
  });
  const toggleLabel = t(open ? 'progress.signals.hide' : 'progress.signals.details');
  return (
    <Card testID="signals">
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {title}
      </Text>
      {rows}
      <Pressable
        testID="signals-details"
        accessibilityRole="button"
        // Named here: without it iOS adds the chevron's own English name ("go down") to the words.
        accessibilityLabel={toggleLabel}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [styles.more, pressed && styles.dim]}>
        <Text style={[styles.moreText, styles.shrink, { color: color.accent }]}>{toggleLabel}</Text>
        <SymbolView name={open ? 'chevron.up' : 'chevron.down'} size={tokens.type.bodySmall} tintColor={color.accent} />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: tokens.space.sm, paddingTop: tokens.space.sm },
  grow: { flex: 1 },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  words: { fontSize: tokens.type.bodySmall },
  more: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, minHeight: tokens.size.touch },
  moreText: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  // The largest text sizes: the label wraps, the chevron keeps its place inside the touch target.
  shrink: { flexShrink: 1 },
  dim: { opacity: tokens.opacity.dim },
});
