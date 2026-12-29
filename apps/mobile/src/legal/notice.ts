/**
 * Whether this phone still has to say that the Terms of Use or the Privacy Policy changed (K-1591): the version of the texts
 * (legalParams.textVersion) against the last one seen here. Kept on the phone alone and forgotten at sign-out, so the next
 * person on it is told too. A phone with nothing kept comes from before there was a version: it is told.
 */
import type { KeyValue } from '@/units/preference';

import { legalParams } from './params';

const KEY = 'legal.seenVersion';

export type LegalNotice = {
  waits(): boolean;
  /** This version is seen: read, closed, or shown at the sign-in of an account made with it. */
  settle(): Promise<void>;
  forget(): Promise<void>;
};

export async function createLegalNotice({ kv, version = legalParams.textVersion }: { kv: KeyValue; version?: number }): Promise<LegalNotice> {
  let seen = await kv.getItemAsync(KEY).catch(() => null);
  return {
    waits: () => seen !== String(version),
    // In memory first: the line goes at once, whether or not the phone can keep it.
    settle: async () => {
      seen = String(version);
      await kv.setItemAsync(KEY, seen);
    },
    forget: async () => {
      seen = null;
      await kv.removeItemAsync(KEY);
    },
  };
}
