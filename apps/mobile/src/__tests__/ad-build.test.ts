/**
 * The Google Mobile Ads SDK in the binary (K-1554, ADR-283): only when ads are on in data/parameters/ads.json and the build has the
 * AdMob app id. Otherwise the SDK is not linked at all, so it cannot crash a launch for want of GADApplicationIdentifier.
 */
import { admobIosAppId } from '../../admob.build';
import appConfig from '../../app.config';
import base from '../../app.json';
import ads from '../../../../data/parameters/ads.json';

const PACKAGE = 'react-native-google-mobile-ads';
// Google's own sample app id (developers.google.com/admob/ios/quick-start), nobody's account.
const SAMPLE = 'ca-app-pub-3940256099942544~1458002511';
type Plugin = string | [string, Record<string, unknown>];
type Linking = { dependencies: Record<string, { platforms: Record<string, unknown> }> };

const enabled = ads.parameters.find((p) => p.key === 'ads_enabled') as { value: unknown };

/** The app config and the autolinking config as a build with this environment and this switch reads them. */
function build({ on, id }: { on: boolean; id?: string }) {
  const saved = { value: enabled.value, env: process.env.KEEL_ADMOB_IOS_APP_ID };
  enabled.value = on;
  if (id === undefined) delete process.env.KEEL_ADMOB_IOS_APP_ID;
  else process.env.KEEL_ADMOB_IOS_APP_ID = id;
  try {
    let linking: Linking | undefined;
    jest.isolateModules(() => {
      jest.doMock('../../../../data/parameters/ads.json', () => ads);
      linking = jest.requireActual<Linking>('../../react-native.config');
    });
    const config = appConfig({ config: base.expo } as never);
    const plugin = (config.plugins as Plugin[]).filter((p) => (Array.isArray(p) ? p[0] : p) === PACKAGE);
    return { config, plugin, platforms: (linking as Linking).dependencies[PACKAGE].platforms };
  } finally {
    enabled.value = saved.value;
    if (saved.env === undefined) delete process.env.KEEL_ADMOB_IOS_APP_ID;
    else process.env.KEEL_ADMOB_IOS_APP_ID = saved.env;
  }
}

test('ads are off in the repository', () => {
  expect(enabled.value).toBe(false);
});

test.each([
  ['off, no id', { on: false }],
  ['off, with an id', { on: false, id: SAMPLE }],
  ['on, no id', { on: true }],
  ['on, a blank id', { on: true, id: '  ' }],
])('%s: the SDK is not linked and nothing is written into Info.plist', (_, given) => {
  const { plugin, platforms } = build(given);
  expect(plugin).toEqual([]);
  expect(platforms.ios).toBeNull(); // null is how autolinking and codegen are told to leave a library out
});

test('on, with an id: linked on iOS with the app id, measurement held back until consent; Android never', () => {
  const { plugin, platforms, config } = build({ on: true, id: ` ${SAMPLE} ` });
  expect(plugin).toEqual([[PACKAGE, { iosAppId: SAMPLE, delayAppMeasurementInit: true, skAdNetworkItems: ['cstr6suwn9.skadnetwork'] }]]);
  expect('ios' in platforms).toBe(false);
  expect(platforms.android).toBeNull();
  // No tracking prompt: neither the plugin's option nor the key itself (App Tracking Transparency is never asked, ADR-283).
  expect(JSON.stringify(config)).not.toMatch(/userTracking|NSUserTracking/i);
  // Nor a location permission, which the SDK would read coarse location by; its own switch for it is off too (ad-door.test.ts).
  expect(JSON.stringify(config)).not.toMatch(/NSLocation/);
});

test('a malformed id stops the build instead of shipping an app that crashes at launch', () => {
  expect(() => admobIosAppId({ on: true, id: 'ca-app-pub-3940256099942544/2435281174' })).toThrow(/KEEL_ADMOB_IOS_APP_ID/); // a unit id, not an app id
  expect(admobIosAppId({ on: false, id: 'anything' })).toBeNull();
});
