import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { COACH_SOURCE } from '@/coach/offer';
import { useAppServices } from '@/services/ServicesProvider';
import { lockedWeekOf } from '@/subscription/PaywallHero';
import { Paywall } from '@/subscription/PaywallView';
import { track } from '@/telemetry/track';

/**
 * The plans, opened on a tap: from a feature that needs them, a locked call, or Settings (K-702, ADR-057 D5); never by itself
 * (ADR-091 Ek 7 #1: the trial is offered at the first locked call, no longer at the end of onboarding). Closed with its own button.
 * From a locked call, `?week=` names its week: once the server confirms it, the hero is the person's own call (ADR-094 Ek 8 #2).
 * Otherwise, on the day onboarding ended, the hero is the plan just shown (K-1058).
 */
export default function PaywallScreen() {
  const { week, from } = useLocalSearchParams<{ week?: string; from?: string }>();
  const { planPreviews } = useAppServices();
  // Where the plans were opened from (ADR-230): a locked call names its week, Settings and the coach say so (ADR-279 #9), any other
  // feature just asked.
  useEffect(() => {
    track('PAYWALL_VIEWED', { source: week !== undefined ? 'LOCKED_CALL' : from === 'settings' ? 'SETTINGS' : from === COACH_SOURCE ? 'COACH' : 'FEATURE' });
    // once, as the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Paywall preview={planPreviews.current()} lockedWeek={lockedWeekOf(week)} />;
}
