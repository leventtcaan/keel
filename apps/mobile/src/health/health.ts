/**
 * Access to Apple Health (K-312). The screens ask this, never a library: the phone plugs in HealthKit (healthKit.ts,
 * K-403; the reads themselves are K-404), and where there is none — Expo Go, an iPad, tests — it is not available.
 */
export type HealthAccess = {
  /** Whether Apple Health can be asked on this build (Expo Go cannot: HealthKit needs a native build, K-308). */
  available: boolean;
  /** Shows Apple's permission sheet for what the app reads (ADR-018 §2). Resolves when the sheet closes. */
  requestRead(): Promise<void>;
  /** Scale weigh-ins in Apple Health between two moments (K-402). */
  readWeights(from: Date, to: Date): Promise<HealthWeight[]>;
  /** Steps per calendar day on the phone, Health's own sums (K-404); a day without data is absent. */
  readDailyTotals(from: Date, to: Date): Promise<HealthDayTotals[]>;
  /** Apple's sheet for workouts alone (K-1443, ADR-245): asked where it is needed, at the end of a timed cardio, after its reason. */
  requestWorkouts(): Promise<void>;
  /** The cardio workouts (health_cardio_workout_types) in Apple Health between two moments: when, and Apple's activity type. */
  readWorkouts(from: Date, to: Date): Promise<HealthWorkout[]>;
};

/** A workout another app or a watch wrote to Apple Health (K-1443): read on the phone only, to offer its time for the cardio logged. */
export type HealthWorkout = { start: Date; end: Date; activityType: number; /** Health's own length, pauses left out (HKWorkout.duration). */ seconds: number };

/** A day's steps as Health sums them (sources not counted twice). Sleep and active energy are not read (K-1271, ADR-098 #4). */
export type HealthDayTotals = { day: string; steps?: number };

/** One weigh-in from Apple Health: its Health id, when it was taken (ISO), kilograms as Health holds them. */
export type HealthWeight = { id: string; at: string; kg: number };

/** Where Apple Health cannot be asked. */
export const healthUnavailable: HealthAccess = {
  available: false,
  requestRead: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  readWeights: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  readDailyTotals: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  requestWorkouts: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  readWorkouts: async () => {
    throw new Error('Apple Health is not available in this build');
  },
};

/** What is written to Apple Health (K-412): a finished session, and a weigh-in typed in — each by its own switch. */
export type HealthWriteKind = 'workout' | 'weight';

/** Writing to Apple Health (K-412, ADR-018 §1): asked apart from reading, and only after the user turns a switch on. */
export type HealthWriteAccess = {
  available: boolean;
  /**
   * Shows Apple's sheet for this one kind. One at a time: iOS asks about a type once, so asking for both when the user
   * turned on one would make a "no" to the other final before it was ever wanted.
   */
  requestWrite(kind: HealthWriteKind): Promise<void>;
  /** Whether iOS allows writing this kind — unlike reading, iOS tells. */
  canWrite(kind: HealthWriteKind): boolean;
  writeWorkout(workout: { id: string; start: Date; end: Date }): Promise<void>;
  writeWeight(weighIn: { id: string; kg: number; at: Date }): Promise<void>;
};

/** Where Apple Health cannot be written (Expo Go, an iPad, tests). */
export const healthWriteUnavailable: HealthWriteAccess = {
  available: false,
  requestWrite: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  canWrite: () => false,
  writeWorkout: async () => {
    throw new Error('Apple Health is not available in this build');
  },
  writeWeight: async () => {
    throw new Error('Apple Health is not available in this build');
  },
};
