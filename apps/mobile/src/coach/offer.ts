/**
 * The way from the coach to the plans (ADR-279 #5, #9): opened only on a tap (ADR-057 D5), and named as the coach's so the plans count
 * where they were opened from (EventSource COACH).
 */
import { router } from 'expo-router';

/** The plans' `from` for the coach. */
export const COACH_SOURCE = 'coach';

export function openPlansFromCoach() {
  router.push({ pathname: '/paywall', params: { from: COACH_SOURCE } });
}
