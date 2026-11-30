/** #ob-own's Strong or Hevy import (K-968, ADR-073 #1): the confirmed program continues the onboarding walk. */
import type { ReactNode } from 'react';

import { t } from '@/copy';
import { ProgramImport } from '@/import/ProgramImport';
import { StepFrame } from '@/onboarding/StepFrame';
import { useSendOwnProgram } from '@/onboarding/useSendOwnProgram';

export default function ProgramImportStep() {
  const save = useSendOwnProgram();
  const frame = (body: ReactNode, actions: ReactNode) => (
    <StepFrame step="ownProgram" title={t('onboarding.programImport.title')} chosen actions={actions ?? undefined} backDisabled={save.saving}>
      {body}
    </StepFrame>
  );
  return (
    <ProgramImport mode="onboarding" save={save}>
      {frame}
    </ProgramImport>
  );
}
