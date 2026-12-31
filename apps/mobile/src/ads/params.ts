/** The ad under a finished workout (K-1554, ADR-283), from data/parameters/ads.json (K2). */
import params from '../../../../data/parameters/ads.json';

function param<T>(key: string): T {
  const found = (params.parameters as { key: string; value: unknown }[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`ads.json has no ${key}`);
  return found.value as T;
}

/**
 * The moment a "yyyy-mm-dd" day has begun everywhere on earth: midnight in the time zone that comes last (UTC-12). So no phone's time
 * zone opens it early, and changing the zone moves nothing. NaN for what is not a day.
 */
export const startOf = (day: string): number => Date.parse(`${day}T12:00:00Z`);

export const adParams = {
  enabled: param<boolean>('ads_enabled'),
  startsAt: startOf(param<string>('ads_start_day')),
  maxContentRating: param<string>('ads_max_content_rating'),
  bannerMaxHeight: param<number>('ads_banner_max_height'),
  formWaitMs: param<number>('ads_choices_form_wait_ms'),
  formRetryMs: param<number>('ads_choices_form_retry_ms'),
};
