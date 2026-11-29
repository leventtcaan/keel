/** The reminders' timing, from data/parameters/notifications.json (ADR-029: parameters the phone reads; K-410). */
import params from '../../../../data/parameters/notifications.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`notifications.json has no ${key}`);
  return found.value as T;
}

export const notificationParams = {
  trainingLeadMinutes: param<number>('training_reminder_lead_minutes'),
  checkInTime: param<string>('check_in_reminder_time'),
  /** The usual training time the reminder goes by when the user gave none (K-1060). */
  defaultTrainingTime: param<string>('default_training_time'),
  quietDays: param<number>('quiet_days'),
  cueMaxChars: param<number>('cue_max_chars'),
  restResumeWeeks: param<number>('rest_resume_weeks'),
  /** The meal reminder, the fourth kind (ADR-090 #2): learned from the logs of a window, at most a few a day. */
  mealWindowDays: param<number>('meal_reminder_window_days'),
  mealMinLogs: param<number>('meal_reminder_min_logs'),
  mealMaxPerDay: param<number>('meal_reminder_max_per_day'),
  mealAfterMinutes: param<number>('meal_reminder_after_minutes'),
  mealDaysAhead: param<number>('meal_reminder_days_ahead'),
  /** The evening walk nudge (K-1216), a fifth kind behind a flag: OFF until the product owner decides. */
  walkNudgeEnabled: param<boolean>('walk_nudge_enabled'),
  walkNudgeTime: param<string>('walk_nudge_time'),
  walkNudgeMinRemaining: param<number>('walk_nudge_min_remaining_steps'),
  /** ADR-120: today's training weekday by date this far ahead; the training time learned from the sessions of a window. */
  planDaysAhead: param<number>('plan_days_ahead'),
  trainingRhythmWindowDays: param<number>('training_rhythm_window_days'),
  trainingRhythmMinSessions: param<number>('training_rhythm_min_sessions'),
  /** ADR-120 #5: the weigh-in morning; its time learned from the weigh-ins of a window, else this one. */
  weighInRhythmWindowDays: param<number>('weigh_in_rhythm_window_days'),
  weighInRhythmMinLogs: param<number>('weigh_in_rhythm_min_logs'),
  weighInReminderTime: param<string>('weigh_in_reminder_time'),
  /** A learned time is rounded to this many minutes (ADR-120). */
  rhythmRoundMinutes: param<number>('rhythm_round_minutes'),
};
