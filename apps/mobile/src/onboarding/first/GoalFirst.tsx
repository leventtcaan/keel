import { Pressable, StyleSheet } from 'react-native';

import { OptionCard } from '@/components/OptionCard';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { useAppServices, useSignedIn } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** The first question of the walk before the account (K-1588): three plain answers. Already signed in, the way out is at the foot. */
export function GoalFirst() {
  const { draft } = useDraft();
  const choose = useChoose('goal');
  const { signOut } = useAppServices();
  const signedIn = useSignedIn();
  const { color } = useTheme();
  const out = signedIn ? (
    <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.signOut')} onPress={() => void signOut()} style={styles.out}>
      <Text style={[styles.outText, { color: color.muted }]}>{t('onboarding.signOut')}</Text>
    </Pressable>
  ) : undefined;
  return (
    <StepFrame step="goal" title={t('onboarding.first.goal.title')} chosen actions={out}>
      <OptionCard title={t('onboarding.goal.build_muscle.title')} selected={draft.goal === 'BUILD_MUSCLE'} onPress={() => choose({ goal: 'BUILD_MUSCLE' })} />
      <OptionCard title={t('onboarding.goal.lose_fat.title')} selected={draft.goal === 'LOSE_FAT'} onPress={() => choose({ goal: 'LOSE_FAT' })} />
      <OptionCard title={t('onboarding.first.goal.both')} selected={draft.goal === 'DECIDE_FOR_ME'} onPress={() => choose({ goal: 'DECIDE_FOR_ME' })} />
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  out: { alignSelf: 'center', minHeight: tokens.size.touch, justifyContent: 'center' },
  outText: { fontSize: tokens.type.bodySmall },
});
