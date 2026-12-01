/**
 * Apple Health on the phone (K-403, ADR-031): @kingstinct/react-native-healthkit behind HealthAccess. The library is a
 * native module (Nitro) that Expo Go does not carry. It must not even be loaded there: a module required after the
 * app's first synchronous load that throws while loading is reported by Metro as a fatal error (the red screen) before
 * any catch here sees it. So Expo Go is checked first — `isRunningInExpoGo()` looks for Expo Go's own native module;
 * Constants.executionEnvironment cannot tell Expo Go from a development build — and a load that still fails elsewhere
 * means "not available" too. The screens then say so (K-312, K-309).
 */
import { isRunningInExpoGo } from 'expo';

import type { HealthAccess, HealthWriteAccess } from './health';
import { healthParams } from './params';
import { healthUnavailable, healthWriteUnavailable } from './health';

/**
 * What is asked: exactly the list the consent text names (en.json › consent.apple_health; ADR-018 §2) — steps and weight
 * from a scale. Sleep, active energy and workouts are not read: nothing decides on them
 * (K-1271, ADR-098 #4). Nothing else, and nothing written until the separate write toggle (K-412). ADR-018 §4's
 * exclusions are tested.
 */
export const READ_TYPES = [
  'HKQuantityTypeIdentifierStepCount',
  'HKQuantityTypeIdentifierBodyMass',
] as const;

type Sample = {
  uuid: string;
  startDate: Date;
  endDate: Date;
  quantity: number;
  metadata?: { HKExternalUUID?: unknown };
};
type Statistics = { startDate?: Date; sumQuantity?: { quantity: number } };
type StatisticsOptions = { unit: string; filter: { date: { startDate: Date; endDate: Date } } };
type Workout = { startDate: Date; endDate: Date; workoutActivityType: number; duration: { unit: string; quantity: number } };
type Kit = {
  isHealthDataAvailable(): boolean;
  // The installed 16.x signature (lib/typescript/healthkit.d.ts, types/Workouts.d.ts): limit 0 is "all".
  queryWorkoutSamples(options: { limit: number; filter: { date: { startDate: Date; endDate: Date } } }): Promise<readonly Workout[]>;
  requestAuthorization(request: { toRead: readonly string[] }): Promise<boolean>;
  // The installed 16.x signature (lib/typescript/healthkit.d.ts): limit 0 is "all"; the unit converts on the device.
  queryQuantitySamples(
    identifier: string,
    options: { limit: number; unit: string; filter: { date: { startDate: Date; endDate: Date } } },
  ): Promise<readonly Sample[]>;
  // HKStatisticsCollectionQuery: one sum per interval from the anchor; Health merges overlapping sources itself.
  queryStatisticsCollectionForQuantity(
    identifier: string,
    statistics: readonly string[],
    anchorDate: Date,
    intervalComponents: { day: number },
    options: StatisticsOptions,
  ): Promise<readonly Statistics[]>;
};

// Writing (K-412), the installed 16.x signatures (lib/typescript/healthkit.ios.d.ts): the write permission is asked with
// `toShare`; its status, unlike reading's, is told (AuthorizationStatus: 0 not determined, 1 denied, 2 authorized).
type WriteKit = {
  isHealthDataAvailable(): boolean;
  requestAuthorization(request: { toShare: readonly string[] }): Promise<boolean>;
  authorizationStatusFor(type: string): number;
  saveWorkoutSample(
    activityType: number,
    quantities: readonly unknown[],
    start: Date,
    end: Date,
    totals: undefined,
    metadata: Mark,
  ): Promise<unknown>;
  saveQuantitySample(
    identifier: string,
    unit: string,
    value: number,
    start: Date,
    end: Date,
    metadata: Mark & { HKWasUserEntered: boolean },
  ): Promise<unknown>;
};
type Mark = { HKExternalUUID: string; HKSyncIdentifier: string; HKSyncVersion: number };

/** What is written, and nothing else (ADR-018 §1): a session as a workout, a weigh-in as body mass. */
/** Workouts, read apart from READ_TYPES: asked in their own place (K-1443, ADR-245). */
export const WORKOUT_TYPE = 'HKWorkoutTypeIdentifier';

export const WRITE_TYPES = { workout: 'HKWorkoutTypeIdentifier', weight: 'HKQuantityTypeIdentifierBodyMass' } as const;
const SHARING_AUTHORIZED = 2;
// HKWorkoutActivityType.traditionalStrengthTraining in the installed library's WorkoutActivityType (generated enum).
const STRENGTH_TRAINING = 50;
/**
 * The app's mark on what it writes (HKExternalUUID = "keel:" + the record's clientId): reading Health back (K-402) skips
 * it, so a weigh-in typed here never returns as a scale's — whatever the build's bundle id.
 */
const MARK = 'keel:';
/**
 * The mark on a written sample: ours (read back, skipped), and one per record — HealthKit keeps a single sample per sync
 * identifier, so a finish refused and done again never adds a second workout (K-412 review).
 */
const markOf = (id: string): Mark => ({ HKExternalUUID: `${MARK}${id}`, HKSyncIdentifier: `${MARK}${id}`, HKSyncVersion: 1 });
const isOwn = (sample: Pick<Sample, 'metadata'>) =>
  typeof sample.metadata?.HKExternalUUID === 'string' && sample.metadata.HKExternalUUID.startsWith(MARK);


/** The phone's calendar day of a moment, as the API writes a day. */
const dayOf = (moment: Date) =>
  `${moment.getFullYear()}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadLibrary = () => require('@kingstinct/react-native-healthkit') as Kit;

export function healthKitAccess(load: () => unknown = loadLibrary, inExpoGo: () => boolean = isRunningInExpoGo): HealthAccess {
  if (inExpoGo()) return healthUnavailable;
  let kit: Kit;
  try {
    kit = load() as Kit;
    if (!kit.isHealthDataAvailable()) return healthUnavailable; // an iPad has no Health store
  } catch {
    return healthUnavailable; // no native module in this build
  }
  return {
    available: true,
    // Apple shows its sheet once; later calls resolve at once with the user's earlier choice (which the app cannot read).
    requestRead: async () => {
      await kit.requestAuthorization({ toRead: READ_TYPES });
    },
    // Scale weigh-ins as kilograms, whatever unit the scale wrote; each with its Health id (K-402: the clientId).
    readWeights: async (from, to) => {
      const samples = await kit.queryQuantitySamples('HKQuantityTypeIdentifierBodyMass', {
        limit: 0,
        unit: 'kg',
        filter: { date: { startDate: from, endDate: to } },
      });
      return samples.filter((sample) => !isOwn(sample)).map((sample) => ({ id: sample.uuid, at: sample.startDate.toISOString(), kg: sample.quantity }));
    },
    // Workouts alone, at the end of a timed cardio (K-1443, ADR-245): not with the steps and weight asked up front.
    requestWorkouts: async () => {
      await kit.requestAuthorization({ toRead: [WORKOUT_TYPE] });
    },
    // The cardio kinds only (the app's own strength sessions are type 50, not among them); the times are Health's.
    readWorkouts: async (from, to) => {
      const workouts = await kit.queryWorkoutSamples({ limit: 0, filter: { date: { startDate: from, endDate: to } } });
      return workouts
        .filter((w) => healthParams.cardioWorkoutTypes.includes(w.workoutActivityType))
        // `duration` is HKWorkout.duration in seconds, pauses left out (the installed bridge, ios/WorkoutProxy.swift: unit .second()).
        .map((w) => ({ start: w.startDate, end: w.endDate, activityType: w.workoutActivityType, seconds: w.duration.quantity }));
    },
    // Steps as Health's daily sums (sources not counted twice), days from the phone's local midnight (K-404).
    readDailyTotals: async (from, to) => {
      const midnight = new Date(from.getFullYear(), from.getMonth(), from.getDate());
      const steps = await kit.queryStatisticsCollectionForQuantity(
        'HKQuantityTypeIdentifierStepCount',
        ['cumulativeSum'],
        midnight,
        { day: 1 },
        {
          unit: 'count',
          filter: { date: { startDate: midnight, endDate: to } },
        },
      );
      const days: { day: string; steps: number }[] = [];
      for (const row of steps) {
        if (row.startDate === undefined || row.sumQuantity === undefined) continue;
        days.push({ day: dayOf(row.startDate), steps: row.sumQuantity.quantity });
      }
      return days;
    },
  };
}

/** Writing to Apple Health (K-412), loaded as reading is: never in Expo Go, not where the module or the store is missing. */
export function healthKitWrite(load: () => unknown = loadLibrary, inExpoGo: () => boolean = isRunningInExpoGo): HealthWriteAccess {
  if (inExpoGo()) return healthWriteUnavailable;
  let kit: WriteKit;
  try {
    kit = load() as WriteKit;
    if (!kit.isHealthDataAvailable()) return healthWriteUnavailable;
  } catch {
    return healthWriteUnavailable;
  }
  return {
    available: true,
    requestWrite: async (kind) => {
      await kit.requestAuthorization({ toShare: [WRITE_TYPES[kind]] });
    },
    canWrite: (kind) => kit.authorizationStatusFor(WRITE_TYPES[kind]) === SHARING_AUTHORIZED,
    // No energy total: the app does not measure it, and a guessed number would be one more made-up figure (U1).
    writeWorkout: async ({ id, start, end }) => {
      await kit.saveWorkoutSample(STRENGTH_TRAINING, [], start, end, undefined, markOf(id));
    },
    writeWeight: async ({ id, kg, at }) => {
      await kit.saveQuantitySample(WRITE_TYPES.weight, 'kg', kg, at, at, { ...markOf(id), HKWasUserEntered: true });
    },
  };
}
