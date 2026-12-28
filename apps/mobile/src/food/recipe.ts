/**
 * Recipes on the phone (K-1587, ADR-034): the ingredients are typed here, the numbers are the server's estimate of them (U1). While a
 * recipe is being put together a portion's share is worked out as the server will answer it (FoodRanges.share): outward, so the range
 * never promises more than it knows (U5).
 */
import type { components } from '@/api/schema';

import { type DraftItem, PORTION, addRecipe } from './draft';

type Schemas = components['schemas'];
type Range = Schemas['KcalRange'];
type Shares = { kcal: Range; proteinG: Range; carbsG?: Range; fatG?: Range };

const share = (range: Range, portions: number): Range => ({ low: Math.floor(range.low / portions), high: Math.ceil(range.high / portions) });

/** One portion's ranges of a whole recipe's. */
export function shareOf(whole: Shares, portions: number): Shares {
  return {
    kcal: share(whole.kcal, portions),
    proteinG: share(whole.proteinG, portions),
    ...(whole.carbsG === undefined ? {} : { carbsG: share(whole.carbsG, portions) }),
    ...(whole.fatG === undefined ? {} : { fatG: share(whole.fatG, portions) }),
  };
}

/** A portion of it cannot be worked out any more: an ingredient left the food database. */
export const isUnavailable = (recipe: Schemas['Recipe']): boolean => recipe.perPortion === undefined || (recipe.unavailable ?? []).length > 0;

/** What one tap logs, and what the portion step opens on: one portion. */
export const ONE_PORTION = { quantity: 1, unit: PORTION };
export const portionOfRecipe = (recipe: Schemas['Recipe']): DraftItem[] => addRecipe([], recipe).map((item) => ({ ...item, quantity: String(ONE_PORTION.quantity) }));
