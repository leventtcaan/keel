/** The progress photo capture's limits, from data/parameters/photos.json (ADR-029: parameters the phone reads). */
import params from '../../../../data/parameters/photos.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`photos.json has no ${key}`);
  return found.value as T;
}

export const photoParams = {
  levelToleranceDeg: param<number>('photo_level_tolerance_deg'),
  ghostOpacity: param<number>('photo_ghost_opacity'),
  timerSeconds: param<number>('photo_timer_seconds'),
  jpegQuality: param<number>('photo_jpeg_quality'),
  levelUpdateMs: param<number>('photo_level_update_ms'),
  levelExitDeg: param<number>('photo_level_exit_deg'),
  levelSmoothing: param<number>('photo_level_smoothing'),
  timerOptions: param<number[]>('photo_timer_options'),
  timerHandSeconds: param<number>('photo_timer_hand_seconds'),
  compareSlideStep: param<number>('compare_slide_step'),
  timelineFrameMs: param<number>('compare_timeline_frame_ms'),
  /** The gaps between photos a person can choose (ADR-220 #2, H1 2.5); the default is onboarding.json's photo_interval_weeks. */
  intervalChoices: param<number[]>('photo_interval_choices_weeks'),
};
