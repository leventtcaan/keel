/**
 * On which sets the workout asks how many more reps were possible (K-1585). The strength trend reads the answers of compound moves;
 * asked on their last two sets it still sees a real drop, asked on the last alone it misses too many (K-1584, LastSetRirTests on the
 * server). No decision reads an isolation move's. Until a move's weight is found every set is asked: the next weight is offered from the
 * answer (calibration.ts). Always skippable, and a skipped answer is sent as none.
 */
import type { components } from '@/api/schema';

import { workoutParams } from './params';

type Kind = components['schemas']['Exercise']['kind'];

/** `set` counts from 0; a one-sided move's sides are one set, each side asked. */
export function asksRepsLeft({ kind, set, sets, weightUnknown }: { kind: Kind | undefined; set: number; sets: number; weightUnknown: boolean }): boolean {
  if (weightUnknown) return true;
  if (kind === 'ISOLATION') return false;
  return set >= sets - workoutParams.rirAskedLastSets;
}
