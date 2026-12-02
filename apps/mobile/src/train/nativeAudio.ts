/**
 * Whether this binary has expo-audio's native half (K-1449): asked first, as the widgets are (src/widgets/nativeWidgets.ts), so a
 * build without it never loads the package (K-1026's lesson: a native module that threw at load crashed the app).
 */
import { requireOptionalNativeModule } from 'expo';

export function hasNativeAudio(): boolean {
  try {
    return requireOptionalNativeModule('ExpoAudio') !== null;
  } catch {
    return false;
  }
}
