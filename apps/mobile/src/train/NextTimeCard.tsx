import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { workoutParams } from './params';
import { exerciseName } from './program';
import type { Move } from './trainData';

type Schemas = components['schemas'];
type Props = {
  day: Schemas['ProgramDay'] | null;
  summary: Schemas['WorkoutSummary'];
  known: ReadonlyMap<string, Move>;
  /** A set as the screen writes it. */
  setOf: (exerciseId: string, loadKg: number, reps: number) => string;
};

/**
 * "Next time" on the workout's end (ADR-288, K-1590): the moves whose next weight, the program's, is over the best set just done, the
 * first few in the day's order. A record says its next set on its own card, so it is not said twice. Nothing goes up: no card.
 */
export function NextTimeCard({ day, summary, known, setOf }: Props) {
  const { color } = useTheme();
  const records = new Set(summary.marks.filter((m) => m.kind === 'RECORD').map((m) => m.exerciseId));
  const lifted = new Map(summary.moves.map((m) => [m.exerciseId, m.best.loadKg]));
  const rows = (day?.exercises ?? []).flatMap(({ exerciseId: id, nextLoadKg, nextReps }) => {
    const best = lifted.get(id);
    if (nextLoadKg === undefined || nextReps === undefined || best === undefined || nextLoadKg <= best || records.has(id)) return [];
    return [{ id, name: exerciseName(id, known), set: setOf(id, nextLoadKg, nextReps) }];
  });
  if (rows.length === 0) return null;
  return (
    <View style={[styles.card, { backgroundColor: color.surface }]}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('workoutEnd.nextTime')}
      </Text>
      {rows.slice(0, workoutParams.summaryMovesShown).map((row) => (
        <View key={row.id} testID="next-row" accessible accessibilityLabel={t('workoutEnd.nextLabel', { move: row.name, set: row.set })} style={styles.row}>
          <Text style={[styles.name, { color: color.text }]}>{row.name}</Text>
          <View style={styles.next}>
            <Icon name="arrow.up.right" size="small" tone="up" />
            <Text style={[styles.set, { color: color.up }]}>{row.set}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: tokens.space.sm },
  name: { flexShrink: 1, fontSize: tokens.type.body },
  next: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  set: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
});
