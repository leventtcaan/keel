/**
 * A meal read from words (ADR-277 #3, #8; K-1480): the server's draft of the database's foods, their energy and protein the database's
 * ranges. Saving logs it the way the meal form does (the offline queue, POST /v1/meals, a clientId and the time made then); it can be
 * handed to the meal screen to change. Nothing is written before the person saves, and nothing of it is kept on the phone.
 * No screen draws it since the coach is gone (K-1591); a meal from words or a photo (K-1592) does.
 */
import type { components } from '@/api/schema';
import { newClientId } from '@/sync/send';
import { localDay } from '@/today/today';

import { eatenAtFor } from './dayLabel';
import type { HandedMeal } from './handoff';

type Schemas = components['schemas'];

export type MealDraft = Schemas['CoachMealDraft'];

/**
 * A meal to choose (K-1484): the foods the server found, an amount only where it was sure, no energy; nothing is saved from it — the
 * meal screen opens with the picks and the amount is chosen there.
 */
export type MealPick = Schemas['CoachMealPickDraft'];

/** The answer's meal drafts, in order; a kind this app does not know shows nothing (contract CoachAnswer.drafts). */
export function mealDrafts(drafts: Schemas['CoachDraft'][] | undefined): MealDraft[] {
  return (drafts ?? []).filter((draft): draft is MealDraft => draft.kind === 'MEAL');
}

/** The answer's meals to choose, in order. */
export function mealPicks(drafts: Schemas['CoachDraft'][] | undefined): MealPick[] {
  return (drafts ?? []).filter((draft): draft is MealPick => draft.kind === 'MEAL_PICK');
}

/** The meal the form logs for these foods (MealItems' save): a new clientId, eaten now on today's date, the draft's slot and items. */
export function newMealOf(draft: MealDraft, now: Date): Schemas['NewMeal'] {
  return {
    clientId: newClientId(),
    eatenAt: eatenAtFor(localDay(now), draft.slot, now),
    slot: draft.slot,
    items: draft.items.map((item) => ({ foodId: item.foodId, amount: item.amount })),
  };
}

/** The draft as the meal screen takes a meal handed to it (in memory, V3): each food in its measure, to change there. */
export function handedOf(draft: MealDraft): HandedMeal {
  return draft.items.map((item) => ({ foodId: item.foodId, name: item.name, quantity: item.amount.quantity, unit: item.amount.unit }));
}
