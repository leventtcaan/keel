/**
 * A reminder that opens the thing it is about (K-1278, ADR-098 #5): the meal reminder carries the slot it asks about, and a tap on it,
 * from a closed app or an open one, goes to meal logging on that slot; every other kind opens its own place (ADR-120 #1). What a tap
 * brings is data from outside the app: only a place this app scheduled is followed; anything else opens nothing. Pure, with the phone's notification library behind TapSource.
 */
import type { components } from '@/api/schema';

type MealSlot = components['schemas']['MealSlot'];

/** The places a reminder opens without a slot (ADR-120 #1): the Train tab, the check-in, Today, the walk, the weigh-in. */
const PLACES = ['/train', '/check-in', '/', '/walk', '/weigh-in', '/progress'] as const;
type Place = (typeof PLACES)[number];

/** Where a reminder opens when it is tapped: meal logging on its slot, or one of the places. */
export type Opens = { pathname: '/meal'; slot: MealSlot } | { pathname: Place };
export type Destination = { pathname: '/meal'; params: { slot: MealSlot } } | { pathname: Exclude<Place, '/check-in'> | '/weekly-update' };

const SLOTS: readonly MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

/** The notification's data as `opens`, or none when it is not a place of ours (a meal with a slot of ours; a place with nothing more). */
export function opensOf(data: unknown): Opens | null {
  if (typeof data !== 'object' || data === null || !('opens' in data)) return null;
  const opens = (data as { opens: unknown }).opens;
  if (typeof opens !== 'object' || opens === null) return null;
  const { pathname, slot, ...rest } = opens as { pathname?: unknown; slot?: unknown };
  if (Object.keys(rest).length > 0) return null;
  if (pathname === '/meal') return SLOTS.includes(slot as MealSlot) ? { pathname, slot: slot as MealSlot } : null;
  return slot === undefined && PLACES.includes(pathname as Place) ? { pathname: pathname as Place } : null;
}

/** The check-in's reminder opens the weekly update (K-1589): turned here, so a reminder an earlier version scheduled goes there too. */
export function destinationOf(opens: Opens): Destination {
  if (opens.pathname === '/meal') return { pathname: opens.pathname, params: { slot: opens.slot } };
  return { pathname: opens.pathname === '/check-in' ? '/weekly-update' : opens.pathname };
}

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
