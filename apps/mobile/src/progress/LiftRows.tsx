import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { components } from '@/api/schema';
import { Text } from '@/components/Text';
import { TrendLine } from '@/components/TrendLine';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { exerciseName, shortDate } from '@/train/program';
import type { Move } from '@/train/trainData';
import { type UnitSystem, loadValue } from '@/units/units';

import { liftSet } from './Parts';

type Lift = components['schemas']['LiftProgress'];

/** The lifts done in the most weeks first; as many weeks, the program's order. */
export const byWeeksDone = (lifts: Lift[]): Lift[] => [...lifts].sort((a, b) => b.weeks.length - a.weeks.length);

/** A lift a row: its name, its weeks as a small line (none for a single week: a point is not a line), its best set and that day.
 * With large text the numbers go under the name, as a set's do (tokens.size.setStackedFrom). */
export function LiftRows({ lifts, moves, units }: { lifts: Lift[]; moves: ReadonlyMap<string, Move>; units: UnitSystem }) {
  const { color } = useTheme();
  const stacked = useWindowDimensions().fontScale > tokens.size.setStackedFrom;
  return (
    <View>
      {lifts.map((lift, index) => {
        const name = exerciseName(lift.exerciseId, moves);
        const best = liftSet(lift.best, moves.get(lift.exerciseId), units);
        const day = t('progress.strength.record', { date: shortDate(lift.best.day) });
        return (
          <Pressable
            key={lift.exerciseId}
            testID={`lift-row-${lift.exerciseId}`}
            accessibilityRole="button"
            accessibilityLabel={[name, best, day].join(', ')}
            onPress={() => router.push({ pathname: '/strength', params: { exercise: lift.exerciseId } })}
            style={({ pressed }) => [styles.row, stacked && styles.stacked, index > 0 && { borderTopWidth: tokens.border.hairline, borderTopColor: color.line }, pressed && styles.dim]}>
            <View style={!stacked && styles.words}>
              <Text style={[styles.name, { color: color.text }]}>{name}</Text>
              <Text style={[styles.day, { color: color.muted }]}>{day}</Text>
            </View>
            <View style={styles.figures}>
              <TrendLine points={lift.weeks.map((week) => loadValue(week.loadKg, units))} width={tokens.size.liftTrendWidth} />
              <Text style={[styles.best, { color: color.text }]}>{best}</Text>
              <SymbolView name="chevron.right" size={tokens.type.bodySmall} tintColor={color.muted} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, minHeight: tokens.size.row, paddingVertical: tokens.space.sm },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  figures: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  words: { flex: 1 },
  name: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  day: { fontSize: tokens.type.bodySmall },
  best: { ...tokens.face.display, fontSize: tokens.type.number, fontVariant: ['tabular-nums'] },
  dim: { opacity: tokens.opacity.dim },
});
