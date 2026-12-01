import { useEffect, useState } from 'react';

import { Button } from '@/components/Button';
import { t } from '@/copy';

import { minutesSince } from './cardioClock';

/** The cardio's Done while its clock runs (K-1442): it says the minutes it will log, and they go up as the clock does. */
export function CardioDone({ startedAt, onPress, disabled }: { startedAt: number; onPress: () => void; disabled: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return <Button label={t('workout.cardio.running', { minutes: minutesSince(startedAt, now) })} onPress={onPress} disabled={disabled} />;
}
