import type { ReactNode } from 'react';

import type { components } from '@/api/schema';
import { Card } from '@/components/Card';
import type { UnitSystem } from '@/units/units';
import type { WalkRead } from '@/walks/read';

import { FoodLine } from './FoodLine';
import { TargetsLine } from './TargetsLine';
import { TodayNumbers } from './TodayNumbers';
import { type WeightRead, proteinNumber, stepsNumber, weightNumber } from './numbers';
import type { Loaded } from './today';

type Schemas = components['schemas'];

type Props = {
  budget: Loaded<Schemas['DayBudget']>;
  targets: Loaded<Schemas['Targets']>;
  /** Today's steps as Apple Health counts them; null when Health was not read. */
  stepsToday?: number | null;
  /** The starting plan's targets, read only before the first call (the steps target then). */
  starting?: Loaded<Schemas['StartingTarget']>;
  weight?: WeightRead;
  /** The steps left as a walk (K-1216); none, nothing is shown. */
  walk?: WalkRead | null;
  units: UnitSystem;
  /** The hero says the weigh-ins (its counter, or the first week's count): no second "1 of 7" here (ADR-111 Ek 3 #2). */
  weighInsInHero?: boolean;
  /** Right under the steps tile while it says "Not counted": the way to count them (ADR-271), the screen's. */
  stepsCall?: ReactNode;
};

/**
 * Today's numbers, in one card high on This week (K-1206): the food line (what is left, "Log"), and under it protein, steps and the
 * weight trend. At most four numbers. Where the food line has no budget to show (no consent, none, not read), the other numbers
 * stand in a card of their own; none to show, none drawn.
 */
export function TodayBlock({ budget, targets, starting, stepsToday, weight, walk = null, units, weighInsInHero = false, stepsCall = null }: Props) {
  const read = weightNumber(weight, units);
  const weightShown = weighInsInHero && read?.kind === 'waiting' ? null : read;
  // The targets in force and the way to set one's own (ADR-110 #2): under the numbers that count against them.
  const protein = proteinNumber(budget)?.target ?? (targets.state === 'ready' ? (targets.value.proteinG ?? null) : null);
  const steps = stepsNumber(targets, starting, stepsToday)?.target ?? null;
  // Before the first call the starting target stands in, so the line says the same three numbers in every state (ADR-111 Ek 3 #3).
  // The budget's own target when Targets did not come: the line is the one way to change it (ADR-270), so it does not wait for steps.
  const kcal =
    targets.state === 'ready'
      ? (targets.value.targetKcal ?? null)
      : starting?.state === 'ready'
        ? starting.value.targetKcal
        : budget.state === 'ready' && budget.value.targetKcal > 0
          ? budget.value.targetKcal
          : null;
  const line = <TargetsLine kcal={kcal} proteinG={protein} steps={steps} />;
  const numbers = (
    <>
      <TodayNumbers protein={proteinNumber(budget)} steps={stepsNumber(targets, starting, stepsToday)} weight={weightShown} walk={walk} units={units} stepsCall={stepsCall} />
      {line}
    </>
  );
  const empty = proteinNumber(budget) === null && stepsNumber(targets, starting, stepsToday) === null && weightShown === null;
  if (budget.state === 'ready') return <FoodLine budget={budget} footer={numbers} />;
  return (
    <>
      <FoodLine budget={budget} />
      {empty ? null : <Card>{numbers}</Card>}
    </>
  );
}
