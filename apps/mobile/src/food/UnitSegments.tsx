import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Unit = {
  value: string;
  /** On the segment, already translated. */
  label: string;
  /** What a screen reader says ("Rice in g"). */
  spoken: string;
};

type Props = {
  units: readonly Unit[];
  value: string;
  onChange: (value: string) => void;
  testID?: string;
};

/**
 * The units of one food as blocks (ADR-288): the chosen one inverted, as the set to do now is, so it never looks like the orange button
 * under it. A food can have more units than `Segmented` takes (each serving it names, then grams), so they wrap. Each is a full touch
 * target and a button that says whether it is selected.
 */
export function UnitSegments({ units, value, onChange, testID }: Props) {
  const { color } = useTheme();
  return (
    <View testID={testID} style={styles.row}>
      {units.map((unit) => {
        const selected = unit.value === value;
        return (
          <Pressable
            key={unit.value}
            accessibilityRole="button"
            accessibilityLabel={unit.spoken}
            accessibilityState={{ selected }}
            onPress={() => onChange(unit.value)}
            style={[styles.segment, { backgroundColor: selected ? color.text : color.raise }]}>
            <Text style={[styles.label, { color: selected ? color.background : color.text }]}>{unit.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  segment: { flexGrow: 1, minHeight: tokens.size.touch, justifyContent: 'center', paddingHorizontal: tokens.space.md, borderRadius: tokens.radius.chip },
  label: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold, textAlign: 'center' },
});
