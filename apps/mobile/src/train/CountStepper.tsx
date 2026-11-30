/**
 * A count stepped one at a time (the program editor's sets and reps, K-968; the add-a-move card, K-1382): a button each way,
 * off where a step would not change it, and the value adjustable for VoiceOver.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

export type CountStepperProps = { label: string; value: string; less: boolean; more: boolean; onStep: (by: number) => void };

/** A value stepped one at a time: a button each way (off where it would not change), and the value adjustable for VoiceOver. */
export function CountStepper({ label, value, less, more, onStep }: CountStepperProps) {
  const { color } = useTheme();
  const button = (by: number, key: 'less' | 'more', on: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`programEditor.${key}Label`, { what: label })}
      accessibilityState={{ disabled: !on }}
      disabled={!on}
      onPress={() => onStep(by)}
      hitSlop={tokens.space.xs}
      style={[styles.stepButton, !on && styles.dim]}>
      <Text style={[styles.name, { color: color.text }]}>{t(`programEditor.${key}`)}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.steps, { backgroundColor: color.surface }]}>
      {button(-1, 'less', less)}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const by = event.nativeEvent.actionName === 'increment' ? 1 : -1;
          if (by > 0 ? more : less) onStep(by);
        }}>
        <Text style={[styles.name, { color: color.text }]}>{value}</Text>
      </View>
      {button(1, 'more', more)}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: tokens.radius.button },
  stepButton: { minWidth: tokens.size.touch, minHeight: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: tokens.opacity.dim },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold, flexShrink: 1 },
});
