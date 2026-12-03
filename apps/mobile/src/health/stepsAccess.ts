/**
 * What can count the steps while none are counted (ADR-271): the weekly call's steps part reads them, so "Not counted" leaves it
 * unmeasured. One way is offered, the first that can work: Apple Health when it is in this build and not connected (it holds the
 * watch's and the iPhone's counts); else the iPhone's own counter (Motion & Fitness) when it was not asked yet; else, refused,
 * iOS Settings, where only the person can turn it back on. Nothing without the health data consent: steps are health data and the
 * consent line on This week asks first (ADR-072 Ek 1). Nothing where neither source can be (a simulator, an iPad).
 */
import type { ConsentKind } from '@/consent/consents';

import type { HealthAccess } from './health';
import type { MotionAccess } from './phoneSteps';

export type StepsWay = 'health' | 'motion' | 'motionOff' | null;

type Deps = {
  health: Pick<HealthAccess, 'available'>;
  consents: { granted(kind: ConsentKind): Promise<boolean> };
  motion: Pick<MotionAccess, 'state'>;
};

export async function stepsWay({ health, consents, motion }: Deps): Promise<StepsWay> {
  if (!(await consents.granted('HEALTH_DATA'))) return null;
  if (health.available && !(await consents.granted('APPLE_HEALTH'))) return 'health';
  const state = await motion.state();
  if (state === 'undetermined') return 'motion';
  if (state === 'denied') return 'motionOff';
  return null;
}
