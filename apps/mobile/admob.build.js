/**
 * The build's side of the ads switch (K-1554, ADR-283), read by app.config.ts (the config plugin) and react-native.config.js (the
 * linking), so the two can never disagree: Google's SDK is linked exactly when its app id is written into Info.plist. An app with the
 * SDK and no id crashes; a build without the id has no SDK.
 */
const ads = require('../../data/parameters/ads.json');

const APP_ID = /^ca-app-pub-\d{16}~\d{10}$/;

/** @param {string} key */
const adParam = (key) => {
  const found = ads.parameters.find((p) => p.key === key);
  if (found === undefined) throw new Error(`ads.json has no ${key}`);
  return found.value;
};

/**
 * The AdMob app id this build is made with; null when ads are off or no id is given. A malformed id stops the build.
 * @param {{ on?: unknown, id?: string }} [given]
 * @returns {string | null}
 */
function admobIosAppId({ on = adParam('ads_enabled'), id = process.env.KEEL_ADMOB_IOS_APP_ID } = {}) {
  const appId = (id ?? '').trim();
  if (on !== true || appId === '') return null;
  if (!APP_ID.test(appId)) throw new Error('KEEL_ADMOB_IOS_APP_ID is not an AdMob app id (ca-app-pub-<16 digits>~<10 digits>)');
  return appId;
}

module.exports = { admobIosAppId, adParam };
