import { OptionCard } from '@/components/OptionCard';
import { t } from '@/copy';
import { ProgramFirst } from '@/onboarding/first/ProgramFirst';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { askFirst } from '@/settings/askFirst';

/**
 * #ob-program: a program built for them is recommended (ADR-072 #2); bringing their own opens the own-program branch,
 * where it is brought in and reviewed (ADR-073, flow.ts). Both are supported (K-205). A program already brought in, then
 * "Build it for me": asked first, since the one built takes its place on the server (prepare.ts), never silently (K-1350).
 */
export default function ProgramScreen() {
  return useDraft().draft.planFirst ? <ProgramFirst /> : <ProgramStep />;
}

function ProgramStep() {
  const { draft } = useDraft();
  const choose = useChoose('program');
  const build = () => {
    if (draft.ownProgram === null) {
      choose({ programChoice: 'BUILD_ONE_FOR_ME' });
      return;
    }
    askFirst({
      title: t('onboarding.program.replaceAsk'),
      body: t('onboarding.program.replaceBody'),
      confirmLabel: t('onboarding.program.replaceGo'),
      keepLabel: t('onboarding.program.replaceKeep'),
      onConfirm: () => choose({ programChoice: 'BUILD_ONE_FOR_ME' }),
    });
  };
  return (
    <StepFrame step="program" title={t('onboarding.program.title')} chosen>
      <OptionCard
        hero
        title={t('onboarding.program.build_one_for_me.title')}
        tag={t('onboarding.recommended')}
        body={t('onboarding.program.build_one_for_me.body')}
        selected={draft.programChoice === 'BUILD_ONE_FOR_ME'}
        onPress={build}
      />
      <OptionCard
        title={t('onboarding.program.bring_my_own.title')}
        body={t('onboarding.program.bring_my_own.body')}
        selected={draft.programChoice === 'BRING_MY_OWN'}
        onPress={() => choose({ programChoice: 'BRING_MY_OWN' })}
      />
    </StepFrame>
  );
}
