/**
 * What the phone says it can show (ADR-091 Ek 1, K-1202). The server holds a call back, and refuses its detail with 403
 * ENTITLEMENT_REQUIRED, only for a phone that lists `locked-calls`: the 1.0 phone does not, and keeps reading every call in full.
 * The names are parameters (K2), not literals; the server reads the same from data/parameters/quota.yaml.
 */
import { subscriptionParams } from '@/subscription/params';

export const clientFeatures = {
  header: subscriptionParams.clientFeaturesHeader,
  lockedCalls: subscriptionParams.lockedCallsToken,
  /** The 1.0.2 catalog additions' names are in this build (K-1447, ADR-180 Ek 1): they may be offered as swaps. */
  moves102: subscriptionParams.moves102Token,
  /** The rule-based coach's answer (CoachAnswer.free) is shown by this build (ADR-279 #7): without a subscription the coach answers from it. */
  freeCoach: subscriptionParams.freeCoachToken,
  /** The names of the moves done with nothing but the body (K-1593), which a bodyweight program has. */
  movesBodyweight: subscriptionParams.movesBodyweightToken,
};

/** The header's value: every feature this phone shows, comma separated. */
export const clientFeaturesValue = [clientFeatures.lockedCalls, clientFeatures.moves102, clientFeatures.freeCoach, clientFeatures.movesBodyweight].join(',');
