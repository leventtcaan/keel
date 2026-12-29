import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { t } from '@/copy';
import { useDraft } from '@/onboarding/OnboardingContext';

/** A way on for someone whose program is not at hand (K-1588): the answers are saved already, the program comes from the Workout tab. */
export function OwnLater() {
  const { update } = useDraft();
  const later = () => {
    update({ ownLater: true });
    router.push('/onboarding/saving');
  };
  return <Button label={t('onboarding.first.ownLater')} variant="secondary" onPress={later} />;
}
