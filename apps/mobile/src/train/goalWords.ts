import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { UnitSystem } from '@/units/units';

import { repCount } from './reps';
import { setText } from './session';

type Schemas = components['schemas'];

/**
 * A move's target in words (K-1207; ADR-075 #1), all of it the server's, for a screen reader: after a session of it, the next set to beat
 * (nextLoadKg × nextReps) and last time's best set (lastBestSet); before one, the load to start from over the range; with no load known,
 * the range alone. `lastTime` is also written on the page, only with a last time and no target: the boxes start from it and nothing else
 * says so (K-1556).
 */
export function goalWords(planned: Schemas['PlannedExercise'], move: Schemas['Exercise'], units: UnitSystem): { said: string; lastTime: string | null } {
  const range = repCount(planned.reps);
  const best = planned.lastBestSet;
  const say = (...parts: (string | null)[]) => parts.filter((part) => part !== null).join('. ');
  // No target (a first session, or a move swapped in): the weight is the person's to pick (ADR-075 #3, Ek 8), unless the body is the
  // load: a bodyweight move, and one with an added load that starts at the body alone (K-1013, the pull-up), have none to pick.
  if (planned.nextLoadKg === undefined) {
    const reps = t('workout.goal.reps', { reps: range });
    const pick = move.load === 'EXTERNAL' ? t('workout.goal.pick') : null;
    if (best === undefined) return { said: say(t('workout.goal.first'), reps, pick), lastTime: null };
    const lastTime = t('workout.goal.lastTime', { set: setText(best, move, units) });
    return { said: say(reps, lastTime, pick), lastTime };
  }
  if (best === undefined) return { said: say(t('workout.goal.start'), setText({ loadKg: planned.nextLoadKg, reps: range }, move, units)), lastTime: null };
  const target = { loadKg: planned.nextLoadKg, reps: planned.nextReps ?? range };
  // The target is the set of last time (a load held): it is matched, not beaten, and last time is not said twice.
  if (target.loadKg === best.loadKg && target.reps === best.reps) return { said: say(t('workout.goal.again'), setText(target, move, units)), lastTime: null };
  return { said: say(t('workout.goal.beat'), setText(target, move, units), t('workout.goal.last', { set: setText(best, move, units) })), lastTime: null };
}
