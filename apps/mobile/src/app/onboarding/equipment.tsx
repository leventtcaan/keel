import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { OptionCard } from '@/components/OptionCard';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * What the program is built for (ADR-289, K-1588): only asked when one is built. Dumbbells at home ask one thing more, on the same
 * screen: whether there is a bench, since the moves differ. Nothing but the body (K-1593) says what its program leaves out.
 */
export default function EquipmentStep() {
  const { draft } = useDraft();
  const choose = useChoose('equipment');
  const { color } = useTheme();
  const [home, setHome] = useState(draft.equipment === 'DUMBBELLS' || draft.equipment === 'DUMBBELLS_AND_BENCH');
  const bench = home ? (
    <>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.question, { color: color.text }]}>
        {t('onboarding.first.equipment.bench')}
      </Text>
      <OptionCard title={t('onboarding.first.equipment.yes')} selected={draft.equipment === 'DUMBBELLS_AND_BENCH'} onPress={() => choose({ equipment: 'DUMBBELLS_AND_BENCH' })} />
      <OptionCard title={t('onboarding.first.equipment.no')} selected={draft.equipment === 'DUMBBELLS'} onPress={() => choose({ equipment: 'DUMBBELLS' })} />
    </>
  ) : null;
  return (
    <StepFrame step="equipment" title={t('onboarding.first.equipment.title')} chosen>
      <OptionCard title={t('onboarding.first.equipment.gym')} icon="building.2" selected={!home && draft.equipment === 'FULL_GYM'} onPress={() => choose({ equipment: 'FULL_GYM' })} />
      <OptionCard title={t('onboarding.first.equipment.home')} icon="dumbbell" selected={home} onPress={() => setHome(true)} />
      {bench}
      <OptionCard
        title={t('onboarding.first.equipment.body')}
        body={t('onboarding.first.equipment.bodyNote')}
        icon="figure.core.training"
        selected={!home && draft.equipment === 'BODYWEIGHT'}
        onPress={() => choose({ equipment: 'BODYWEIGHT' })}
      />
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  question: { ...tokens.face.display, fontSize: tokens.type.heading, marginTop: tokens.space.md },
});
