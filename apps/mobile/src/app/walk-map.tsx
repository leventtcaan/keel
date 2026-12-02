import { Redirect } from 'expo-router';

/**
 * The walk map left the product (ADR-254 #1): an old link to it opens Today's walk. Its screen and tests stay until their removal is
 * approved (K1); no way leads to it from here.
 */
export default function WalkMapRoute() {
  return <Redirect href="/walk" />;
}
