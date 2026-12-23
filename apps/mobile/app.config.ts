/**
 * The app's native configuration: app.json, plus what must come from elsewhere.
 * - K-403: the HealthKit permission texts iOS shows are user-facing, so they come from data/copy/en.json like every text
 *   (K2). Writing has its own text (K-412): it is asked only when the user turns a write switch on in Settings. No
 *   background delivery until the reads need it (K-404).
 * - K-408: the photo picker's permission texts, the same way (one camera text for barcodes, progress and sticker photos).
 * - K-976: the one URL scheme the app may ask about (Instagram Stories); the Facebook App ID those Stories need is not here
 *   but EXPO_PUBLIC_FACEBOOK_APP_ID, read in the app (src/share/storyConfig.ts).
 * - K-1212: the permission prompts follow the phone's language, not the in-app choice (iOS reads the prompt text from the app
 *   bundle before the app runs): the Turkish texts go into tr.lproj/InfoPlist.strings by Expo's own `locales` field, no
 *   dependency. English stays the base text above.
 * - K-601: the level reads the accelerometer, which needs no permission. K-1275: the phone's step counter (Pedometer) does; its one
 *   text comes from the copy file, and says only that the step count is read.
 * - K-1390: the session as a Live Activity (`expo-widgets`): a widget extension target `<bundle id>.ExpoWidgetsTarget` and the App
 *   Group `group.<bundle id>`, both registered on the Apple Developer side for the app and the extension (ADR-190).
 * - K-1554: Google's ads SDK only when ads are on and the build has KEEL_ADMOB_IOS_APP_ID (admob.build.js, ADR-283); no tracking prompt.
 * - K-308: the bundle id is configuration — the temporary dev.leventtcaan.keel until the product has its name
 *   (KEEL_IOS_BUNDLE_ID; the server's KEEL_APPLE_CLIENT_ID must be the same, ADR-028). The EAS project id is not a
 *   secret: `eas init` gives it and it goes into app.json › extra.eas (docs/eas-derleme.md). No credential is kept here.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

import en from '../../data/copy/en.json';
import tr from '../../data/copy/tr.json';

import { adParam, admobIosAppId } from './admob.build';
import eas from './eas.json';

const TEMPORARY_BUNDLE_ID = 'dev.leventtcaan.keel';
// Read when the config is asked for, not when the file loads: the build's environment (and a test's) is the one that counts.
const bundleId = (): string => process.env.KEEL_IOS_BUNDLE_ID ?? TEMPORARY_BUNDLE_ID;
// K-1391 (ADR-191): the one "This week" widget, every size; its gallery name and line from the copy file (K2). The name is the one
// `src/widgets/todayWidget.tsx` registers its layout under.
const TODAY_WIDGET = {
  name: 'KeelToday',
  displayName: en.widget.gallery.name,
  description: en.widget.gallery.description,
  supportedFamilies: ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular'],
};

// K-1554 (ADR-283): none without the switch and the id, and then the SDK is not linked either (react-native.config.js). App measurement
// waits for the SDK's start, which comes after consent. The Android warning the plugin prints is expected: no Android app is built.
const adsPlugin = (): [string, Record<string, unknown>][] => {
  const iosAppId = admobIosAppId();
  if (iosAppId === null) return [];
  return [
    ['react-native-google-mobile-ads', { iosAppId, delayAppMeasurementInit: true, skAdNetworkItems: adParam('ads_skadnetwork_ids') }],
  ];
};

export default ({ config }: ConfigContext): ExpoConfig =>
  ({
    ...config,
    // ADR-080 Ek 2: the name under the icon is the product name, from the copy file (K2). The slug (keel) and the bundle id
    // stay: they are identifiers, and the App Store listing name is set in App Store Connect, not here.
    name: en.app.name,
    ios: {
      ...config.ios,
      bundleIdentifier: bundleId(),
      // K-976: Instagram Stories. The app may ask whether Instagram is there (canOpenURL) by this one scheme and no other.
      // react-native-share's own plugin would write the same list but needs expo-build-properties, which the app does not use.
      // K-1254: the App Store page, for Settings' rate row (expo-store-review's storeUrl reads it). The app's id is eas.json's
      // submit id, one source for both.
      appStoreUrl: `https://apps.apple.com/app/id${eas.submit.production.ios.ascAppId}`,
      infoPlist: { ...config.ios?.infoPlist, CFBundleAllowMixedLocalizations: true, LSApplicationQueriesSchemes: [...(config.ios?.infoPlist?.LSApplicationQueriesSchemes ?? []), 'instagram-stories'] },
    },
    locales: {
      ...config.locales,
      tr: {
        NSCameraUsageDescription: tr.permissions.camera,
        NSPhotoLibraryUsageDescription: tr.permissions.photos,
        NSHealthShareUsageDescription: tr.permissions.healthRead,
        NSHealthUpdateUsageDescription: tr.permissions.healthWrite,
        NSMotionUsageDescription: tr.permissions.motion,
      },
    },
    plugins: [
      ...(config.plugins ?? []),
      [
        '@kingstinct/react-native-healthkit',
        { NSHealthShareUsageDescription: en.permissions.healthRead, NSHealthUpdateUsageDescription: en.permissions.healthWrite, background: false },
      ],
      // Barcodes (K-407), progress photos and share stickers: one camera text, no microphone on either platform.
      [
        'expo-camera',
        { cameraPermission: en.permissions.camera, microphonePermission: false, recordAudioAndroid: false, barcodeScannerEnabled: true },
      ],
      // The system's camera and photo picker (progress photos, a program screenshot, a share sticker's photo; the meal photo is retired, K-1282). Here, not in app.json: a plugin there would run after
      // these and put its own text on the camera.
      ['expo-image-picker', { photosPermission: en.permissions.photos, cameraPermission: en.permissions.camera, microphonePermission: false }],
      // The phone's step counter (K-1275) asks for motion; its one text is the copy file's (K2). The capture screen's level (K-601)
      // reads the accelerometer, which asks nothing. Left out, the plugin would write its own text.
      ['expo-sensors', { motionPermission: en.permissions.motion }],
      // The rest's two tones (K-1371, ADR-170 #2), our own short WAVs: bundled for iOS to play with a rest's notifications. Local
      // notifications only, as before: no push token is asked for and nothing reaches a server.
      ['expo-notifications', { sounds: ['./assets/sounds/rest_soon.wav', './assets/sounds/rest_end.wav'] }],
      // The rest's tones played in front (K-1449, ADR-243 Ek 1): playback only. No microphone (no permission text), no background
      // audio mode (the notification is the voice there).
      ['expo-audio', { microphonePermission: false, enableBackgroundPlayback: false, recordAudioAndroid: false }],
      // The session on the lock screen and the Dynamic Island (K-1390, ADR-190): the widget extension target and the App Group it
      // shares with the app, both named from the bundle id so they follow it. Local only: no push (start, update and end on the phone).
      ['expo-widgets', { bundleIdentifier: `${bundleId()}.ExpoWidgetsTarget`, groupIdentifier: `group.${bundleId()}`, enablePushNotifications: false, widgets: [TODAY_WIDGET] }],
      ...adsPlugin(),
    ],
  }) as ExpoConfig;
