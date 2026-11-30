/**
 * Whether this binary has `expo-widgets`' native half ('ExpoWidgets', the name the package itself asks for). Asked before a layout
 * file is required: the layouts import `@expo/ui`'s SwiftUI views and `expo-widgets`, which are heavy to load and only fail at the
 * end where the module is missing (an older development build, Expo Go, the tests). Asking first keeps those builds from loading
 * them at all, as `src/review/deviceStoreReview.ts` does for the store review.
 */
import { requireOptionalNativeModule } from 'expo';

export function hasNativeWidgets(): boolean {
  try {
    return requireOptionalNativeModule('ExpoWidgets') !== null;
  } catch {
    return false;
  }
}
