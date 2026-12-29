/**
 * Autolinking (K-1554, ADR-283): Google's ads SDK goes into the iOS binary only when ads are on and the build has the AdMob app id
 * (admob.build.js). `null` leaves a library out, for Expo's autolinking and for React Native's codegen alike. Android never: no id there.
 */
const { admobIosAppId } = require('./admob.build');

module.exports = {
  dependencies: {
    'react-native-google-mobile-ads': { platforms: { android: null, ...(admobIosAppId() === null ? { ios: null } : {}) } },
  },
};
