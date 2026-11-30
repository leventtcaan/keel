import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Weekday = components['schemas']['Weekday'];

const DAYS: readonly Weekday[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

type Props = {
  /** The chosen days: one for a day's weekday or the check-in day, more where more can be chosen. */
  selected: readonly Weekday[];
  /** Days shown but not to be had (another training day has it). */
  unavailable?: readonly Weekday[];
  onPress: (day: Weekday) => void;
};

/**
 * The week's seven days as one row (ADR-111 #3: the chips were weak and Sunday fell to a second line): seven equal
 * cells on one line at any width and text size, each a full touch target. The chosen one has the selection's soft petrol
 * ground, a ring and a dot, so it is told by its shape as well as its colour; never the solid petrol of the screen's one
 * primary button (ADR-094 §1). A screen reader hears the day's full name and whether it is chosen.
 */
export function WeekdayRow({ selected, unavailable = [], onPress }: Props) {
  const { color } = useTheme();
  // Larger Text: the text grows and is never cut (accessibility.test.ts), so past the size at which "Wed" still fits a cell
  // the day is its letter, as the week's strip on This week writes it; a screen reader says the full name either way.
  const letters = useWindowDimensions().fontScale >= LETTERS_FROM_SCALE;
  return (
    <View testID="weekday-row" style={styles.row}>
      {DAYS.map((day) => {
        const on = selected.includes(day);
        const off = !on && unavailable.includes(day);
        const ground = on
          ? { backgroundColor: color.accentSoft, borderColor: color.accent, borderWidth: tokens.border.selected }
          : { backgroundColor: color.surface, borderColor: color.edge, borderWidth: tokens.border.hairline };
        const dot = on ? <View testID="weekday-dot" style={[styles.dot, { backgroundColor: color.accent }]} /> : <View style={styles.dot} />;
        return (
          <Pressable
            key={day}
            accessibilityRole="button"
            accessibilityLabel={t(`programEditor.weekdayName.${day}`)}
            accessibilityState={{ selected: on, disabled: off }}
            disabled={off}
            onPress={() => onPress(day)}
            style={({ pressed }) => [styles.cell, ground, off && styles.off, pressed && styles.dim]}>
            <Text style={[styles.label, on ? styles.chosen : null, { color: on ? color.accent : off ? color.muted : color.text }]}>
              {t(letters ? `thisWeek.strip.letter.${day}` : `programEditor.weekdayShort.${day}`)}
            </Text>
            {dot}
          </Pressable>
        );
      })}
    </View>
  );
}

const DOT = tokens.space.xs + tokens.border.selected;
/** The text size (iOS Larger Text) from which three letters no longer fit a seventh of a phone's width. */
const LETTERS_FROM_SCALE = 1.35;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'nowrap', gap: tokens.space.xs, alignSelf: 'stretch' },
  cell: {
    flex: 1,
    minWidth: tokens.size.touch,
    minHeight: tokens.size.touch,
    borderRadius: tokens.radius.chip,
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space.xs,
    paddingVertical: tokens.space.xs,
  },
  label: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
  chosen: { fontWeight: tokens.weight.bold },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  off: { opacity: tokens.opacity.dim },
  dim: { opacity: tokens.opacity.dim },
});
