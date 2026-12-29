import { Redirect } from 'expo-router';

import { t } from '@/copy';
import { ActivityChoices } from '@/onboarding/ActivityChoices';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';

/**
 * #ob-activity: the last question of the new lifter's walk, before the starting weights for the others. The answer moves
 * on; after the last question the plan is prepared (K-967), where the profile is saved.
 */
export default function ActivityScreen() {
  const { draft } = useDraft();
  // Before the account the consent comes first, for a link too: nothing about the body is asked, or kept, without it (K-1588).
  if (draft.planFirst && draft.healthConsent !== 'granted') return <Redirect href="/onboarding/health-data" />;
  return <ActivityStep />;
}

function ActivityStep() {
  const { draft } = useDraft();
  const choose = useChoose('activity');
  return (
    <StepFrame step="activity" title={t('onboarding.activity.title')} why={t('onboarding.activity.why')} chosen>
      <ActivityChoices selected={draft.activityLevel} onChoose={(level) => choose({ activityLevel: level })} />
    </StepFrame>
  );
}
