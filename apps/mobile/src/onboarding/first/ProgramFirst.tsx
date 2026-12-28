import { OptionCard } from '@/components/OptionCard';
import { t } from '@/copy';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';

/** How they want to start (K-1588): a program built, one of their own (brought in once there is an account), or none. */
export function ProgramFirst() {
  const { draft } = useDraft();
  const choose = useChoose('program');
  const brings = draft.programChoice === 'BRING_MY_OWN';
  return (
    <StepFrame step="program" title={t('onboarding.first.program.title')} chosen>
      <OptionCard
        title={t('onboarding.first.program.build.title')}
        body={t('onboarding.first.program.build.body')}
        selected={draft.programChoice === 'BUILD_ONE_FOR_ME'}
        onPress={() => choose({ programChoice: 'BUILD_ONE_FOR_ME', justLog: false })}
      />
      <OptionCard
        title={t('onboarding.first.program.own.title')}
        body={t('onboarding.first.program.own.body')}
        selected={brings && !draft.justLog}
        onPress={() => choose({ programChoice: 'BRING_MY_OWN', justLog: false })}
      />
      <OptionCard
        title={t('onboarding.first.program.log.title')}
        body={t('onboarding.first.program.log.body')}
        selected={brings && draft.justLog}
        onPress={() => choose({ programChoice: 'BRING_MY_OWN', justLog: true })}
      />
    </StepFrame>
  );
}
