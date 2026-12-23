import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { repCount } from './reps';
import { setText } from './session';

type Schemas = components['schemas'];

/**
 * The move's target as ONE line (K-1207; ADR-075 #1, prototype `.goal`), all of it the server's: after a session of it, the next set to beat
 * (nextLoadKg × nextReps) and last time's best set (lastBestSet); before one, the load to start from over the range; with
 * no load known, the range alone. With last time's set but no target, the plan's range is the line and last time is named under it: that
 * set, big and unnamed, read as a second target against the one the fields suggest (K-1556). A move outside the plan has none.
 */
export function GoalLine({ planned, move }: { planned: Schemas['PlannedExercise']; move: Schemas['Exercise'] }) {
  const { color } = useTheme();
  const units = useUnits();
  const range = repCount(planned.reps);
  const best = planned.lastBestSet;
  const [kicker, value, last, pick] = ((): [string | null, string, string | null, string | null] => {
    // No target (a first session, or a move swapped in): the range, with last time's best set when the server has one;
    // either way the weight is the person's to pick (ADR-075 #3, Ek 8), unless the body is the load: a bodyweight move, and one
    // with an added load that starts at the body alone (K-1013, the pull-up), have no weight to pick.
    if (planned.nextLoadKg === undefined) {
      const pick = move.load === 'EXTERNAL' ? t('workout.goal.pick') : null;
      return best === undefined
        ? [t('workout.goal.first'), t('workout.goal.reps', { reps: range }), null, pick]
        : [null, t('workout.goal.reps', { reps: range }), t('workout.goal.lastTime', { set: setText(best, move, units) }), pick];
    }
    if (best === undefined) return [t('workout.goal.start'), setText({ loadKg: planned.nextLoadKg, reps: range }, move, units), null, null];
    const target = { loadKg: planned.nextLoadKg, reps: planned.nextReps ?? range };
    // The target is the set of last time (a load held): it is matched, not beaten, and last time is not said twice.
    if (target.loadKg === best.loadKg && target.reps === best.reps) return [t('workout.goal.again'), setText(target, move, units), null, null];
    return [t('workout.goal.beat'), setText(target, move, units), t('workout.goal.last', { set: setText(best, move, units) }), null];
  })();
  // One line, the number to lift (K-1207): what kind of target it is (beat last time, match it, where to start) and what last time was
  // are for a screen reader; the screen shows the set to make and nothing else. Only with no target is last time written (the fields
  // start from it, and nothing else on the page says so); the line's label says it already.
  const said = [kicker, value, last, pick].filter((part): part is string => part !== null).join('. ');
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const lastTime =
    planned.nextLoadKg !== undefined || last === null ? null : (
      <Text testID="goal-last" accessibilityElementsHidden importantForAccessibility="no" style={[styles.last, { color: color.muted }]}>
        {last}
      </Text>
    );
  return (
    <View>
      <Text testID="goal" accessibilityLabel={said} style={[styles.value, { color: color.text }]}>
        {value}
      </Text>
      {lastTime}
    </View>
  );
}

const styles = StyleSheet.create({
  // The set to make, big and centred (ADR-094 Ek 2, A · Focus): the one number read from across the bench.
  value: { ...tokens.face.display, fontSize: tokens.type.display, textAlign: 'center' },
  last: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
});
