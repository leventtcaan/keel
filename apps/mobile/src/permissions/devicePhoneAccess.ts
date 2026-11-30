/**
 * The phone's side of phoneAccess.ts (ADR-221): the camera through expo-camera (~57.0.6, build/index.d.ts: `Camera.getCameraPermissionsAsync`,
 * `Camera.requestCameraPermissionsAsync`, both answering Expo's PermissionResponse), the step counter through expo-sensors' Pedometer
 * (phoneSteps.ts loads it, and says "unavailable" where the module or the counter is missing). A read that fails is "unavailable", never a guess.
 */
import { Camera } from 'expo-camera';

import { motionAccess } from '@/health/phoneSteps';

import { type AccessPort, type PhoneAccess, accessOf } from './phoneAccess';

const camera: AccessPort = {
  status: () => Camera.getCameraPermissionsAsync().then(accessOf, () => 'unavailable' as const),
  request: () => Camera.requestCameraPermissionsAsync().then(accessOf, () => 'unavailable' as const),
};

export const devicePhoneAccess: PhoneAccess = { camera, motion: motionAccess() };
