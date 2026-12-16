/**
 * The example calls before sign-in (ADR-281), from data/demo/demo-calls.json: each is a week of a golden journey, and
 * DemoCallsTests (the server's engine tests) holds every number and call in it to that journey. The phone runs no rule
 * here and asks no server: it shows what the engine was proved to call (U1).
 */
import demo from '../../../../data/demo/demo-calls.json';

export type DemoCall = {
  id: 'flatWeek' | 'planHalf' | 'twoFlat';
  /** The weekly averages up to the call, in kilograms (shown in the person's units). */
  weeksKg: number[];
  /** The call's type and its deciding rule: the real call's copy keys (decision.<call>…, decision.rule.<reason>). */
  call: 'no_decision_yet' | 'fix_adherence' | 'adjust_calories';
  reason: string;
  /** A calorie step, when the call changes the target (U5: the step is one number). */
  kcalStep?: number;
};

export const DEMO_CALLS: readonly DemoCall[] = demo.calls.map(({ id, weeksKg, call, reason, ...rest }) => ({
  id: id as DemoCall['id'],
  weeksKg,
  call: call as DemoCall['call'],
  reason,
  ...('kcalStep' in rest && typeof rest.kcalStep === 'number' ? { kcalStep: rest.kcalStep } : {}),
}));
