import { Linking } from 'react-native';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';
import { writeReviewUrl } from '@/review/deviceStoreReview';
import { reviewParams } from '@/review/reviewPrompt';

/**
 * Settings › Rate the app (K-1254, ADR-095 #3): one row that opens the App Store's write-review page — the persistent link
 * StoreKit allows in settings, never Apple's prompt from a tap. Without the app's page in the build (app.config.ts ›
 * ios.appStoreUrl) there is no row, never a dead link.
 */
export function RateRow() {
  const url = writeReviewUrl(reviewParams.writeReviewQuery);
  if (url === null) return null;
  return <ListRow icon="star" label={t('settings.rate.row')} trailing="arrow.up.right" accessibilityHint={t('settings.rate.hint')} onPress={() => void Linking.openURL(url).catch(() => undefined)} />;
}

/** The row in a group of its own. Settings › About draws it in one group with How it works (K-1363). */
export function RateGroup() {
  if (writeReviewUrl(reviewParams.writeReviewQuery) === null) return null;
  return (
    <ListGroup testID="group-rate">
      <RateRow />
    </ListGroup>
  );
}
