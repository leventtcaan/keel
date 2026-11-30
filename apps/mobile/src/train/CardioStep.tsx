import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { CardioChoices, type CardioPick } from './CardioChoices';
import { effortNote, kindSymbol } from './cardioKinds';
import { InsightLine } from './InsightLine';

type Props = {
  /** What the person picks for it, from the program's minutes and the kind logged last. */
  pick: CardioPick;
  onPick: (pick: CardioPick) => void;
  /** The short version of today's workout: the cardio is optional (ADR-073 #5). */
  optional: boolean;
  /** What was chosen, said; null before a choice. */
  said: string | null;
  /** The week's count with this one (ADR-200 #5), when the program has a weekly target. */
  count: { done: number; of: number } | null;
};

/**
 * The session's last step, the workout's last move (ADR-200 #6, direction B; ADR-074 #3, ADR-075 #6): what it is (the kind
 * logged last, or "Cardio, easy"), how long, the pace on one line (talk test, G2 K-33; no incline or speed, no sprints, K-34)
 * and the same choices as the Train tab's sheet (CardioChoices): kind, minutes, how the talk test went. Done keeps them; never
 * a calorie number (ADR-074 #5). Once done, where it goes is said (#5). The buttons are the screen's dock, so they never move.
 */
export function CardioStep({ pick, onPick, optional, said, count }: Props) {
  const { color } = useTheme();
  const note = said === null ? null : effortNote(pick.effort);
  return (
    <View testID="cardio-step" style={styles.step}>
      <View style={styles.head}>
        <View style={[styles.thumb, { backgroundColor: color.surface }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name={kindSymbol(pick.kind)} />
        </View>
        <View style={styles.grow}>
          <Text accessibilityRole="header" style={[styles.name, { color: color.text }]}>
            {pick.kind === undefined ? t('workout.cardio.title') : t(`cardio.kind.${pick.kind}`)}
          </Text>
          <Text style={[styles.small, { color: color.textSecondary }]}>{t('workout.cardio.length', { minutes: pick.minutes })}</Text>
          {optional && <Text style={[styles.small, { color: color.muted }]}>{t('workout.cardio.optional')}</Text>}
        </View>
      </View>
      {/* The pace on one line, label then value, nothing pushed to the right edge (the note beside it slid, 1.0.1). */}
      <View style={[styles.pace, { backgroundColor: color.surface }]}>
        <Text style={[styles.kicker, { color: color.textSecondary }]}>{t('workout.cardio.pace')}</Text>
        <Text style={[styles.value, { color: color.text }]}>{t('workout.cardio.talk')}</Text>
      </View>
      <Text style={[styles.small, { color: color.textSecondary }]}>{t('workout.cardio.after')}</Text>
      {said === null && <CardioChoices pick={pick} onChange={onPick} talkLabel={false} />}
      {said !== null && <InsightLine text={said} />}
      {said !== null && count !== null && <Text style={[styles.small, styles.bold, { color: color.text }]}>{t('cardio.weekCount', count)}</Text>}
      {said !== null && <Text style={[styles.small, { color: color.textSecondary }]}>{t('train.cardioGoes')}</Text>}
      {note !== null && <Text style={[styles.small, { color: color.text }]}>{t(note)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: tokens.space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  thumb: { width: tokens.size.primaryButton, height: tokens.size.primaryButton, borderRadius: tokens.radius.card, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: tokens.space.xs },
  name: { ...tokens.face.display, fontSize: tokens.type.heading },
  small: { fontSize: tokens.type.bodySmall },
  bold: { fontWeight: tokens.weight.semibold },
  pace: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.card },
  kicker: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.bold },
  value: { ...tokens.face.display, fontSize: tokens.type.heading },
});
