/**
 * A reminder that opens the thing it is about (K-1278, ADR-098 #5): the meal reminder carries the slot it asks about, and a tap on it,
 * from a closed app or an open one, goes to meal logging on that slot. What a tap brings is data from outside the app: only a meal
 * slot this app scheduled is followed; anything else opens nothing. Pure, with the phone's notification library behind TapSource.
 */
import type { components } from '@/api/schema';

type MealSlot = components['schemas']['MealSlot'];

/** Where a reminder opens when it is tapped: meal logging, on its slot. */
export type Opens = { pathname: '/meal'; slot: MealSlot };
export type Destination = { pathname: '/meal'; params: { slot: MealSlot } };

const SLOTS: readonly MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

/** The notification's data as `opens`, or none when it is not a meal slot of ours. */
export function opensOf(data: unknown): Opens | null {
  if (typeof data !== 'object' || data === null || !('opens' in data)) return null;
  const opens = (data as { opens: unknown }).opens;
  if (typeof opens !== 'object' || opens === null) return null;
  const { pathname, slot } = opens as { pathname?: unknown; slot?: unknown };
  return pathname === '/meal' && SLOTS.includes(slot as MealSlot) ? { pathname, slot: slot as MealSlot } : null;
}

export const destinationOf = (opens: Opens): Destination => ({ pathname: opens.pathname, params: { slot: opens.slot } });

/** The phone's taps on notifications: the one that started the app, the ones while it runs, and clearing the first once it is used. */
export type TapSource = {
  last(): unknown;
  onTap(listener: (data: unknown) => void): () => void;
  clear(): void;
};

/** Follows the tap that started the app (once) and every tap after it, until the returned function is called. */
export function openOnTap(source: TapSource, go: (destination: Destination) => void): () => void {
  const follow = (data: unknown) => {
    const opens = opensOf(data);
    if (opens !== null) go(destinationOf(opens));
  };
  const started = source.last();
  if (started !== null && started !== undefined) {
    follow(started);
    source.clear();
  }
  return source.onTap(follow);
}
