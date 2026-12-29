/** How long the phone waits for the server to see a purchase, and when the trial reminder comes (K-707), from data/parameters/subscription.json (ADR-029, ADR-057 D2). */
import params from '../../../../data/parameters/subscription.json';

type Parameter = { key: string; value: unknown };
/** One parameter of subscription.json by its key; throws when the file has none (a typo is never a silent default). */
export function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`subscription.json has no ${key}`);
  return found.value as T;
}

export const subscriptionParams = {
  confirmAttempts: param<number>('subscription_confirm_attempts'),
  confirmIntervalMs: param<number>('subscription_confirm_interval_ms'),
  trialReminderDaysBefore: param<number>('trial_reminder_days_before'),
  trialReminderHour: param<number>('trial_reminder_hour'),
  /** "Save X%" shows only from this saving up (saving.ts, ADR-072 Ek 3). */
  savingBadgeMinPercent: param<number>('saving_badge_min_percent'),
  /** The header the phone lists its features in, and the token for a locked call (K-1202); the server reads the same from quota.yaml. */
  clientFeaturesHeader: param<string>('client_features_header'),
  lockedCallsToken: param<string>('locked_calls_feature_token'),
  moves102Token: param<string>('moves_102_feature_token'),
  /** The rule-based coach's answer is shown by this build (ADR-279 #7). */
  freeCoachToken: param<string>('free_coach_feature_token'),
  /** The token for the names of the moves done with nothing but the body (K-1593). */
  movesBodyweightToken: param<string>('moves_bodyweight_feature_token'),
  /** The header the phone says its version and build in (K-1487); the server reads the same from quota.yaml. */
  appVersionHeader: param<string>('app_version_header'),
  /** From this many meals typed by hand in a day, a photo or text is suggested, while the AI is on (ADR-091 #1). */
  photoSuggestionAfterManualMeals: param<number>('photo_suggestion_after_manual_meals'),
};
