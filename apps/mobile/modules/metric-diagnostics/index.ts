/**
 * iOS's own crash and hang reports through MetricKit (K-1434, ADR-230 #11), kept by ios/MetricDiagnosticsModule.swift until
 * JavaScript takes them. Our own local module (ADR-047's way). Only in our own build — Expo Go does not carry it, and there this
 * is null.
 */
import { requireOptionalNativeModule } from 'expo';

export type MetricDiagnostics = {
  /** The reports kept since the last call, each a JSON string; the native file is emptied. */
  takePending(): string[];
};

export const metricDiagnostics = (): MetricDiagnostics | null => requireOptionalNativeModule<MetricDiagnostics>('MetricDiagnostics');
