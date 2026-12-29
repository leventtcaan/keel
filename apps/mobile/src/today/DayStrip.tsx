import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import type { StripDay } from './week';

/** What VoiceOver says of a day: its name, then each mark it has ("Monday, trained, today"). */
function spoken(day: StripDay): string {
  const marks = [day.trained && 'trained', day.logged && 'logged', day.planned && 'planned', day.today && 'today'].filter((mark): mark is string => mark !== false);
  return marks.reduce((text, mark) => t('thisWeek.strip.mark', { text, mark: t(`thisWeek.strip.${mark}`) }), t(`onboarding.schedule.dayName.${day.weekday}`));
}

/**
 * Monday to Sunday over Today (ADR-286, ADR-288): a day trained is filled with a tick, today has an outline, any other is its number. A day
 * without a workout is only a day, never a missed one (U7). A tap opens the day.
 */
export function DayStrip({ days, onDay }: { days: StripDay[]; onDay: (day: StripDay) => void }) {
  const { color } = useTheme();
  const tick = <SymbolView testID="tick" name="checkmark" size={tokens.type.body} tintColor={color.onCta} weight="bold" />;
  return (
    <View testID="week-strip" accessibilityLabel={t('thisWeek.strip.label')} style={styles.week}>
      {days.map((day) => {
        const number = String(Number(day.date.slice(-2)));
        const inside = day.trained ? tick : <Text style={[styles.number, { color: color.text }]}>{number}</Text>;
        return (
          <Pressable key={day.date} testID={`day-${day.date}`} accessibilityRole="button" accessibilityLabel={spoken(day)} onPress={() => onDay(day)} style={styles.day}>
            <Text style={[styles.letter, day.today && styles.now, { color: day.today ? color.text : color.muted }]}>{t(`thisWeek.strip.letter.${day.weekday}`)}</Text>
            <View
              testID={`mark-${day.date}`}
              style={[styles.box, { backgroundColor: day.trained ? color.cta : color.surface, borderColor: day.today ? color.text : day.trained ? color.cta : color.surface }]}>
              {inside}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: tokens.space.xs },
  day: { flex: 1, gap: tokens.space.xs },
  letter: { fontSize: tokens.type.label, textAlign: 'center' },
  now: { fontWeight: tokens.weight.bold },
  box: { minHeight: tokens.size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: tokens.radius.option, borderWidth: tokens.border.outline },
  number: { ...tokens.face.displaySemiBold, fontSize: tokens.type.body, fontVariant: ['tabular-nums'] },
});
