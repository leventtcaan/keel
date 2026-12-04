/**
 * What the phone says about its own build on every request (K-1487, ADR-277 Ek 10): "<version> (<build>)", e.g. "1.0.2 (34)".
 * The server offers the AI only to a build at its minimum; the builds before the coach send nothing and are served as if the
 * server had no AI provider. The build is the binary's own (CFBundleVersion), which an update never changes. The header's name is a
 * parameter (K2); the server reads the same from data/parameters/quota.yaml.
 */
import Constants from 'expo-constants';

import { subscriptionParams } from '@/subscription/params';

export const appVersionHeader = subscriptionParams.appVersionHeader;

const VERSION = /^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$/;
const BUILD = /^[0-9]{1,9}$/;

/** The header's value, or null when either part cannot be told (Expo Go has no build): nothing is sent then. */
export function appVersionValue(version: string | null | undefined, build: string | null | undefined): string | null {
  const v = version?.trim() ?? '';
  const b = build?.trim() ?? '';
  return VERSION.test(v) && BUILD.test(b) ? `${v} (${b})` : null;
}

/** This app's version (app.json) and the build of the binary it runs in. */
export const thisAppVersion = (): string | null => appVersionValue(Constants.expoConfig?.version, Constants.platform?.ios?.buildNumber);
