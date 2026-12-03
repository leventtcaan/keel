/**
 * The phone's own step counter (K-1275), through expo-sensors' Pedometer (~57.0.3, read in build/Pedometer.d.ts:
 * `isAvailableAsync`, `getPermissionsAsync`, `requestPermissionsAsync`, `getStepCountAsync(start, end)` on iOS — Core Motion keeps
 * seven days). It is the count for a person who has not connected Apple Health: one source for today, never two (Apple Health
 * already holds the iPhone's own counts, so adding them would count a step twice). Apple Health's count stands when it gave one;
 * the phone's is read only when it did not.
 *
 * The native half is 'ExponentPedometer'. A binary without it reads as "no count", never a crash: the module is asked for
 * first and loaded the first time it is needed, as deviceStoreReview.ts does.
 */
import { requireOptionalNativeModule } from 'expo';

import type { ApiClient } from '@/api/client';
import { localDay } from '@/today/today';
import type { KeyValue } from '@/units/preference';


type Permission = { status: 'granted' | 'denied' | 'undetermined'; granted: boolean; canAskAgain: boolean };
export type PedometerModule = {
  isAvailableAsync(): Promise<boolean>;
  getPermissionsAsync(): Promise<Permission>;
  requestPermissionsAsync(): Promise<Permission>;
  getStepCountAsync(start: Date, end: Date): Promise<{ steps: number }>;
};

const defaultLoad = (): PedometerModule => {
  if (requireOptionalNativeModule('ExponentPedometer') === null) throw new Error('ExponentPedometer is not in this binary');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('expo-sensors') as { Pedometer: PedometerModule }).Pedometer;
};

/**
 * The pedometer when it may be read now (there, there is one, motion allowed), else null. A read never asks (ADR-271): iOS's sheet
 * comes only from the steps call on This week, after its reason, where the person taps Continue.
 */
async function readable(load: () => PedometerModule): Promise<PedometerModule | null> {
  const pedometer = load();
  if (!(await pedometer.isAvailableAsync())) return null;
  const permission = await pedometer.getPermissionsAsync();
  return permission.granted ? pedometer : null;
}

const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate());
const whole = (steps: number): number | null => (Number.isFinite(steps) ? Math.round(steps) : null);

/** Steps since this local midnight, or null: no module, no pedometer, motion not allowed, or the read failed. Never a made-up zero. */
export function phoneStepsFor(load: () => PedometerModule = defaultLoad): (now: Date) => Promise<number | null> {
  return async (now) => {
    try {
      const pedometer = await readable(load);
      return pedometer === null ? null : whole((await pedometer.getStepCountAsync(midnight(now), now)).steps);
    } catch {
      return null;
    }
  };
}

/** What Core Motion keeps (getStepCountAsync's own limit, Pedometer.d.ts): the phone can speak for no day older than this. */
export const PHONE_STEP_DAYS = 7;

/** Steps per local day for the last PHONE_STEP_DAYS days, today up to now; null where the phone gives none. A day it cannot read is left out. */
export function phoneStepDaysFor(load: () => PedometerModule = defaultLoad): (now: Date) => Promise<Record<string, number> | null> {
  return async (now) => {
    try {
      const pedometer = await readable(load);
      if (pedometer === null) return null;
      const days: Record<string, number> = {};
      for (let back = PHONE_STEP_DAYS - 1; back >= 0; back--) {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
        const end = back === 0 ? now : new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
        const steps = whole((await pedometer.getStepCountAsync(start, end)).steps);
        if (steps !== null) days[localDay(start)] = steps;
      }
      return days;
    } catch {
      return null;
    }
  };
}

type SendDeps = {
  api: Pick<ApiClient, 'PUT'>;
  kv: KeyValue;
  /** The health data consent only: the phone's steps are health data (consents.health_data), Apple Health's consent is not asked. */
  consented: () => Promise<boolean>;
  days: Record<string, number>;
  /** Days Apple Health read a row for: one source per day, those are never sent from the phone. */
  skip: ReadonlySet<string>;
};

/**
 * The phone's step days to the engine, as Apple Health's go (activitySync.ts): PUT /v1/activity-days with the steps field only,
 * a day sent once per value, in the same sent-record. Without it a phone-only user's every step day would count as missed.
 */
/**
 * The record of what was sent, the same key activitySync.ts keeps (one record for both sources, so a day goes once). Written
 * out here, not imported: the data-inventory test follows each kv key to its string in the file (kv-keys.test.ts); the two
 * are held equal by phone-steps.test.ts.
 */
export const PHONE_SENT_KEY = 'health.activityDaysSent';

export async function syncPhoneStepDays({ api, kv, consented, days, skip }: SendDeps): Promise<void> {
  if (!(await consented())) return;
  let kept: Record<string, string> = {};
  try {
    kept = JSON.parse((await kv.getItemAsync(PHONE_SENT_KEY)) ?? '{}') as Record<string, string>;
  } catch {
    kept = {};
  }
  for (const [day, steps] of Object.entries(days).sort(([a], [b]) => a.localeCompare(b))) {
    if (skip.has(day)) continue;
    const body = { day, steps };
    const values = JSON.stringify(body);
    if (kept[day] === values) continue;
    try {
      const answer = await api.PUT('/v1/activity-days', { body });
      if (answer.data !== undefined) kept[day] = values;
    } catch {
      // No answer: the day is sent again next time.
    }
  }
  await kv.setItemAsync(PHONE_SENT_KEY, JSON.stringify(kept));
}

/** The one count: Apple Health's when it gave one (0 included), else the phone's. */
export const choosePhoneSteps = (health: number | null, phone: number | null): number | null => health ?? phone;

/** Today's steps from one source: the phone counter is not even asked when Apple Health gave a count. */
export async function stepsOfToday(health: number | null, phone: (now: Date) => Promise<number | null>, now: Date): Promise<number | null> {
  return health !== null ? health : choosePhoneSteps(health, await phone(now));
}

export const phoneStepsToday = phoneStepsFor();

/** Motion & Fitness for this app (ADR-271): not on this phone, never asked, allowed, refused. */
export type MotionState = 'unavailable' | 'undetermined' | 'granted' | 'denied';

/** The counter's permission, read and asked where the person asked for it (the steps call), never by a read in the background. */
export type MotionAccess = { state(): Promise<MotionState>; ask(): Promise<MotionState> };

const stateOf = (permission: Permission): MotionState => (permission.granted ? 'granted' : permission.status === 'undetermined' ? 'undetermined' : 'denied');

export function motionAccessFor(load: () => PedometerModule = defaultLoad): MotionAccess {
  const there = async (): Promise<PedometerModule | null> => {
    try {
      const pedometer = load();
      return (await pedometer.isAvailableAsync()) ? pedometer : null;
    } catch {
      return null;
    }
  };
  return {
    state: async () => {
      const pedometer = await there();
      if (pedometer === null) return 'unavailable';
      return stateOf(await pedometer.getPermissionsAsync().catch(() => ({ status: 'denied' as const, granted: false, canAskAgain: false })));
    },
    ask: async () => {
      const pedometer = await there();
      if (pedometer === null) return 'unavailable';
      return stateOf(await pedometer.requestPermissionsAsync().catch(() => ({ status: 'denied' as const, granted: false, canAskAgain: false })));
    },
  };
}

export const motionAccess = motionAccessFor();
export const phoneStepDays = phoneStepDaysFor();
