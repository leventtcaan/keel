/**
 * The one door to Google's ads SDK (K-1554, ADR-283), through react-native-google-mobile-ads 17.6.1. It opens only when ads are on in
 * data/parameters/ads.json and their first day has come, the build has the ad's unit id and the binary has the SDK; closed, the
 * package is never loaded, so nothing starts and nothing goes to Google. The module is native and most builds do not have it (react-native.config.js), so it is
 * asked for first and loaded the first time it is needed, as the rating prompt is (review/deviceStoreReview.ts).
 *
 * Consent comes before the SDK starts. A non-personalised ad still reads and writes on the device (frequency caps, reporting, fraud),
 * so in the EEA, the UK and Switzerland it needs TCF purpose 1 (support.google.com/admob/answer/9760862). `canRequestAds` says only
 * that consent was gathered, whatever the answer; Google may then serve "limited ads" after a refusal. Here a refusal is no ad.
 */
import type { ComponentType } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';

import { adPrivacy } from '../../modules/ad-privacy';

import { adParams } from './params';

type ConsentInfo = {
  status: 'UNKNOWN' | 'REQUIRED' | 'NOT_REQUIRED' | 'OBTAINED';
  canRequestAds: boolean;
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

/** What the screen may draw; null is no ad. */
export type Ad = { Banner: ComponentType<BannerProps>; unitId: string };

const UNIT_ID = /^ca-app-pub-\d{16}\/\d{10}$/;

/** TCF purpose 1, storing on the device: what even a non-personalised ad needs. */
const agreed = (purposes: string) => purposes.startsWith('1');

const loadSdk = (): AdsSdk => {
  if (TurboModuleRegistry.get('RNGoogleMobileAdsModule') === null) throw new Error('RNGoogleMobileAdsModule is not in this binary');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-google-mobile-ads') as AdsSdk;
};

type Deps = {
  on: boolean;
  dev: boolean;
  unitId: string | undefined;
  /** No ad before this moment (ADR-283 Ek 1); left out, there is no such moment. */
  from?: number;
  now?: () => number;
  load?: () => AdsSdk;
  limit?: () => Promise<boolean>;
};
export type AdDoor = ReturnType<typeof adDoorFor>;

export function adDoorFor({ on, dev, unitId, from, now = () => Date.now(), load = loadSdk, limit = async () => (await adPrivacy()?.limit()) ?? false }: Deps) {
  const unit = unitId?.trim() ?? '';
  let started: Promise<unknown> | null = null;

  /** A day or a clock that cannot be read has not come: the door stays closed. */
  const dayHasCome = () => from === undefined || now() >= from;

  /** The SDK, or null where the door is closed. In development the unit is Google's test one, so ours is not needed. */
  function sdkOf(): AdsSdk | null {
    if (!on || !dayHasCome() || (!dev && !UNIT_ID.test(unit))) return null;
    try {
      return load();
    } catch {
      return null;
    }
  }

  /** Once a process; a start that failed may be tried again. Never with the location or the per-app id still on: that is no ad. */
  function start(sdk: AdsSdk): Promise<unknown> {
    started ??= sdk
      .default()
      .setRequestConfiguration({ maxAdContentRating: adParams.maxContentRating })
      .then(limit)
      .then((limited) => {
        if (!limited) throw new Error('the ads SDK could not be limited');
        return sdk.default().initialize();
      })
      .catch((error: unknown) => {
        started = null;
        throw error;
      });
    return started;
  }

  async function adFor(sdk: AdsSdk, info: ConsentInfo): Promise<Ad | null> {
    const allowed = info.status === 'NOT_REQUIRED' || (info.status === 'OBTAINED' && agreed(await sdk.AdsConsent.getPurposeConsents()));
    if (!info.canRequestAds || !allowed) return null;
    await start(sdk);
    return { Banner: sdk.BannerAd, unitId: dev ? sdk.TestIds.ADAPTIVE_BANNER : unit };
  }

  return {
    /** Whether this build can show an ad at all; asks nobody anything. */
    open: (): boolean => sdkOf() !== null,

    /**
     * Consent, then the SDK. Google's form shows by itself where it is required, so it is not put up once the screen was left
     * (`here`). Rejects when consent cannot be read: the caller draws nothing.
     */
    prepare: async (here: () => boolean): Promise<Ad | null> => {
      const sdk = sdkOf();
      if (sdk === null) return null;
      await sdk.AdsConsent.requestInfoUpdate();
      if (!here()) return null;
      return adFor(sdk, await sdk.AdsConsent.loadAndShowConsentFormIfRequired());
    },

    /** The answer to Google's form kept on this phone (TCF purpose 1), none if it was never asked: nothing goes over the network. */
    answer: async (): Promise<'none' | 'yes' | 'no'> => {
      const purposes = (await sdkOf()?.AdsConsent.getPurposeConsents()) ?? '';
      if (purposes === '') return 'none';
      return agreed(purposes) ? 'yes' : 'no';
    },

    /**
     * Google's form again, to change or take back the answer (Settings › Ad choices). It starts no ads; the next finish reads the
     * answer. The form is only there once Google's SDK has loaded it, which it does by itself after the update and says nothing of,
     * so it is asked for again for a while, and not once the screen was left (`here`).
     */
    change: async (here: () => boolean): Promise<void> => {
      const sdk = sdkOf();
      if (sdk === null) return;
      await sdk.AdsConsent.requestInfoUpdate();
      for (let waited = 0; here(); waited += adParams.formRetryMs) {
        try {
          await sdk.AdsConsent.showPrivacyOptionsForm();
          return;
        } catch (error) {
          if (waited >= adParams.formWaitMs) throw error;
          await new Promise((again) => setTimeout(again, adParams.formRetryMs));
        }
      }
    },
  };
}

export const deviceAds: AdDoor = adDoorFor({
  on: adParams.enabled && Platform.OS === 'ios',
  dev: __DEV__,
  from: adParams.startsAt,
  // The static read is what Expo inlines at build time.
  unitId: process.env.EXPO_PUBLIC_ADMOB_WORKOUT_END_UNIT_ID,
});
