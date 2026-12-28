import { Text } from '@/components/Text';
import { formatDate } from '@/copy/format';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { dayLabel, stripDays } from './dayLabel';
import { foodParams } from './params';

type Props = {
  /** The day shown (YYYY-MM-DD). */
  day: string;
  today: string;
  /** Days with at least one meal logged: a dot under each. */
  logged: ReadonlySet<string>;
  onChange: (day: string) => void;
};

const CELL = 48;
const WEEKDAY_LETTER = (d: Date) => formatDate(d, { weekday: 'narrow', timeZone: 'UTC' });
const letterOf = (day: string) => WEEKDAY_LETTER(new Date(`${day}T00:00:00Z`));
const dateOf = (day: string) => String(Number(day.slice(8, 10)));

/**
 * The page's title with the day in words beside it ("Today", "Fri, Sep 25"), and the last month as boxes, a week at a time (K-1063,
 * ADR-288): a dot on each day with something logged, the day shown outlined in ink. Any day of the strip can be read, changed and
 * logged into; nothing after today. The strip scrolls to the day shown.
 */
export function DayStrip({ day, today, logged, onChange }: Props) {
  const { color } = useTheme();
  const days = stripDays(today);
  const index = Math.max(0, days.indexOf(day));
  const scroll = useRef<ScrollView>(null);
  // A week fills the width: the cell is the strip's width over the days in view, known once the strip is laid out.
  const [width, setWidth] = useState(0);
  const cell = width > 0 ? width / foodParams.dayStripVisible : CELL;
  useEffect(() => {
    // The day shown stands at the strip's right end when it is in the last week, else at its middle.
    const start = Math.min(Math.max(0, index - Math.floor(foodParams.dayStripVisible / 2)), Math.max(0, days.length - foodParams.dayStripVisible));
    scroll.current?.scrollTo({ x: start * cell, animated: false });
  }, [index, cell, days.length]);
  return (
    <View testID="day-strip" style={styles.wrap}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
          {t('tabs.food')}
        </Text>
        <Text accessibilityRole="header" testID="day-label" style={[styles.label, { color: color.textSecondary }]}>
          {dayLabel(day, today)}
        </Text>
      </View>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {days.map((value) => {
          const selected = value === day;
          return (
            <Pressable
              key={value}
              testID={`day-${value}`}
              accessibilityRole="button"
              accessibilityLabel={`${dayLabel(value, today)}${logged.has(value) ? `, ${t('food.day.hasMeals')}` : ''}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(value)}
              style={[styles.cell, { width: cell }]}>
              <Text style={[styles.letter, selected && styles.bold, { color: selected || value === today ? color.text : color.muted }]}>{letterOf(value)}</Text>
              <View testID={`box-${value}`} style={[styles.box, { backgroundColor: color.surface, borderColor: selected ? color.text : color.surface }]}>
                <Text style={[styles.date, { color: color.text }]}>{dateOf(value)}</Text>
                <View style={[styles.dot, logged.has(value) && { backgroundColor: color.accent }]} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: tokens.space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: tokens.space.md },
  title: { ...tokens.face.display, fontSize: tokens.type.screenTitle },
  label: { ...tokens.face.display, fontSize: tokens.type.displaySmall },
  cell: { alignItems: 'center', gap: tokens.space.xs, paddingHorizontal: tokens.size.setGap / 2 },
  // The day shown is outlined in ink, as a chosen thing is; orange stays the action's (ADR-288).
  box: { alignSelf: 'stretch', minHeight: tokens.size.touch, alignItems: 'center', justifyContent: 'center', borderRadius: tokens.radius.chip, borderWidth: tokens.border.selected },
  letter: { fontSize: tokens.type.bodySmall },
  bold: { fontWeight: tokens.weight.bold },
  date: { ...tokens.face.display, fontSize: tokens.type.body, fontVariant: ['tabular-nums'] },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
