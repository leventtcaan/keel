/**
 * Logging a meal by photo or sentence needs the AI, which is off in production (ADR-080 #4) and so is its screen: the meal photo is
 * one of the screens taken away (navigation/tabs RETIRED, K-909, K-1277). It is available when that screen is back on the surface, so there is
 * one place to switch it on, and the upgrade moment of the meal log (ADR-091 #1, K-1202) cannot offer a way that leads nowhere.
 */
import { RETIRED } from '@/navigation/tabs';

export function aiLoggingAvailable(retired: readonly string[] = RETIRED): boolean {
  return !retired.includes('meal-photo');
}
