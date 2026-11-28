import { Redirect } from 'expo-router';

/**
 * A link to a route that is not there (the screens taken off, K-1277, an old keel:// link): This week, not the router's
 * "Unmatched Route" page. The root layout's guards then decide where "/" goes (sign-in, onboarding, the tabs).
 */
export default function NotFound() {
  return <Redirect href="/" />;
}
