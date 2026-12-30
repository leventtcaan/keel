/**
 * Turns off what Google's ads SDK collects beyond the ad itself (K-1554, ADR-283): coarse location and its own per-app id, set in
 * ios/AdPrivacyModule.swift before the SDK starts. Our own local module (ADR-047's way), because the ads package has no way to the
 * first and only an empty stub for the second. Null where the build does not carry it.
 */
import { requireOptionalNativeModule } from 'expo';

export type AdPrivacy = {
  /** Resolves true once both are off; false when the SDK is not there or does not know them. */
  limit(): Promise<boolean>;
};

export const adPrivacy = (): AdPrivacy | null => requireOptionalNativeModule<AdPrivacy>('AdPrivacy');
