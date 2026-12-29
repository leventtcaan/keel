import { newClientId } from '@/sync/send';

import { type Draft, emptyDraft, startingAnswers } from './draft';

/**
 * A walk's draft as it starts: the records' ids are made once, so a retry sends the same records (ADR-024), and the days stand on
 * their suggestion (draft.ts). Height and year start unanswered: the wheels only show a suggestion (ADR-150 #2, wheels.ts).
 */
export function newDraft(): Draft {
  return { ...emptyDraft, ...startingAnswers(), ids: { weighIn: newClientId(), waist: newClientId() } };
}
