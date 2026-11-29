/**
 * Steps from Apple Health (K-404, ADR-018 §2): the input a step day (K-220) is judged on, with no typing. Sleep and
 * active energy are not read or sent (K-1271, ADR-098 #4): nothing decides on them. Read only with both consents — Apple Health's to read, the health
 * data consent to keep (K-309 review: the Health permission can outlive a withdrawn health data consent) — so a
 * withdrawal of either stops it at the next read. One activity day per calendar day (PUT replaces that day's values),
 * sent only when its values changed since it was last taken, so a read over the whole window costs a request or two.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { localDay } from '@/today/today';
import type { KeyValue } from '@/units/preference';

import type { HealthAccess } from './health';
import { healthParams } from './params';

type ActivityDay = components['schemas']['ActivityDay'];

const DAY_MS = 24 * 3600 * 1000;
const SENT = 'health.activityDaysSent';
/** The record of what was sent, shared with the phone counter's step days (phoneSteps.ts). */
export const ACTIVITY_SENT_KEY = SENT;
export const HEALTH_ACTIVITY_READ_DAYS = healthParams.activityReadDays;

type Deps = {
  health: HealthAccess;
  api: Pick<ApiClient, 'PUT'>;
  kv: KeyValue;
  /** Both consents given now: HEALTH_DATA and APPLE_HEALTH. */
  consented: () => Promise<boolean>;
  now: Date;
  /** Filled with the days Apple Health read a row for, so the phone's counter leaves them alone. */
  daysRead?: Set<string>;
};

/** Sends the window's activity days that changed; answers today's steps as Health counts them (null when not read). */
export async function syncActivityDays({ health, api, kv, consented, now, daysRead }: Deps): Promise<{ stepsToday: number | null }> {
  if (!health.available || !(await consented())) return { stepsToday: null };
  const back = new Date(now.getTime() - HEALTH_ACTIVITY_READ_DAYS * DAY_MS);
  const from = new Date(back.getFullYear(), back.getMonth(), back.getDate());
  const oldest = localDay(from);
  const totals = await health.readDailyTotals(from, now);

  const days = new Map<string, ActivityDay>();
  for (const total of totals) {
    const day: ActivityDay = { day: total.day };
    if (total.steps !== undefined) day.steps = Math.round(total.steps);
    days.set(total.day, day);
    daysRead?.add(total.day);
  }

  const sent = await readSent(kv);
  const kept: Record<string, string> = Object.fromEntries(Object.entries(sent).filter(([day]) => day >= oldest));
  for (const day of [...days.values()].sort((a, b) => a.day.localeCompare(b.day))) {
    const values = JSON.stringify(day);
    if (kept[day.day] === values) continue;
    try {
      const answer = await api.PUT('/v1/activity-days', { body: day });
      if (answer.data !== undefined) kept[day.day] = values; // only what the server took counts as sent
    } catch {
      // No answer: the day is read and sent again next time.
    }
  }
  await kv.setItemAsync(SENT, JSON.stringify(kept));
  return { stepsToday: days.get(localDay(now))?.steps ?? null };
}

async function readSent(kv: KeyValue): Promise<Record<string, string>> {
  try {
    return JSON.parse((await kv.getItemAsync(SENT)) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * What was sent belongs to the account and to the consent: forgotten at sign-out, and when the health data consent is
 * withdrawn — the server deleted those days (K-231), so with the consent given again they are sent again.
 */
export async function forgetSentActivityDays(kv: KeyValue): Promise<void> {
  await kv.removeItemAsync(SENT);
}
