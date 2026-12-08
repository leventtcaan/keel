/**
 * Whether a weight is one a weigh-in keeps (K-1490): from the lowest body weight the app takes (the onboarding weight wheel's
 * first row, `weight_wheel.min_kg`) up to what the server keeps (`weigh_in_max_kg`). A decimal point slipped ("8.7" for 87)
 * is no weigh-in: kept, it would pull the trend and the weekly call.
 */
import { onboardingParams } from '@/onboarding/params';

export const WEIGH_IN_MIN_KG = onboardingParams.weightWheel.min_kg;

export function keptWeighInKg(kg: number | null, maxKg = onboardingParams.weighInMaxKg, minKg = WEIGH_IN_MIN_KG): kg is number {
  return kg !== null && kg >= minKg && kg <= maxKg;
}
