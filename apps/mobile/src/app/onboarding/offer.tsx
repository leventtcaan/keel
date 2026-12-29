import { Redirect, router } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useRef } from 'react';

import { useDraft } from '@/onboarding/OnboardingContext';
import { useAppServices, useSignedIn } from '@/services/ServicesProvider';
import { Paywall } from '@/subscription/PaywallView';
import { track } from '@/telemetry/track';

/**
 * The offer, once, after the plan is saved (K-1588, ADR-286 #2): closed from its first moment, and on to the tabs whichever way it is
 * left. Reached only from the saving; a link lands on the questions, or, signed out, on welcome.
 */
export default function OfferScreen() {
  const { draft, update, progress } = useDraft();
  const { profile, report } = useAppServices();
  const signedIn = useSignedIn();
  const leaving = useRef(false);
  const open = signedIn && draft.planFirst && progress.planSeen === true;
  if (!open) return <Redirect href="/onboarding" />;
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    // Not kept on the phone: the saving screen says it, and tries again (the offer has been seen, so it is not shown again).
    profile.finish().catch((error: unknown) => {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      update({ offered: true });
      router.replace('/onboarding/saving');
    });
  };
  // The plans opened: only then is it seen, and counted.
  const shown = () => {
    track('PAYWALL_VIEWED', { source: 'OTHER' });
    update({ offered: true });
  };
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <Paywall offer={{ onShown: shown, onClose: close }} />
    </>
  );
}
