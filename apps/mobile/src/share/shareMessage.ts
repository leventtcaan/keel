/**
 * The words that go with a shared sticker (K-1544): the app's name and its App Store page, so whoever sees the image can find
 * the app. The page is the one the build names (app.config.ts › ios.appStoreUrl, read through expo-store-review); without it
 * there are no words, never a link made up here. The same line for everyone: nothing of the person in it (U4, V3).
 */
import { t } from '@/copy';

export function shareMessage(appPage: string | null): string | null {
  if (appPage === null || appPage === '') return null;
  return t('share.message', { app: t('app.name'), url: appPage });
}
