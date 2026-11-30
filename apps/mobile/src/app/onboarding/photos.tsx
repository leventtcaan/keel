import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { t } from '@/copy';
import { InfoList } from '@/onboarding/InfoList';
import { onboardingParams } from '@/onboarding/params';
import { StepFrame } from '@/onboarding/StepFrame';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

// Progress photos never leave the phone (V1); nothing is asked here — the camera is asked for when the starting photo is taken,
// from Progress on day one (ADR-220 #1); the gap after it is photo_interval_weeks unless the person chooses (H1 2.5).
export default function PhotosStep() {
  const { color } = useTheme();
  const weeks = onboardingParams.photoIntervalWeeks;
  return (
    <StepFrame step="photos" title={t('onboarding.photos.title')}>
      <InfoList prefix="onboarding.photos" items={['local', 'cadence', 'purpose']} vars={{ weeks }} />
      <Text style={[styles.note, { color: color.muted }]}>{t('onboarding.photos.note', { weeks })}</Text>
    </StepFrame>
  );
}

const styles = StyleSheet.create({ note: { fontSize: tokens.type.bodySmall } });
