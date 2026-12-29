import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { OptionCard } from '@/components/OptionCard';
import { t } from '@/copy';
import { GoalFirst } from '@/onboarding/first/GoalFirst';
import { useDraft } from '@/onboarding/OnboardingContext';
import { answered } from '@/onboarding/planFirst';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { useAppServices, useSignedIn, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The walk's first screen. Resumed after a restart with the plan still to be seen (K-967), the plan is prepared instead; with every
 * answer before the account already given (K-1588), the plan is shown, or, once signed in, saved.
 */
export default function GoalScreen() {
  const { draft, resumed } = useDraft();
  const { change } = useLocalSearchParams<{ change?: string }>();
  const signedIn = useSignedIn();
  const units = useUnits();
  // As it opened: the last answer given further on must not move this screen, still under the others.
  const [complete] = useState(() => draft.planFirst && answered(draft, units, new Date().getFullYear()));
  if (complete && change === undefined) return <Redirect href={signedIn ? '/onboarding/saving' : '/onboarding/ready'} />;
  if (draft.planFirst) return <GoalFirst />;
  return resumed ? <Redirect href="/onboarding/preparing" /> : <GoalStep />;
}

/**
 * #ob-goal. "Decide for me" is the recommended answer (ADR-072 #2): the phase is the engine's call either way (K-222), so
 * the other two stay a tap away, never hidden.
 */
function GoalStep() {
  const { draft } = useDraft();
  const choose = useChoose('goal');
  const { signOut } = useAppServices();
  const { color } = useTheme();
  return (
    <StepFrame
      step="goal"
      title={t('onboarding.goal.title')}
      chosen
      actions={
        // The way out before any answer is kept: a different Apple ID, or not now. Nothing is saved until the end. Quiet, at the foot:
        // the first question is the goal, not signing out.
        <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.signOut')} onPress={() => void signOut()} hitSlop={tokens.space.md} style={styles.out}>
          <Text style={[styles.outText, { color: color.muted }]}>{t('onboarding.signOut')}</Text>
        </Pressable>
      }>
      <OptionCard
        hero
        title={t('onboarding.goal.decide_for_me.title')}
        tag={t('onboarding.recommended')}
        body={t('onboarding.goal.decide_for_me.body')}
        selected={draft.goal === 'DECIDE_FOR_ME'}
        onPress={() => choose({ goal: 'DECIDE_FOR_ME' })}
      />
      <OptionCard
        title={t('onboarding.goal.lose_fat.title')}
        selected={draft.goal === 'LOSE_FAT'}
        onPress={() => choose({ goal: 'LOSE_FAT' })}
      />
      <OptionCard
        title={t('onboarding.goal.build_muscle.title')}
        selected={draft.goal === 'BUILD_MUSCLE'}
        onPress={() => choose({ goal: 'BUILD_MUSCLE' })}
      />
      <Text style={[styles.note, { color: color.muted }]}>{t('onboarding.goal.note')}</Text>
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: tokens.type.bodySmall },
  out: { alignSelf: 'center', minHeight: tokens.size.touch, justifyContent: 'center' },
  outText: { fontSize: tokens.type.bodySmall },
});
