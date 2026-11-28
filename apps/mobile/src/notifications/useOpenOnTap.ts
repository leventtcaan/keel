import { router } from 'expo-router';
import { useEffect } from 'react';

import { deviceTaps } from './deviceTaps';
import { openOnTap } from './openOnTap';

/**
 * Follows taps on reminders while `enabled` (signed in, onboarded: the screens a tap opens are behind that guard). A tap that started
 * the app is read when it becomes enabled, so the services opening first cannot lose it.
 */
export function useOpenOnTap(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined;
    return openOnTap(deviceTaps(), (destination) => router.push(destination));
  }, [enabled]);
}
