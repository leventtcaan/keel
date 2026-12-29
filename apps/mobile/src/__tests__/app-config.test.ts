/**
 * The native configuration (K-403, ADR-031): the HealthKit permission text iOS shows comes from data/copy/en.json like
 * every other text (K2) — reading and, since K-412, writing (asked only from Settings' switches) — and no background delivery yet.
 */
import appConfig from '../../app.config';
import base from '../../app.json';
import { t } from '@/copy';
import { palettes } from '@/theme/tokens';
import en from '../../../../data/copy/en.json';
import tr from '../../../../data/copy/tr.json';

type Plugin = string | [string, Record<string, unknown>];
const config = appConfig({ config: base.expo } as never);
const healthKit = (config.plugins as Plugin[]).filter((p) => (Array.isArray(p) ? p[0] : p) === '@kingstinct/react-native-healthkit');

test('the HealthKit plugin is there once, with its options', () => {
  expect(healthKit).toHaveLength(1);
  expect(Array.isArray(healthKit[0])).toBe(true);
});

test("iOS's permission texts are the copy file's, for reading and for writing (K-412); no background delivery", () => {
  const options = (healthKit[0] as [string, Record<string, unknown>])[1];
  expect(options).toEqual({
    NSHealthShareUsageDescription: t('permissions.healthRead'),
    NSHealthUpdateUsageDescription: t('permissions.healthWrite'),
    background: false,
  });
});

test('the camera is for barcodes only (K-407): its permission text from the copy file, no microphone on either platform', () => {
  const camera = (config.plugins as Plugin[]).filter((p) => (Array.isArray(p) ? p[0] : p) === 'expo-camera');
  expect(camera).toEqual([
    [
      'expo-camera',
      { cameraPermission: t('permissions.camera'), microphonePermission: false, recordAudioAndroid: false, barcodeScannerEnabled: true },
    ],
  ]);
});

test('a meal photo (K-408): the picker’s permission texts are the copy file’s — one camera text, the barcode’s and the photo’s — no microphone', () => {
  const picker = (config.plugins as Plugin[]).filter((p) => (Array.isArray(p) ? p[0] : p) === 'expo-image-picker');
  expect(picker).toEqual([
    ['expo-image-picker', { photosPermission: t('permissions.photos'), cameraPermission: t('permissions.camera'), microphonePermission: false }],
  ]);
  // Not in app.json: a plugin there runs after these and would put its own text on the camera.
  expect((base.expo.plugins as Plugin[]).some((p) => (Array.isArray(p) ? p[0] : p) === 'expo-image-picker')).toBe(false);
});

// K1 (K-1591, Levent 29 Dec): was "the phone step counter asks for motion (K-1275)". The counter is gone, steps come from Apple Health alone.
test('no motion permission: the level reads the accelerometer, which asks nothing, and no text names the motion sensor', () => {
  const sensors = (config.plugins as Plugin[]).filter((p) => (Array.isArray(p) ? p[0] : p) === 'expo-sensors');
  // Left out, expo-sensors' plugin runs on its own and writes its own English text.
  expect(sensors).toEqual([['expo-sensors', { motionPermission: false }]]);
  expect(JSON.stringify(config)).not.toContain('NSMotionUsageDescription');
  for (const texts of [en.permissions, tr.permissions]) expect(Object.keys(texts)).not.toContain('motion');
});

test('the permission prompts speak Turkish on a Turkish phone (K-1212): the Turkish texts go into tr.lproj/InfoPlist.strings, mixed localizations allowed', () => {
  expect(config.ios?.infoPlist?.CFBundleAllowMixedLocalizations).toBe(true);
  expect(config.locales).toEqual({
    tr: {
      NSCameraUsageDescription: tr.permissions.camera,
      NSPhotoLibraryUsageDescription: tr.permissions.photos,
      NSHealthShareUsageDescription: tr.permissions.healthRead,
      NSHealthUpdateUsageDescription: tr.permissions.healthWrite,
    },
  });
});

test('Instagram Stories (K-976): the app may ask whether Instagram is there, by its Stories scheme; Apple Sign In is kept', () => {
  expect(config.ios?.infoPlist?.LSApplicationQueriesSchemes).toEqual(['instagram-stories']);
  expect(config.ios?.usesAppleSignIn).toBe(true);
});

test('everything else in app.json is kept', () => {
  expect(config.slug).toBe(base.expo.slug);
  expect(config.ios?.usesAppleSignIn).toBe(true);
});

describe('release identity (K-1033, ADR-080 Ek 2)', () => {
  test("the name under the icon is the copy file's product name; the slug and the bundle id stay (they are identifiers, not the name)", () => {
    expect(config.name).toBe(t('app.name'));
    expect(config.name).toBe('Next Call');
    expect(config.slug).toBe('keel');
    expect(config.ios?.bundleIdentifier).toBe('dev.leventtcaan.keel');
  });

  test('the store version is 1.1.0 (1.0.1 K-1209, ADR-091 #2; 1.0.2 #1130; 1.0.3 #1254; 1.0.4 K-1579; 1.1.0 K-1591), and the app uses only standard encryption (HTTPS, hashing): export compliance is answered in the build', () => {
    expect(config.version).toBe('1.1.0');
    // expo's config plugin writes this as ITSAppUsesNonExemptEncryption in Info.plist.
    expect(config.ios?.config?.usesNonExemptEncryption).toBe(false);
  });

  test('a store build carries no developer tools: only the development profiles are dev clients', () => {
    const eas = require('../../eas.json') as { build: Record<string, { developmentClient?: boolean; extends?: string }> };
    expect(eas.build.production.developmentClient).toBeUndefined();
    expect(eas.build.production.extends).toBeUndefined();
  });

  test('no copy text names the product by its old working name', () => {
    expect(JSON.stringify(require('../../../../data/copy/en.json'))).not.toMatch(/\bkeel\b/i);
  });
});

describe('builds (K-308)', () => {
  const withEnv = (env: Record<string, string | undefined>) => {
    const saved = { ...process.env };
    // process.env turns an assigned undefined into the text "undefined": unset keys are deleted instead.
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    try {
      return appConfig({ config: base.expo } as never);
    } finally {
      process.env = saved;
    }
  };

  test("the bundle id is configuration, not code: the temporary one by default, the environment's when set", () => {
    expect(withEnv({ KEEL_IOS_BUNDLE_ID: undefined }).ios?.bundleIdentifier).toBe('dev.leventtcaan.keel');
    expect(withEnv({ KEEL_IOS_BUNDLE_ID: 'com.example.keel' }).ios?.bundleIdentifier).toBe('com.example.keel');
  });

  test('the widget extension and its App Group follow the bundle id (K-1390, ADR-190); no push', () => {
    const widgets = (config: ReturnType<typeof withEnv>) =>
      (config.plugins ?? []).find((p): p is [string, Record<string, unknown>] => Array.isArray(p) && p[0] === 'expo-widgets')?.[1];
    expect(widgets(withEnv({ KEEL_IOS_BUNDLE_ID: undefined }))).toMatchObject({
      bundleIdentifier: 'dev.leventtcaan.keel.ExpoWidgetsTarget',
      groupIdentifier: 'group.dev.leventtcaan.keel',
      enablePushNotifications: false,
    });
    expect(widgets(withEnv({ KEEL_IOS_BUNDLE_ID: 'com.example.keel' }))).toMatchObject({
      bundleIdentifier: 'com.example.keel.ExpoWidgetsTarget',
      groupIdentifier: 'group.com.example.keel',
    });
  });

  test('the EAS project id, once given by eas init, is kept from app.json', () => {
    const linked = appConfig({ config: { ...base.expo, extra: { eas: { projectId: 'abc' } } } } as never);
    expect(linked.extra?.eas).toEqual({ projectId: 'abc' });
  });

  test('HealthKit is declared for the build: the entitlement comes from the plugin, the capability from Apple', () => {
    // The plugin adds com.apple.developer.healthkit; EAS syncs the capability to the App ID (docs/eas-derleme.md).
    expect(healthKit).toHaveLength(1);
  });
});

describe('eas.json (K-308)', () => {
  const eas = require('../../eas.json') as {
    cli: { version: string; appVersionSource: string };
    build: Record<
      string,
      { developmentClient?: boolean; distribution?: string; ios?: { simulator?: boolean }; extends?: string; autoIncrement?: boolean }
    >;
    submit: Record<string, unknown>;
  };

  test('a development build for the phone, one for the simulator, and a store build for TestFlight', () => {
    expect(eas.build.development).toMatchObject({ developmentClient: true, distribution: 'internal' });
    expect(eas.build['development-simulator']).toMatchObject({ extends: 'development', ios: { simulator: true } });
    expect(eas.build.production).toMatchObject({ distribution: 'store', autoIncrement: true });
    expect(eas.cli.appVersionSource).toBe('remote');
  });

  test('no secret and no account detail in the file (V5): EAS asks for them, or they live in EAS', () => {
    const text = JSON.stringify(eas);
    expect(text).not.toMatch(/p8|password|apiKey|ascApiKey|appleId|@/i);
  });
});

describe('the icon and the splash (ADR-288 §4)', () => {
  // A PNG's width, height and colour type sit in its IHDR chunk: type 6 (RGBA) or 4 (grey + alpha) carry transparency.
  const png = (path: string) => {
    const bytes: Buffer = jest.requireActual<typeof import('fs')>('fs').readFileSync(jest.requireActual<typeof import('path')>('path').join(__dirname, '../..', path));
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), alpha: [4, 6].includes(bytes[25]) };
  };

  // K1 (ADR-288 §4, K-1580): was three flat pictures, light, dark and tinted (1024 square, no transparency). iOS 26 laid its own glass
  // light on a flat picture and turned the black letter brown; one Icon Composer file holds the three looks and says "no glass".
  describe("iOS's icon is one Icon Composer file", () => {
    const { readFileSync } = jest.requireActual<typeof import('fs')>('fs');
    const { join } = jest.requireActual<typeof import('path')>('path');
    const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');
    const file = config.ios?.icon as string;
    type Look = { appearance?: string; value: { solid: string } };
    const looks = (list: Look[]) =>
      Object.fromEntries(
        list.map((look) => {
          const parts = look.value.solid.replace('srgb:', '').split(',').slice(0, 3);
          return [look.appearance ?? 'light', `#${parts.map((p) => Math.round(Number(p) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase()];
        }),
      );

    test('a light, a dark and a tinted look, in the palette\'s colours', () => {
      expect(file).toMatch(/\.icon$/);
      const icon = JSON.parse(read(`${file}/icon.json`));
      expect(looks(icon['fill-specializations'])).toEqual({ light: palettes.dark.cta, dark: palettes.dark.surface, tinted: '#000000' });
      expect(looks(icon.groups[0].layers[0]['fill-specializations'])).toEqual({ light: palettes.light.text, dark: palettes.dark.cta, tinted: '#FFFFFF' });
    });

    test('its one layer is the approved letter, with no glass, no shadow and no see-through', () => {
      const icon = JSON.parse(read(`${file}/icon.json`));
      expect(icon.groups).toHaveLength(1);
      const [group] = icon.groups;
      expect(group).toMatchObject({ specular: false, shadow: { kind: 'none' }, translucency: { enabled: false } });
      expect(group.layers).toHaveLength(1);
      expect(group.layers[0].glass).toBe(false);
      const path = (svg: string) => (svg.match(/<path[^>]* d="([^"]+)"/) ?? [])[1];
      expect(path(read(`${file}/Assets/${group.layers[0]['image-name']}`))).toBe(path(read('../../docs/magaza/icon/v3-demir/icon.svg')));
    });

    test('the picture the app itself shows (share card) is 1024 square with no transparency', () => {
      expect(png('assets/images/icon.png')).toEqual({ width: 1024, height: 1024, alpha: false });
    });
  });

  test("the splash sits on the app's own page, light and dark, with its mark drawn for each", () => {
    const splash = (config.plugins as Plugin[]).find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, Record<string, unknown>];
    const options = splash[1] as { backgroundColor: string; image: string; dark: { backgroundColor: string; image: string } };
    expect(options.backgroundColor).toBe(palettes.light.background);
    expect(options.dark.backgroundColor).toBe(palettes.dark.background);
    expect(options.dark.image).not.toBe(options.image);
    for (const path of [options.image, options.dark.image]) expect(png(path).alpha).toBe(true);
  });

  test("Android's icon is the same mark on the same orange, not the template's", () => {
    const icon = config.android?.adaptiveIcon as { backgroundColor: string; foregroundImage: string; monochromeImage: string };
    expect(icon.backgroundColor).toBe(palettes.dark.cta);
    for (const path of [icon.foregroundImage, icon.monochromeImage]) expect(png(path).alpha).toBe(true);
  });
});

test('the permission texts name only what the app does today: no meal photo while its screen is retired (K-1282)', () => {
  const { RETIRED } = jest.requireActual('../navigation/tabs') as { RETIRED: readonly string[] };
  expect(RETIRED).toContain('meal-photo');
  for (const lang of ['en', 'tr'] as const) {
    const copy = jest.requireActual(`../../../../data/copy/${lang}.json`) as { permissions: { camera: string; photos: string } };
    const said = `${copy.permissions.camera} ${copy.permissions.photos}`.toLowerCase();
    expect(said).not.toMatch(lang === 'en' ? /meal/ : /öğün/);
  }
});
