/**
 * What the paywall says once the server sees the subscription (K-1256, ADR-091 Ek 2 #6): the weekly calls always, and meal reading only
 * while its screen is on the surface (food/aiLogging.ts), never a feature that is retired. The coach is gone (K-1591): never named.
 */
import { t } from '@/copy';
import { RETIRED } from '@/navigation/tabs';
import { subscribedLine, trialLine } from '@/subscription/words';

test.each([
  ['meal reading on', [], 'subscription.subscribed.meals'],
  ['meal reading retired', ['meal-photo'], 'subscription.subscribed.calls'],
  ['today (meal-photo retired)', RETIRED, 'subscription.subscribed.calls'],
])('%s: the line names only what is on, never the coach', (_case, retired, key) => {
  expect(subscribedLine(retired)).toBe(t(key));
  expect(subscribedLine(retired)).not.toMatch(/coach/i);
  expect(trialLine('2026-10-11T09:00:00Z', retired)).not.toMatch(/coach/i);
});
