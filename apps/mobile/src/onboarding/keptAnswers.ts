/**
 * The onboarding's answers kept on the phone until an account has them (K-1588): the app closed half way, a sign-in left or refused,
 * no connection, none of them asks the questions again. They leave the phone the moment the account has a profile (its own from
 * before, or the one these make) and at a sign-out (appServices.ts). Never logged; sent only by saveAnswers.ts.
 */
import { consentVersion } from '@/consent/consents';
import type { KeyValue } from '@/units/preference';

import { type Draft, emptyDraft } from './draft';

const KEY = 'onboarding.draft';
/** Raised when an answer kept by an older app no longer means the same: those answers are asked again. */
const VERSION = 1;

type Options = { kv: KeyValue; report: (problem: { name: string }) => void };
export type KeptAnswers = Awaited<ReturnType<typeof createKeptAnswers>>;

function read(text: string | null): Draft | null {
  if (text === null) return null;
  try {
    const kept = JSON.parse(text) as { version?: unknown; consentText?: unknown; draft?: Partial<Draft> } | null;
    if (kept?.version !== VERSION || kept.draft === undefined) return null;
    const draft: Draft = { ...emptyDraft, ...kept.draft };
    // A consent holds for the text it was given to: the app updated since with another one asks it again before anything is sent.
    if (draft.healthConsent === 'granted' && kept.consentText !== consentVersion('HEALTH_DATA')) return { ...draft, healthConsent: null };
    return draft;
  } catch {
    return null;
  }
}

export async function createKeptAnswers({ kv, report }: Options) {
  let current = read(await kv.getItemAsync(KEY).catch(() => null));
  // One write at a time, in the order asked: a slow earlier one never lands over a later answer.
  let last: Promise<void> = Promise.resolve();
  const next = (write: () => Promise<unknown>) => {
    last = last.then(write).then(
      () => undefined,
      (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }),
    );
    return last;
  };
  return {
    /** Synchronous, for routing and rendering. */
    current: (): Draft | null => current,
    keep: (draft: Draft): Promise<void> => {
      current = draft;
      return next(() => kv.setItemAsync(KEY, JSON.stringify({ version: VERSION, consentText: consentVersion('HEALTH_DATA'), draft })));
    },
    forget: (): Promise<void> => {
      current = null;
      return next(() => kv.removeItemAsync(KEY));
    },
  };
}
