import { useEffect, useState } from 'react';

import type { components } from '@/api/schema';
import { useAppServices } from '@/services/ServicesProvider';
import { load } from '@/today/today';

type Schemas = components['schemas'];

/**
 * The server's estimate of the items on the screen, following every change of them: an answer for amounts since changed is dropped.
 * `waiting` while the answer for these very items is on its way; null when none came (offline, refused).
 */
export function useEstimate(requests: Schemas['ItemRequest'][] | null): { estimate: Schemas['FoodEstimate'] | null; waiting: boolean } {
  const { api } = useAppServices();
  const [answered, setAnswered] = useState<{ key: string; value: Schemas['FoodEstimate'] | null } | null>(null);
  const key = requests === null ? null : JSON.stringify(requests);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    void load(() => api.POST('/v1/food-estimates', { body: { items: JSON.parse(key) as Schemas['ItemRequest'][] } })).then((answer) => {
      if (live) setAnswered({ key, value: answer.state === 'ready' ? answer.value : null });
    });
    return () => {
      live = false;
    };
  }, [api, key]);
  const current = answered !== null && answered.key === key ? answered : null;
  return { estimate: current?.value ?? null, waiting: key !== null && current === null };
}
