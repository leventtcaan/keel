import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useAppServices } from '@/services/ServicesProvider';

import { configuredLegalLinks } from './links';
import { trialOnOffer } from './paywall';
import type { Plan } from './store';

/**
 * The free trial this person can still have, as the store says it (ADR-091 Ek 7 #2), asked each time the screen comes into focus.
 * None while it is asked and none when it cannot be read: a button never names a trial the paywall would not offer (Apple 3.1.2).
 */
export function useTrialOnOffer(): Plan['trial'] {
  const { api, purchases } = useAppServices();
  const [trial, setTrial] = useState<Plan['trial']>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void trialOnOffer({ api, store: purchases, links: configuredLegalLinks() })
        .catch(() => null)
        .then((found) => {
          if (live) setTrial(found);
        });
      return () => {
        live = false;
      };
    }, [api, purchases]),
  );
  return trial;
}
