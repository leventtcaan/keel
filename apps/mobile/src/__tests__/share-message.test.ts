/**
 * The words that go with a shared sticker (K-1544): the app's name and its App Store page, so someone who sees the image can
 * find the app. Only the page the build names (app.config.ts › ios.appStoreUrl); none without one, never a made-up link. No
 * number of the person's, nothing about them: the same line for everyone (U4, V3).
 */
import { t } from '@/copy';
import { DEFAULT_LOCALE, setActiveLocale } from '@/copy/locales';
import { shareMessage } from '@/share/shareMessage';

import tr from '../../../../data/copy/tr.json';

afterEach(() => setActiveLocale(DEFAULT_LOCALE));

const PAGE = 'https://apps.apple.com/app/id6819852276';

test("the app's name and its App Store page", () => {
  expect(shareMessage(PAGE)).toBe(`Next Call on the App Store: ${PAGE}`);
  expect(shareMessage(PAGE)).toBe(t('share.message', { app: t('app.name'), url: PAGE }));
});

test('no page in the build: no message, never a link that goes nowhere', () => {
  expect(shareMessage(null)).toBeNull();
  expect(shareMessage('')).toBeNull();
});

test('in Turkish too, the same page', () => {
  setActiveLocale('tr');
  expect(shareMessage(PAGE)).toBe(tr.share.message.replace('{app}', 'Next Call').replace('{url}', PAGE));
});

test('the line carries no number and no word about the person', () => {
  expect(t('share.message', { app: 'X', url: 'U' })).not.toMatch(/\d|kg|lb|kcal|weight|fat|you/i);
});
