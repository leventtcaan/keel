import { StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { DayTiles } from '@/onboarding/DayTiles';
import { useDraft } from '@/onboarding/OnboardingContext';
import { defaultTrainingDays, offeredDayCounts } from '@/onboarding/params';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * #ob-days (ADR-072 #4): one question, how many days. The app places them (default_day_sets) and the user moves them
 * any time; last month's sessions and a usual time are no longer asked. Two days is offered as the user's own choice;
 * the engine never proposes fewer than three (ADR-071 #8). Three is chosen as it opens (startingAnswers), so Continue takes the
 * answer as it stands (K-1558); a tap on a box still answers and moves on, as on the other one-tap steps.
 */
export default function DaysStep() {
  const { draft } = useDraft();
  const choose = useChoose('days');
  const { color } = useTheme();
  const { trainingDays } = draft;
  // Through `choose`, as a box: one guard, so a box and Continue in the same moment open one screen. Off while no box is chosen
  // (the days of a program brought in and then left can be none, or more than a box offers).
  const keep = <Button label={t('onboarding.continue')} disabled={!offeredDayCounts.includes(trainingDays.length)} onPress={() => choose({ trainingDays })} />;
  return (
    <StepFrame step="days" title={t('onboarding.days.title')} why={t('onboarding.days.why')} actions={keep}>
      <DayTiles chosen={trainingDays.length} onChoose={(count) => choose({ trainingDays: defaultTrainingDays(count) ?? [] })} />
      <Text style={[styles.note, { color: color.muted }]}>{t('onboarding.days.note')}</Text>
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: tokens.type.bodySmall },
});
