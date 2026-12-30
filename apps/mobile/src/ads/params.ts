/** The ad under a finished workout (K-1554, ADR-283), from data/parameters/ads.json (K2). */
import params from '../../../../data/parameters/ads.json';

function param<T>(key: string): T {
  const found = (params.parameters as { key: string; value: unknown }[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`ads.json has no ${key}`);
  return found.value as T;
}

export const adParams = {
  enabled: param<boolean>('ads_enabled'),
  maxContentRating: param<string>('ads_max_content_rating'),
  bannerMaxHeight: param<number>('ads_banner_max_height'),
  formWaitMs: param<number>('ads_choices_form_wait_ms'),
  formRetryMs: param<number>('ads_choices_form_retry_ms'),
};
