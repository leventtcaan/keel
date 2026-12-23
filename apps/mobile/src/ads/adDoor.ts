/**
 * The one door to Google's ads SDK (K-1554, ADR-283), through react-native-google-mobile-ads 17.6.1. It opens only when ads are on in
 * data/parameters/ads.json, the build has the summary's unit id and the binary has the SDK; closed, the package is never loaded, so
 * nothing starts and nothing goes to Google. The module is native and most builds do not have it (react-native.config.js), so it is
 * asked for first and loaded the first time it is needed, as the rating prompt is (review/deviceStoreReview.ts).
 *
 * Consent comes before the SDK starts. A non-personalised ad still reads and writes on the device (frequency caps, reporting, fraud),
 * so in the EEA, the UK and Switzerland it needs TCF purpose 1 (support.google.com/admob/answer/9760862). `canRequestAds` says only
 * that consent was gathered, whatever the answer; Google may then serve "limited ads" after a refusal. Here a refusal is no ad.
 */
import type { ComponentType } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';

import { adParams } from './params';

type ConsentInfo = {
  status: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED' | 'OBTAINED';
  canRequestAds: boolean;
  privacyOptionsRequirementStatus: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED';
};
export type BannerProps = {
  unitId: string;
  size: string;
  width: number;
  maxHeight: number;
  requestOptions: { requestNonPersonalizedAdsOnly: true };
  onAdLoaded: () => void;
};
/** What is used of the package's 17.6.1 types (lib/typescript/module/index.d.ts). */
export type AdsSdk = {
  default(): { setRequestConfiguration(configuration: { maxAdContentRating: string }): Promise<void>; initialize(): Promise<unknown> };
  AdsConsent: {
    requestInfoUpdate(): Promise<ConsentInfo>;
    loadAndShowConsentFormIfRequired(): Promise<ConsentInfo>;
    showPrivacyOptionsForm(): Promise<ConsentInfo>;
    /** One character a purpose, '1' for a yes ("10…"); empty when there is no answer. */
    getPurposeConsents(): Promise<string>;
  };
  BannerAd: ComponentType<BannerProps>;
  TestIds: { ADAPTIVE_BANNER: string };
};

/** What the summary may draw: a banner or none, and whether the law here asks for a way to change the choice. */
export type AdAnswer = { banner: { Banner: ComponentType<BannerProps>; unitId: string } | null; choices: boolean };
export const NO_AD: AdAnswer = { banner: null, choices: false };

const UNIT_ID = /^ca-app-pub-\d{16}\/\d{10}$/;

const loadSdk = (): AdsSdk => {
  if (TurboModuleRegistry.get('RNGoogleMobileAdsModule') === null) throw new Error('RNGoogleMobileAdsModule is not in this binary');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-google-mobile-ads') as AdsSdk;
};

type Deps = { on: boolean; dev: boolean; unitId: string | undefined; load?: () => AdsSdk };
export type AdDoor = ReturnType<typeof adDoorFor>;

export function adDoorFor({ on, dev, unitId, load = loadSdk }: Deps) {
  const unit = unitId?.trim() ?? '';
  let started: Promise<unknown> | null = null;

  /** The SDK, or null where the door is closed. In development the unit is Google's test one, so ours is not needed. */
  function sdkOf(): AdsSdk | null {
    if (!on || (!dev && !UNIT_ID.test(unit))) return null;
    try {
      return load();
    } catch {
      return null;
    }
  }

  /** Once a process; a start that failed may be tried again. */
  function start(sdk: AdsSdk): Promise<unknown> {
    started ??= sdk
      .default()
      .setRequestConfiguration({ maxAdContentRating: adParams.maxContentRating })
      .then(() => sdk.default().initialize())
      .catch((error: unknown) => {
        started = null;
        throw error;
      });
    return started;
  }

  async function answer(sdk: AdsSdk, info: ConsentInfo): Promise<AdAnswer> {
    const choices = info.privacyOptionsRequirementStatus === 'REQUIRED';
    const agreed = info.status === 'NOT_REQUIRED' || (info.status === 'OBTAINED' && (await sdk.AdsConsent.getPurposeConsents()).startsWith('1'));
    if (!info.canRequestAds || !agreed) return { banner: null, choices };
    await start(sdk);
    return { banner: { Banner: sdk.BannerAd, unitId: dev ? sdk.TestIds.ADAPTIVE_BANNER : unit }, choices };
  }

  return {
    /** Whether this build can show an ad at all; asks nobody anything. */
    open: (): boolean => sdkOf() !== null,

    /**
     * Consent, then the SDK. Google's form shows by itself where it is required, so it is not put up once the screen was left
     * (`here`). Rejects when consent cannot be read: the caller draws nothing.
     */
    prepare: async (here: () => boolean): Promise<AdAnswer> => {
      const sdk = sdkOf();
      if (sdk === null) return NO_AD;
      await sdk.AdsConsent.requestInfoUpdate();
      if (!here()) return NO_AD;
      return answer(sdk, await sdk.AdsConsent.loadAndShowConsentFormIfRequired());
    },

    /** Google's form again, to change or take back the choice. */
    choose: async (): Promise<AdAnswer> => {
      const sdk = sdkOf();
      return sdk === null ? NO_AD : answer(sdk, await sdk.AdsConsent.showPrivacyOptionsForm());
    },
  };
}

export const deviceAds: AdDoor = adDoorFor({
  on: adParams.enabled && Platform.OS === 'ios',
  dev: __DEV__,
  // The static read is what Expo inlines at build time.
  unitId: process.env.EXPO_PUBLIC_ADMOB_SUMMARY_UNIT_ID,
});
