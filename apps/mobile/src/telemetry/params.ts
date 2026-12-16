/** What the phone's counting and error reports are bounded by (ADR-230 #4, #9, #10), from data/parameters/telemetry.json (K2). */
import params from '../../../../data/parameters/telemetry.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`telemetry.json has no ${key}`);
  return found.value as T;
}

export type TelemetryParams = {
  maxRows: number;
  maxAgeDays: number;
  flushThreshold: number;
  eventsPerPost: number;
  errorsPerPost: number;
  nameMaxChars: number;
  messageMaxChars: number;
  frameMaxChars: number;
  maxFrames: number;
  screenMaxChars: number;
  callFeedbackRemembered: number;
  feedbackMaxChars: number;
  feedbackCountFromChars: number;
  /** ADR-280 #6: the source answer and the AdServices token to RevenueCat; off until the owner decides. */
  storeAttribution: boolean;
};

export const telemetryParams: TelemetryParams = {
  maxRows: param<number>('telemetry_queue_max_rows'),
  maxAgeDays: param<number>('telemetry_queue_max_age_days'),
  flushThreshold: param<number>('telemetry_flush_threshold'),
  eventsPerPost: param<number>('telemetry_events_per_post'),
  errorsPerPost: param<number>('telemetry_errors_per_post'),
  nameMaxChars: param<number>('telemetry_error_name_max_chars'),
  messageMaxChars: param<number>('telemetry_error_message_max_chars'),
  frameMaxChars: param<number>('telemetry_error_frame_max_chars'),
  maxFrames: param<number>('telemetry_error_max_frames'),
  screenMaxChars: param<number>('telemetry_screen_max_chars'),
  callFeedbackRemembered: param<number>('telemetry_call_feedback_remembered'),
  feedbackMaxChars: param<number>('telemetry_feedback_max_chars'),
  feedbackCountFromChars: param<number>('telemetry_feedback_count_from_chars'),
  storeAttribution: param<boolean>('telemetry_store_attribution'),
};
