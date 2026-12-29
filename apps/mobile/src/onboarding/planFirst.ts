/**
 * The walk of someone with no account yet (K-1588, ADR-286 #2): the plan is worked out and shown before sign-in, so the
 * questions are split in two. Before the account: what the plan needs, the health data consent ahead of anything about the
 * body, and none of that without it. After it: only a program of their own, which the server reads and reviews. Pure: the
 * screens, the step indicator and the tests share it. The walk of someone already signed in is flow.ts.
 */
import type { UnitSystem } from '@/units/units';

import { type Draft, stepComplete } from './draft';
import { type Step, branchOf, startingWeightGroups } from './flow';

export type FirstStep = Step | 'equipment';
type Choices = Pick<Draft, 'experience' | 'programChoice' | 'healthConsent'> & Partial<Pick<Draft, 'justLog' | 'ownProgram' | 'ownProgramCatalog'>>;

export function walkBeforeAccount(draft: Choices): FirstStep[] {
  // Until the program question is answered the walk is the one that builds a program, the longest.
  const program: FirstStep[] = draft.programChoice === 'BRING_MY_OWN' ? [] : ['equipment', 'days'];
  const body: FirstStep[] = draft.healthConsent === 'declined' ? [] : ['about', 'activity'];
  return ['goal', 'experience', 'program', ...program, 'consent', ...body];
}

/** What is left to ask once there is an account: the program they bring, its review, and the weights of its moves. */
export function walkAfterAccount(draft: Choices): Step[] {
  if (draft.justLog === true || branchOf(draft) !== 'ownProgram') return [];
  return ['ownProgram', 'review', ...(startingWeightGroups(draft).length > 0 ? (['weights'] as const) : [])];
}

/** The part of the walk a step is in: before the account, or after it. */
export function walkOf(step: string, draft: Choices): FirstStep[] {
  const after = walkAfterAccount(draft);
  return (after as string[]).includes(step) ? after : walkBeforeAccount(draft);
}

/** What comes after a step: the next one, then the plan (`ready`) where the account comes in, or, past it, the saving. */
export function afterStep(step: FirstStep, draft: Choices): FirstStep | 'ready' | 'saving' {
  const steps = walkOf(step, draft);
  return steps[steps.indexOf(step) + 1] ?? (walkBeforeAccount(draft).includes(step) ? 'ready' : 'saving');
}

/** How many segments the step indicator draws: a fixed number, so no answer makes the bar longer (K-1057 #10). */
export const LONGEST_FIRST_WALK = walkBeforeAccount({ experience: null, programChoice: null, healthConsent: null }).length;

/** Whether every question before the account has its answer: the plan can be asked for, and an account can take them. */
export function answered(draft: Draft, units: UnitSystem, thisYear: number): boolean {
  return walkBeforeAccount(draft).every((step) => stepComplete(step, draft, units, thisYear));
}
