/** The share stickers (K-975), from data/parameters/share.json (ADR-029: parameters the phone reads). */
import params from '../../../../data/parameters/share.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`share.json has no ${key}`);
  return found.value as T;
}

export const shareParams = {
  storyWidth: param<number>('story_width_px'),
  storyHeight: param<number>('story_height_px'),
  cardHeight: param<number>('card_height_px'),
  storyVideoSeconds: param<number>('story_video_max_seconds'),
  progressLifts: param<number>('progress_lifts'),
  /** The weekly calls that may be a card, by copy key (ADR-076 Ek 2). */
  callCardKeys: param<string[]>('call_card_keys'),
  /** The only facts a call card's reason may count with: the plan's and the sessions' counts, never a weight or a calorie. */
  callCardReasonNumbers: param<string[]>('call_card_reason_numbers'),
  /** The only reasons a call card may give, by rule: the plan and the lifts; none about the body, the food or the scale. */
  callCardReasonRules: param<string[]>('call_card_reason_rules'),
};
