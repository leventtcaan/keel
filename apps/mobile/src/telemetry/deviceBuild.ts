/**
 * Which app on which iOS, as the contract takes it (AppBuild: digits and dots, never a device identifier), and the device's model
 * for the feedback screen. A value that does not fit is not sent: sanitised to its leading numbers, or null.
 */
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import type { components } from '@/api/schema';

type Build = components['schemas']['AppBuild'];

const APP_VERSION = /^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$/;
const OS_VERSION = /^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$/;
/** The leading dotted numbers of "26.1 (beta 2)" and the like. */
const LEADING = /^[0-9]{1,3}(\.[0-9]{1,3}){0,2}/;

export function appBuild(appVersion: string | null | undefined, osVersion: string | number | null | undefined): Build | null {
  const app = appVersion?.trim() ?? '';
  const os = LEADING.exec(String(osVersion ?? '').trim())?.[0] ?? '';
  return APP_VERSION.test(app) && OS_VERSION.test(os) ? { appVersion: app, osVersion: os } : null;
}

/** This phone's build, read when asked; null where it cannot be told (nothing is sent then). */
export const deviceBuild = (): Build | null => appBuild(Constants.expoConfig?.version, Device.osVersion ?? Platform.Version);

/** The model as iOS names it ("iPhone 16 Pro"); "iPhone" when it does not say (the contract needs one, at most 60 characters). */
export const deviceModel = (name: string | null = Device.modelName): string => {
  const model = name?.trim().slice(0, 60) ?? '';
  return model === '' ? 'iPhone' : model;
};
