import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { decimalMark } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Props = {
  /** The box's name, said with minus and plus ("Weight (kg)"). */
  label: string;
  /** Whether the number takes a decimal mark; reps do not. */
  decimals: boolean;
  onKey: (key: string) => void;
  /** One step down or up; null where a tap would not move it. */
  less: (() => void) | null;
  more: (() => void) | null;
  /** What Next does here: on to the reps, or the set saved. */
  next: string;
  nextDisabled: boolean;
  onNext: () => void;
  onClose: () => void;
};

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/**
 * The workout's own number pad (K-1585), over the foot of the page: big keys for a thumb, a step down and up beside them, and Next from
 * the weight to the reps to the set saved. The phone's keyboard has no such key and hides the row being typed.
 */
export function Keypad({ label, decimals, onKey, less, more, next, nextDisabled, onNext, onClose }: Props) {
  const { color } = useTheme();
  const mark = decimalMark();
  const fill = { backgroundColor: color.raise };
  const key = (value: string) => (
    <Pressable key={value} accessibilityRole="keyboardkey" accessibilityLabel={value} onPress={() => onKey(value)} style={({ pressed }) => [styles.key, fill, pressed && styles.dim]}>
      <Text maxFontSizeMultiplier={1} style={[styles.digit, { color: color.text }]}>
        {value}
      </Text>
    </Pressable>
  );
  const step = (direction: 'decrease' | 'increase', onPress: (() => void) | null) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(`stepper.${direction}`, { label })}
      accessibilityState={{ disabled: onPress === null }}
      disabled={onPress === null}
      onPress={() => onPress?.()}
      style={({ pressed }) => [styles.key, fill, (pressed || onPress === null) && styles.dim]}>
      <Icon name={direction === 'increase' ? 'plus' : 'minus'} />
    </Pressable>
  );
  return (
    <View testID="keypad" style={[styles.pad, { backgroundColor: color.surface, borderTopColor: color.line }]}>
      <View style={styles.keys}>
        {ROWS.map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map(key)}
          </View>
        ))}
        <View style={styles.row}>
          {decimals ? key(mark) : <View style={styles.key} />}
          {key('0')}
          <Pressable accessibilityRole="keyboardkey" accessibilityLabel={t('workout.pad.delete')} onPress={() => onKey('delete')} style={({ pressed }) => [styles.key, pressed && styles.dim]}>
            <Icon name="delete.left" />
          </Pressable>
        </View>
      </View>
      <View style={styles.side}>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('workout.pad.close')} onPress={onClose} style={({ pressed }) => [styles.key, pressed && styles.dim]}>
            <Icon name="keyboard.chevron.compact.down" />
          </Pressable>
        </View>
        <View style={styles.row}>
          {step('decrease', less)}
          {step('increase', more)}
        </View>
        <Pressable
          testID="keypad-next"
          accessibilityRole="button"
          accessibilityLabel={next}
          accessibilityState={{ disabled: nextDisabled }}
          disabled={nextDisabled}
          onPress={onNext}
          style={({ pressed }) => [styles.next, { backgroundColor: color.cta }, (pressed || nextDisabled) && styles.dim]}>
          <Text numberOfLines={2} style={[styles.nextText, { color: color.onCta }]}>
            {next}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', gap: tokens.space.sm, padding: tokens.space.sm, borderTopWidth: tokens.border.hairline },
  keys: { flex: 3, gap: tokens.space.xs },
  side: { flex: 2, gap: tokens.space.xs },
  row: { flexDirection: 'row', gap: tokens.space.xs },
  key: { flexGrow: 1, flexBasis: 0, height: tokens.size.padKey, borderRadius: tokens.radius.button, alignItems: 'center', justifyContent: 'center' },
  digit: { ...tokens.face.displayBold, fontSize: tokens.type.heading },
  next: { flex: 1, borderRadius: tokens.radius.button, alignItems: 'center', justifyContent: 'center', paddingHorizontal: tokens.space.sm },
  nextText: { fontSize: tokens.type.button, fontWeight: tokens.weight.bold, textAlign: 'center' },
  dim: { opacity: tokens.opacity.dim },
});
