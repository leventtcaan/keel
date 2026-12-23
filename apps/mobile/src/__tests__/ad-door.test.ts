/**
 * The one door to Google's ads SDK (K-1554, ADR-283): closed without the switch, the unit id or the native module; consent before
 * the SDK starts; a refusal, a failure or a screen left behind is no ad.
 */
import { type AdsSdk, adDoorFor, deviceAds } from '@/ads/adDoor';

const UNIT = 'ca-app-pub-0000000000000000/0000000000';
const TEST_UNIT = 'test-unit';

type Info = Awaited<ReturnType<AdsSdk['AdsConsent']['requestInfoUpdate']>>;
const info = (over: Partial<Info> = {}): Info => ({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED', ...over });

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
  return { sdk, order, setRequestConfiguration, initialize };
}

const here = () => true;
const doorOf = (sdk: AdsSdk, over: Partial<Parameters<typeof adDoorFor>[0]> = {}) => adDoorFor({ on: true, dev: false, unitId: UNIT, load: () => sdk, ...over });
const OBTAINED = info({ status: 'OBTAINED', privacyOptionsRequirementStatus: 'REQUIRED' });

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
    expect(await door.prepare(here)).toEqual({ banner: null, choices: false });
    expect(load).not.toHaveBeenCalled();
  });

  test('the binary has no SDK: closed, no crash', async () => {
    const door = doorOf(fakeSdk().sdk, {
      load: () => {
        throw new Error("TurboModuleRegistry.getEnforcing(...): 'RNGoogleMobileAdsModule' could not be found");
      },
    });
    expect(door.open()).toBe(false);
    expect(await door.prepare(here)).toEqual({ banner: null, choices: false });
  });

  test('as shipped, with no ids, on this phone: closed', () => {
    expect(deviceAds.open()).toBe(false);
  });
});

test('no consent needed here: consent is asked about, then the rating is set, then the SDK starts, once', async () => {
  const { sdk, order, setRequestConfiguration, initialize } = fakeSdk();
  const door = doorOf(sdk);
  expect(await door.prepare(here)).toEqual({ banner: { Banner: sdk.BannerAd, unitId: UNIT }, choices: false });
  expect(order).toEqual(['update', 'form', 'configure', 'initialize']);
  expect(setRequestConfiguration).toHaveBeenCalledWith({ maxAdContentRating: 'G' });
  await door.prepare(here);
  expect(initialize).toHaveBeenCalledTimes(1);
});

test('development uses only Google\'s test unit, even with the real one in the environment', async () => {
  const { sdk } = fakeSdk();
  expect((await doorOf(sdk, { dev: true }).prepare(here)).banner?.unitId).toBe(TEST_UNIT);
  expect((await doorOf(sdk, { dev: true, unitId: undefined }).prepare(here)).banner?.unitId).toBe(TEST_UNIT);
});

describe('consent (EEA, UK, Switzerland)', () => {
  test('given for storing on the device (TCF purpose 1, what non-personalised ads need): an ad, and a way to change the choice', async () => {
    const { sdk } = fakeSdk({ first: info({ status: 'REQUIRED', canRequestAds: false }), after: OBTAINED, purposes: '11' });
    expect(await doorOf(sdk).prepare(here)).toMatchObject({ banner: { unitId: UNIT }, choices: true });
  });

  test.each([
    ['refused', OBTAINED, '0000000000'],
    ['no answer on file', OBTAINED, ''],
    ['still required', info({ status: 'REQUIRED', canRequestAds: false }), ''],
    ['unknown', info({ status: 'UNKNOWN', canRequestAds: true }), ''],
  ])('%s: no ad, and the SDK never starts', async (_, after, purposes) => {
    const { sdk, initialize } = fakeSdk({ after, purposes });
    expect((await doorOf(sdk).prepare(here)).banner).toBeNull();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('cannot be read: it fails, and the SDK never starts', async () => {
    const { sdk, initialize } = fakeSdk({ update: async () => Promise.reject(new Error('offline')) });
    await expect(doorOf(sdk).prepare(here)).rejects.toThrow();
    expect(initialize).not.toHaveBeenCalled();
  });

  test('the screen was left meanwhile: the form is not put over another screen', async () => {
    const { sdk, order } = fakeSdk({ first: info({ status: 'REQUIRED', canRequestAds: false }) });
    expect(await doorOf(sdk).prepare(() => false)).toEqual({ banner: null, choices: false });
    expect(order).toEqual(['update']);
  });

  test('taken back in the choices form: the ad goes', async () => {
    const { sdk, order } = fakeSdk({ after: OBTAINED, purposes: '0' });
    expect(await doorOf(sdk).choose()).toEqual({ banner: null, choices: true });
    expect(order).toEqual(['options', 'purposes']);
  });
});
