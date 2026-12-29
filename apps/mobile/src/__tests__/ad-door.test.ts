/**
 * The one door to Google's ads SDK (K-1554, ADR-283): closed without the switch, the unit id or the native module; consent before
 * the SDK starts, and its location and per-app id turned off; a refusal, a failure or a screen left behind is no ad.
 */
import * as fs from 'fs';
import * as path from 'path';

import { type AdsSdk, adDoorFor, deviceAds } from '@/ads/adDoor';
import { adParams } from '@/ads/params';

const UNIT = 'ca-app-pub-0000000000000000/0000000000';
const TEST_UNIT = 'test-unit';

type Info = Awaited<ReturnType<AdsSdk['AdsConsent']['requestInfoUpdate']>>;
const info = (over: Partial<Info> = {}): Info => ({ status: 'NOT_REQUIRED', canRequestAds: true, ...over });

function fakeSdk({ first = info(), after = first, purposes = '', update }: { first?: Info; after?: Info; purposes?: string; update?: () => Promise<Info> } = {}) {
  const order: string[] = [];
  const said = <T>(name: string, value: T) => jest.fn(async (..._: unknown[]) => (order.push(name), value));
  const setRequestConfiguration = said('configure', undefined);
  const initialize = said('initialize', []);
  const sdk = {
    default: () => ({ setRequestConfiguration, initialize }),
    AdsConsent: {
      requestInfoUpdate: update ?? said('update', first),
      loadAndShowConsentFormIfRequired: said('form', after),
      showPrivacyOptionsForm: said('options', after),
      getPurposeConsents: said('purposes', purposes),
    },
    BannerAd: () => null,
    TestIds: { ADAPTIVE_BANNER: TEST_UNIT },
  } as unknown as AdsSdk;
  const limit = said('limit', true) as () => Promise<boolean>;
  return { sdk, order, setRequestConfiguration, initialize, limit };
}

const here = () => true;
const doorOf = (sdk: AdsSdk, over: Partial<Parameters<typeof adDoorFor>[0]> = {}) => adDoorFor({ on: true, dev: false, unitId: UNIT, load: () => sdk, limit: async () => true, ...over });
const OBTAINED = info({ status: 'OBTAINED' });

describe('closed: the SDK is never loaded', () => {
  test.each([
    ['ads are off', { on: false }],
    ['there is no unit id', { unitId: undefined }],
    ['the unit id is blank', { unitId: ' ' }],
    ['the unit id is an app id', { unitId: 'ca-app-pub-0000000000000000~0000000000' }],
  ])('%s', async (_, over) => {
    const load = jest.fn(() => fakeSdk().sdk);
    const door = doorOf(fakeSdk().sdk, { load, ...over });
    expect(door.open()).toBe(false);
    expect(await door.prepare(here)).toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  test('the binary has no SDK: closed, no crash', async () => {
    const door = doorOf(fakeSdk().sdk, {
      load: () => {
        throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNGoogleMobileAdsModule' could not be found");
      },
    });
    expect(door.open()).toBe(false);
    expect(await door.prepare(here)).toBeNull();
  });

  test('as shipped, with no ids, on this phone: closed', () => {
    expect(deviceAds.open()).toBe(false);
  });
});

test('no consent needed here: consent is asked about, then the rating is set and the collecting turned off, then the SDK starts, once', async () => {
  const { sdk, order, setRequestConfiguration, initialize, limit } = fakeSdk();
  const door = doorOf(sdk, { limit });
  expect(await door.prepare(here)).toEqual({ Banner: sdk.BannerAd, unitId: UNIT });
  expect(order).toEqual(['update', 'form', 'configure', 'limit', 'initialize']);
  expect(setRequestConfiguration).toHaveBeenCalledWith({ maxAdContentRating: 'G' });
  await door.prepare(here);
  expect(initialize).toHaveBeenCalledTimes(1);
});

test('development uses only Google\'s test unit, even with the real one in the environment', async () => {
  const { sdk } = fakeSdk();
  expect((await doorOf(sdk, { dev: true }).prepare(here))?.unitId).toBe(TEST_UNIT);
  expect((await doorOf(sdk, { dev: true, unitId: undefined }).prepare(here))?.unitId).toBe(TEST_UNIT);
});

describe('consent (EEA, UK, Switzerland)', () => {
  test('given for storing on the device (TCF purpose 1, what non-personalised ads need): an ad', async () => {
    const { sdk } = fakeSdk({ first: info({ status: 'REQUIRED', canRequestAds: false }), after: OBTAINED, purposes: '11' });
    expect(await doorOf(sdk).prepare(here)).toMatchObject({ unitId: UNIT });
  });

  test.each([
    ['refused', OBTAINED, '0000000000'],
    ['no answer on file', OBTAINED, ''],
    ['still required', info({ status: 'REQUIRED', canRequestAds: false }), ''],
    ['unknown', info({ status: 'UNKNOWN', canRequestAds: true }), ''],
  ])('%s: no ad, and the SDK never starts', async (_, after, purposes) => {
    const { sdk, initialize } = fakeSdk({ after, purposes });
    expect(await doorOf(sdk).prepare(here)).toBeNull();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('cannot be read: it fails, and the SDK never starts', async () => {
    const { sdk, initialize } = fakeSdk({ update: async () => Promise.reject(new Error('offline')) });
    await expect(doorOf(sdk).prepare(here)).rejects.toThrow();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('the screen was left meanwhile: the form is not put over another screen', async () => {
    const { sdk, order } = fakeSdk({ first: info({ status: 'REQUIRED', canRequestAds: false }) });
    expect(await doorOf(sdk).prepare(() => false)).toBeNull();
    expect(order).toEqual(['update']);
  });

  test("Settings › Ad choices: the form opens after Google's update, and starts no ads", async () => {
    const { sdk, order, initialize } = fakeSdk({ after: OBTAINED, purposes: '1' });
    await doorOf(sdk).change(here);
    expect(order).toEqual(['update', 'options']);
    expect(initialize).not.toHaveBeenCalled();
  });

  describe("Google's form is still on its way after the update", () => {
    const loading = () => Object.assign(new Error('A privacy options form is being loaded. Please try again later.'), { code: 'privacy-options-form-error' });
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('asked for again until it opens, once', async () => {
      const { sdk } = fakeSdk({ after: OBTAINED });
      const form = jest.mocked(sdk.AdsConsent.showPrivacyOptionsForm).mockRejectedValueOnce(loading()).mockRejectedValueOnce(loading());
      const changed = doorOf(sdk).change(here);
      await jest.advanceTimersByTimeAsync(adParams.formWaitMs);
      await changed;
      expect(form).toHaveBeenCalledTimes(3);
    });

    test('never came: it fails, and is not asked for for ever', async () => {
      const { sdk } = fakeSdk();
      const form = jest.mocked(sdk.AdsConsent.showPrivacyOptionsForm).mockRejectedValue(loading());
      const failed = expect(doorOf(sdk).change(here)).rejects.toThrow('being loaded');
      await jest.advanceTimersByTimeAsync(adParams.formWaitMs * 2);
      await failed;
      expect(form.mock.calls.length).toBeLessThanOrEqual(adParams.formWaitMs / adParams.formRetryMs + 1);
    });

    test('the screen was left meanwhile: it is not put over another one, and nothing failed', async () => {
      const { sdk } = fakeSdk();
      let there = true;
      const form = jest.mocked(sdk.AdsConsent.showPrivacyOptionsForm).mockRejectedValue(loading());
      const changed = doorOf(sdk).change(() => there);
      await jest.advanceTimersByTimeAsync(0);
      there = false;
      await jest.advanceTimersByTimeAsync(adParams.formWaitMs);
      await changed;
      expect(form).toHaveBeenCalledTimes(1);
    });
  });

  test.each([
    ['yes', '1111'],
    ['no', '0000'],
    ['none', ''],
  ])('the answer on file is %s: read from the phone, nothing asked over the network', async (answer, purposes) => {
    const { sdk, order } = fakeSdk({ purposes });
    expect(await doorOf(sdk).answer()).toBe(answer);
    expect(order).toEqual(['purposes']);
  });

  test('a closed door has no answer and nothing to change', async () => {
    const { sdk, order } = fakeSdk({ purposes: '1' });
    expect(await doorOf(sdk, { on: false }).answer()).toBe('none');
    await doorOf(sdk, { on: false }).change(here);
    expect(order).toEqual([]);
  });
});

describe("the SDK's own collecting: coarse location and its per-app id", () => {
  test.each([
    ['not turned off', async () => false],
    ['failed', async () => Promise.reject(new Error('native'))],
  ])('%s: the SDK never starts, no ad', async (_, limit) => {
    const { sdk, initialize } = fakeSdk();
    await expect(doorOf(sdk, { limit }).prepare(here)).rejects.toThrow();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('a build without our module cannot turn them off: no ad', async () => {
    const { sdk, initialize } = fakeSdk();
    await expect(doorOf(sdk, { limit: undefined }).prepare(here)).rejects.toThrow();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('the native module sets both off, by the names Google documents, and links no SDK', () => {
    const dir = path.resolve(__dirname, '../../modules/ad-privacy');
    const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
    const swift = read('ios/AdPrivacyModule.swift');
    expect(swift).toContain('setValue(false, forKey: "coarseLocationCollectionEnabled")');
    expect(swift).toContain('setValue(false, forKey: "publisherFirstPartyIDEnabled")');
    expect(swift).not.toMatch(/import GoogleMobileAds/);
    expect(read('ios/AdPrivacy.podspec')).not.toMatch(/Google-Mobile-Ads-SDK/);
    expect(/requireOptionalNativeModule<AdPrivacy>\('(\w+)'\)/.exec(read('index.ts'))?.[1]).toBe(/Name\("(\w+)"\)/.exec(swift)?.[1]);
    expect((JSON.parse(read('expo-module.config.json')) as { apple: { modules: string[] } }).apple.modules).toEqual(['AdPrivacyModule']);
  });
});
