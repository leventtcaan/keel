import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { formatLoad } from '@/units/units';

import { goalWords } from './goalWords';
import { repCount } from './reps';
import { restText } from './session';

type Schemas = components['schemas'];

/**
 * What the table does not say of a move, on one line under its name (ADR-288): the plan's reps, how long to rest, and in green how much
 * heavier it is than last time, where the server raised it (nextLoadKg over lastBestSet). The reps carry the target's words for a screen
 * reader (goalWords.ts); the set to make itself is in the boxes. With a last time but no target, last time is written (K-1556). Nothing is said of a weight held or lowered: the boxes have
 * it, and it is no failure (U7).
 * During a rest the line is one thing (`saidInRest`): what the last set said against last time, or with nothing to say the plan's reps; the
 * rest's length is the bar's clock then. Undefined: no rest.
 * `under`: whether the move is the one under way; the others on the page carry no ids of their own.
 */
type Props = { under?: boolean; planned: Schemas['PlannedExercise'] | undefined; move: Schemas['Exercise']; restSeconds: number; saidInRest?: string | null };

export function MoveFacts({ under = true, planned, move, restSeconds, saidInRest }: Props) {
  const { color } = useTheme();
  const units = useUnits();
  const next = planned?.nextLoadKg;
  const last = planned?.lastBestSet?.loadKg;
  const raisedBy = next === undefined || last === undefined || next <= last ? null : formatLoad(next - last, units);
  const raised =
    raisedBy === null ? null : (
      <View testID={under ? 'move-raised' : undefined} accessible accessibilityLabel={t('workout.raisedLabel', { load: raisedBy })} style={styles.fact}>
        <Icon name="arrow.up.right" size="small" tone="up" />
        <Text style={[styles.text, styles.strong, { color: color.up }]}>{t('workout.raised', { load: raisedBy })}</Text>
      </View>
    );
  const words = planned === undefined ? null : goalWords(planned, move, units);
  const goal =
    words === null || planned === undefined ? null : (
      <Text testID={under ? 'goal' : undefined} accessibilityLabel={words.said} style={[styles.text, { color: color.muted }]}>
        {t('workout.goal.reps', { reps: repCount(planned.reps) })}
      </Text>
    );
  const lastTime =
    words === null || words.lastTime === null ? null : (
      <Text testID={under ? 'goal-last' : undefined} accessibilityElementsHidden importantForAccessibility="no" style={[styles.text, { color: color.muted }]}>
        {words.lastTime}
      </Text>
    );
  if (saidInRest !== undefined) {
    const said =
      saidInRest === null ? goal : (
        <Text testID="insight" accessibilityLabel={saidInRest} style={[styles.text, styles.strong, { color: color.text }]}>
          {saidInRest}
        </Text>
      );
    return (
      <View testID="move-facts" style={styles.line}>
        {said}
      </View>
    );
  }
  return (
    <View testID={under ? 'move-facts' : undefined} style={styles.line}>
      {goal}
      <View style={styles.fact}>
        <Icon name="timer" size="small" tone="muted" />
        <Text style={[styles.text, { color: color.muted }]}>{t('workout.restFor', { time: restText(restSeconds) })}</Text>
      </View>
      {raised}
      {lastTime}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.md },
  fact: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs },
  text: { fontSize: tokens.type.bodySmall },
  strong: { fontWeight: tokens.weight.bold },
});
