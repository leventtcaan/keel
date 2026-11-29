import { useEffect, useState } from 'react';

import { readCoachOffered } from '@/food/aiLogging';
import { useAppServices } from '@/services/ServicesProvider';

/**
 * Whether the server's coach model is on (K-1282), read once when the screen opens (`ready`: once what it waits for is on screen): the coach's free-text boxes show only then.
 * Off until the read answers and when it fails or says 404 (production until the coach is switched on): a box that leads to a
 * consent nobody can give is never put in front of the user.
 */
export function useCoachOffered(ready = true): boolean {
  const { api } = useAppServices();
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void readCoachOffered(api)
      .catch(() => false)
      .then((on) => {
        if (live) setOffered(on);
      });
    return () => {
      live = false;
    };
  }, [api, ready]);
  return offered;
}
