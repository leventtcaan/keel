/**
 * No ad before the day the policy that names it applies to everyone (K-1554, ADR-283 Ek 1): until then the text a member of before
 * reads says there are no ads. One day for all, and it is that day everywhere on earth before the door opens.
 */
import { TurboModuleRegistry } from 'react-native';

import { type AdsSdk, adDoorFor, deviceAds } from '@/ads/adDoor';
import { adParams, startOf } from '@/ads/params';

const UNIT = 'ca-app-pub-0000000000000000/0000000000';
const here = () => true;
const at = (iso: string) => new Date(iso).getTime();
const FROM = startOf('2027-01-14');

/** An SDK where everything is allowed and the form was answered: only the day can close the door. */
function sdkThatAnswers() {
  const asked = jest.fn();
  const said = <T>(name: string, value: T) => async () => (asked(name), value);
  const info = { status: 'OBTAINED', canRequestAds: true };
  const sdk = {
    default: () => ({ setRequestConfiguration: said('configure', undefined), initialize: said('initialize', []) }),
    AdsConsent: {
      requestInfoUpdate: said('update', info),
      loadAndShowConsentFormIfRequired: said('form', info),
      showPrivacyOptionsForm: said('options', info),
      getPurposeConsents: said('purposes', '1'),
    },
    BannerAd: () => null,
    TestIds: { ADAPTIVE_BANNER: 'test-unit' },
  } as unknown as AdsSdk;
  return { asked, load: jest.fn(() => sdk) };
}
const doorAt = (now: number, load: () => AdsSdk, dev = false) => adDoorFor({ on: true, dev, unitId: UNIT, load, limit: async () => true, from: FROM, now: () => now });

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  ['a day before', '2027-01-13T12:00:00Z'],
  ['already the 14th in Istanbul, still the 13th in New York', '2027-01-13T21:00:00Z'],
  ['already the 14th where the day begins first (UTC+14)', '2027-01-13T10:00:00Z'],
  ['the last moment of the 13th where the day ends last (UTC-12)', '2027-01-14T11:59:59.999Z'],
  ['a phone whose clock cannot be read', 'not a date'],
])('%s: closed', (_, moment) => {
  test.each([false, true])('the SDK is not loaded, nobody is asked, Ad choices has no answer to show (development: %s)', async (dev) => {
    const { asked, load } = sdkThatAnswers();
    const door = doorAt(at(moment), load, dev);
    expect(door.open()).toBe(false);
    expect(await door.prepare(here)).toBeNull();
    expect(await door.answer()).toBe('none');
    await door.change(here);
    expect(load).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
  });
});

test.each([
  ['the 14th everywhere on earth', '2027-01-14T12:00:00Z'],
  ['later on the same day', '2027-01-14T20:00:00Z'],
  ['a day after', '2027-01-15T12:00:00Z'],
  ['a year after', '2028-01-14T12:00:00Z'],
])('%s: open', async (_, moment) => {
  const door = doorAt(at(moment), sdkThatAnswers().load);
  expect(door.open()).toBe(true);
  expect(await door.prepare(here)).toMatchObject({ unitId: UNIT });
  expect(await door.answer()).toBe('yes');
});

test('the day comes while the app is open: the same door opens, no restart needed', () => {
  let now = FROM - 1;
  const door = adDoorFor({ on: true, dev: false, unitId: UNIT, load: sdkThatAnswers().load, from: FROM, now: () => now });
  expect(door.open()).toBe(false);
  now = FROM;
  expect(door.open()).toBe(true);
});

test('a day that is not a date never opens the door', () => {
  const door = adDoorFor({ on: true, dev: false, unitId: UNIT, load: sdkThatAnswers().load, from: startOf('soon'), now: () => at('2030-01-01T00:00:00Z') });
  expect(door.open()).toBe(false);
});

test("the app's own door waits for the day in ads.json: before it the native module is not even looked for", () => {
  const looked = jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  const forAds = () => looked.mock.calls.filter(([name]) => name === 'RNGoogleMobileAdsModule').length;
  expect(adParams.startsAt).toBeGreaterThan(0);
  jest.useFakeTimers({ now: adParams.startsAt - 1 });
  expect(deviceAds.open()).toBe(false);
  expect(forAds()).toBe(0);
  jest.setSystemTime(adParams.startsAt);
  expect(deviceAds.open()).toBe(false); // this phone has no SDK
  expect(forAds()).toBe(1);
});
