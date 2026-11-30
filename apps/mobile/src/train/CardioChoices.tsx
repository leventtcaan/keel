import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { CARDIO_EFFORTS, CARDIO_KINDS, type CardioEffort, type CardioKind, TARGET_EFFORT } from './cardioKinds';
import { MinutesStepper } from './MinutesStepper';

export type CardioPick = { kind: CardioKind | undefined; minutes: number; effort: CardioEffort | undefined };

type Props = {
  pick: CardioPick;
  onChange: (pick: CardioPick) => void;
  /** The session's last step shows the minutes as the plan's and lets them change; the sheet always does. */
  minutes?: boolean;
  /** The talk test's own label; the workout's last step has it already, on its pace line. */
  talkLabel?: boolean;
};

/**
 * What a cardio session was, how long and how it felt, one block (ADR-200 #3, #4, #6): the Change sheet on the Train tab and the
 * workout's last step both show it, so it reads the same in both. The kind is a row of chips (tapping the chosen one again
 * clears it: a session needs no kind); the minutes the program's stepper; the talk test three rows, the pace among them marked
 * as the pace (G2 K-33). Nothing here is sent: the screen that holds the pick keeps it.
 */
export function CardioChoices({ pick, onChange, minutes = true, talkLabel = true }: Props) {
  const { color } = useTheme();
  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: color.textSecondary }]}>{t('cardio.kindTitle')}</Text>
      <View style={styles.kinds} testID="cardio-kinds">
        {CARDIO_KINDS.map((kind) => (
          <Chip
            key={kind}
            touch
            label={t(`cardio.kind.${kind}`)}
            selected={pick.kind === kind}
            onPress={() => onChange({ ...pick, kind: pick.kind === kind ? undefined : kind })}
          />
        ))}
      </View>
      {minutes && <MinutesStepper minutes={pick.minutes} onChange={(next) => onChange({ ...pick, minutes: next })} />}
      {talkLabel && <Text style={[styles.label, { color: color.textSecondary }]}>{t('cardio.talkTitle')}</Text>}
      <View testID="cardio-talk-test">
        {CARDIO_EFFORTS.map((effort) => {
          const chosen = pick.effort === effort;
          const name = t(`cardio.effort.${effort}`);
          const note = t(effort === TARGET_EFFORT ? 'cardio.effortPace' : effort === 'FULL_SENTENCES' ? 'cardio.effortEasy' : 'cardio.effortHard');
          return (
            <Pressable
              key={effort}
              accessibilityRole="radio"
              accessibilityState={{ selected: chosen }}
              accessibilityLabel={t('cardio.effortLabel', { effort: name, note })}
              onPress={() => onChange({ ...pick, effort: chosen ? undefined : effort })}
              style={[styles.effort, { borderColor: color.line }]}>
              <Icon name={chosen ? 'largecircle.fill.circle' : 'circle'} size="small" tone={chosen ? 'accent' : 'muted'} />
              <Text style={[styles.text, styles.grow, chosen && styles.bold, { color: color.text }]}>{name}</Text>
              <Text style={[styles.small, { color: effort === TARGET_EFFORT ? color.accent : color.textSecondary }]}>{note}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: tokens.space.sm },
  label: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.bold },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  effort: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.sm,
    minHeight: tokens.size.touch,
    borderBottomWidth: tokens.border.hairline,
  },
  grow: { flex: 1 },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.semibold },
  small: { fontSize: tokens.type.bodySmall },
});
