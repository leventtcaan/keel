/**
 * A meal the coach drafted (ADR-277 #3, #8; K-1480): the server's draft of the database's foods, their energy and protein the
 * database's ranges. Save logs it the way the meal form does (the offline queue, POST /v1/meals, a clientId and the time made then);
 * Edit hands it to the meal screen. Nothing is written before Save, and nothing of it is kept on the phone.
 */
import type { components } from '@/api/schema';
import { eatenAtFor } from '@/food/dayLabel';
import type { HandedMeal } from '@/food/handoff';
import { newClientId } from '@/sync/send';
import { localDay } from '@/today/today';

type Schemas = components['schemas'];

export type MealDraft = Schemas['CoachMealDraft'];

/** The answer's meal drafts, in order; a kind this app does not know shows nothing (contract CoachAnswer.drafts). */
export function mealDrafts(drafts: Schemas['CoachDraft'][] | undefined): MealDraft[] {
  return (drafts ?? []).filter((draft): draft is MealDraft => draft.kind === 'MEAL');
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
