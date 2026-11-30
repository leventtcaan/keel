/**
 * How a logged meal was made, for MEAL_LOGGED's `source` (ADR-230 #3): never what it held. A recipe in it counts as RECIPE, then a
 * food of the person's own as OWN_FOOD, then a favourite as FAVORITE; otherwise the way it was reached (search, recent, photo…).
 * Only the item ids are read, to tell which kind each is.
 */
import type { components } from '@/api/schema';

type EventSource = components['schemas']['EventSource'];

const RECIPE = 'recipe:';

export function mealSource(
  foodIds: readonly string[],
  reached: EventSource,
  { own, favorites }: { own: (foodId: string) => boolean; favorites: ReadonlySet<string> },
): EventSource {
  if (foodIds.some((id) => id.startsWith(RECIPE))) return 'RECIPE';
  if (foodIds.some(own)) return 'OWN_FOOD';
  if (foodIds.some((id) => favorites.has(id))) return 'FAVORITE';
  return reached;
}
