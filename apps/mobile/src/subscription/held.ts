/**
 * The plan the person is on, named with its price (ADR-272): the server keeps the subscription's state and its date, not its product,
 * so the name and price come from the store on this phone (RevenueCat's CustomerInfo and the offering, the installed 10.11.0). Only
 * for a subscription still on the App Store (hasStoreSubscription); anything not read is no line, never a guess.
 */
import { useEffect, useState } from 'react';

import type { components } from '@/api/schema';
import { t } from '@/copy';

import { hasStoreSubscription } from './status';
import type { HeldPlan, SubscriptionStore } from './store';

type Subscription = components['schemas']['Subscription'];

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

export async function readHeldPlan(store: SubscriptionStore, subscription: Subscription, report: (problem: { name: string }) => void): Promise<HeldPlan | null> {
  if (!store.available || store.held === undefined || !hasStoreSubscription(subscription)) return null;
  try {
    await store.identify(subscription.appUserId);
    return await store.held();
  } catch (error) {
    report({ name: nameOf(error) });
    return null;
  }
}

/** "Yearly plan, $59.99 a year". */
export const heldPlanWords = (plan: HeldPlan): string => t(`settings.subscription.plan.${plan.period}`, { price: plan.price });

/** The plan for the subscription on screen, read again whenever the subscription read changes (a return from Apple's page). */
export function useHeldPlan(store: SubscriptionStore, subscription: Subscription | null, report: (problem: { name: string }) => void): HeldPlan | null {
  const [held, setHeld] = useState<{ for: Subscription; plan: HeldPlan | null } | null>(null);
  useEffect(() => {
    if (subscription === null) return;
    let live = true;
    void readHeldPlan(store, subscription, report).then((plan) => {
      if (live) setHeld({ for: subscription, plan });
    });
    return () => {
      live = false;
    };
  }, [store, subscription, report]);
  return held !== null && held.for === subscription ? held.plan : null;
}
