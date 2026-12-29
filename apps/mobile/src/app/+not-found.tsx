import { Redirect } from 'expo-router';

import { useOnboarding, useSignedIn } from '@/services/ServicesProvider';

/**
 * A link to a route that is not there (the screens taken off, K-1277, an old keel:// link): Today, not the router's "Unmatched Route"
 * page. Where Today is not open yet the root layout's guards refuse it and the page would stay empty (K-1591), so each state has its own.
 */
export default function NotFound() {
  const signedIn = useSignedIn();
  const onboarding = useOnboarding();
  if (!signedIn) return <Redirect href="/welcome" />;
  if (onboarding === 'done') return <Redirect href="/" />;
  return <Redirect href={onboarding === 'unknown' ? '/checking' : '/onboarding'} />;
}
