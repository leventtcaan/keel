/**
 * The draft the onboarding screens share (K-306). It lives as long as the onboarding stack: going back and forth keeps
 * the answers. Walked before the account (K-1588), it starts from the answers waiting on the phone and each answer joins them, so
 * the app closed or a sign-in left loses none; someone signed in before there were any starts again. The
 * plan prepared after the last question lives here too (K-967): #ob-preparing fills it, #ob-plan shows it. Resumed after
 * a restart, it starts from the profile the server holds.
 */
import { type ReactNode, createContext, useContext, useRef, useState } from 'react';

import type { components } from '@/api/schema';

import { useAppServices } from '@/services/ServicesProvider';

import type { Draft } from './draft';
import { newDraft } from './newDraft';
import type { Progress } from './prepare';

type Value = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  progress: Progress;
  /** A new progress, or one worked from the latest (two answers landing together each keep their own part). */
  setProgress: (progress: Progress | ((latest: Progress) => Progress)) => void;
  /** Resumed after the app was closed with the plan still to be seen (profileStatus › resume): the walk's answers are gone. */
  resumed: boolean;
};
const Context = createContext<Value | null>(null);

type Props = {
  children: ReactNode;
  /** The profile the server holds when onboarding resumes after a restart (K-967): the plan is prepared on it. */
  resumed?: components['schemas']['Profile'] | null;
};

export function OnboardingProvider({ children, resumed = null }: Props) {
  const { keptAnswers } = useAppServices();
  const [draft, setDraft] = useState<Draft>(() => keptAnswers.current() ?? newDraft());
  // The latest answers beside the state: two updates in one moment both join what is kept.
  const latest = useRef(draft);
  const [progress, setProgress] = useState<Progress>(() => (resumed === null ? {} : { profile: resumed }));
  const update = (patch: Partial<Draft>) => {
    latest.current = { ...latest.current, ...patch };
    setDraft(latest.current);
    if (latest.current.planFirst) void keptAnswers.keep(latest.current); // it reports its own failure
  };
  return <Context.Provider value={{ draft, update, progress, setProgress, resumed: resumed !== null }}>{children}</Context.Provider>;
}

export function useDraft(): Value {
  const value = useContext(Context);
  if (value === null) throw new Error('useDraft outside OnboardingProvider');
  return value;
}
