/**
 * The coach's other drafts (ADR-277 #3, #8; K-1481): a weigh-in, sets, sets whose move is picked, cardio, today's swap and something to
 * remember, each checked on the server (every number the person's own) and kept nowhere. Save sends each the way the app's own form
 * does — the offline queue's weigh-in, set or cardio record, the swap sheet's POST /v1/program/swap, "Remember this" — with a clientId and
 * the time made then; a number in the person's unit is read in kg as the forms read it. Nothing is written before Save.
 */
import type { components } from '@/api/schema';
import { newClientId } from '@/sync/send';
import { parseLoadKg, parseWeightKg, type UnitSystem } from '@/units/units';
import { WEIGH_IN_MIN_KG, keptWeighInKg } from '@/weighIn/kept';

type Schemas = components['schemas'];

export type WeighInDraft = Schemas['CoachWeighInDraft'];
export type SetsDraft = Schemas['CoachSetsDraft'];
export type SetsPick = Schemas['CoachSetsPickDraft'];
export type CardioDraft = Schemas['CoachCardioDraft'];
export type SwapDraft = Schemas['CoachSwapDraft'];
export type MemoryDraft = Schemas['CoachMemoryDraft'];
export type EntryDraft = WeighInDraft | SetsDraft | SetsPick | CardioDraft | SwapDraft | MemoryDraft;

const KINDS: readonly string[] = ['WEIGH_IN', 'SETS', 'SETS_PICK', 'CARDIO', 'SWAP', 'MEMORY'];

/** The answer's drafts of these kinds, in order; a kind this app does not know shows nothing (contract CoachAnswer.drafts). */
export function entryDrafts(drafts: Schemas['CoachDraft'][] | undefined): EntryDraft[] {
  return (drafts ?? []).filter((draft): draft is EntryDraft => KINDS.includes(draft.kind));
}

/** The units a number is in: the person's own word when they wrote one, else the app's setting. */
export function systemOf(unit: 'kg' | 'lb' | undefined, units: UnitSystem): UnitSystem {
  return unit === undefined ? units : unit === 'kg' ? 'METRIC' : 'IMPERIAL';
}

/** The weigh-in in kg as the weigh-in screen reads a typed weight (its unit, the stored decimals); null when it cannot be one (K-1490). */
export function weighInKg(draft: WeighInDraft, units: UnitSystem, maxKg: number, minKg = WEIGH_IN_MIN_KG): number | null {
  const kg = parseWeightKg(String(draft.weight), systemOf(draft.unit, units));
  return keptWeighInKg(kg, maxKg, minKg) ? kg : null;
}

/** The weigh-in the screen saves for this weight: a new clientId, measured now, typed in the app. */
export function newWeighInOf(kg: number, now: Date): Schemas['NewWeighIn'] {
  return { clientId: newClientId(), measuredAt: now.toISOString(), kg, source: 'MANUAL' };
}

/** Each set as the workout logs it: a new clientId, the move, a working set, the load in kg as the set entry reads it, the reps. */
export function newSetsOf(exerciseId: string, draft: Pick<SetsDraft, 'setType' | 'sets'>, units: UnitSystem): Schemas['NewSet'][] | null {
  const sets = draft.sets.map((set) => {
    const loadKg = parseLoadKg(String(set.load), systemOf(set.unit, units));
    return loadKg === null ? null : { clientId: newClientId(), exerciseId, setType: draft.setType, loadKg, reps: set.reps, side: 'BOTH' as const };
  });
  return sets.some((set) => set === null) ? null : (sets as Schemas['NewSet'][]);
}

/** The sets of one load and reps together, in order: "3 × 8 at 80 kg". */
export function setGroups(sets: SetsDraft['sets']): { count: number; load: number; unit?: 'kg' | 'lb'; reps: number }[] {
  const groups: { count: number; load: number; unit?: 'kg' | 'lb'; reps: number }[] = [];
  for (const set of sets) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last.load === set.load && last.reps === set.reps && last.unit === set.unit) last.count += 1;
    else groups.push({ count: 1, load: set.load, ...(set.unit === undefined ? {} : { unit: set.unit }), reps: set.reps });
  }
  return groups;
}

/** The swap the swap sheet sends for today. */
export function swapOf(draft: SwapDraft): Schemas['MoveSwap'] {
  return { programDayId: draft.programDayId, exerciseId: draft.exerciseId, to: draft.to, scope: 'TODAY' };
}
