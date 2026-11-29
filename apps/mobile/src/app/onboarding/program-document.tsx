/** #ob-own's PDF or photo option (K-1283, ADR-099): the confirmed program continues the onboarding walk. */
import type { ReactNode } from 'react';

import { t } from '@/copy';
import { DocumentImport } from '@/import/DocumentImport';
import { StepFrame } from '@/onboarding/StepFrame';
import { useSendOwnProgram } from '@/onboarding/useSendOwnProgram';

export default function ProgramDocumentStep() {
  const save = useSendOwnProgram();
  const frame = (body: ReactNode, actions: ReactNode) => (
    <StepFrame step="ownProgram" title={t('programDocument.title')} chosen actions={actions} backDisabled={save.saving}>
      {body}
    </StepFrame>
  );
  return (
    <DocumentImport mode="onboarding" save={save}>
      {frame}
    </DocumentImport>
  );
}
