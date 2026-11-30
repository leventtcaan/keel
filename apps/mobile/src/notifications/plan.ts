/**
 * The reminders the phone schedules (K-410): four kinds (arastirma/04-faz3-urun.md §7.4, product decision 29 Sep: the budget is kinds,
 * not a weekly count; the fourth, the meal reminder, is ADR-090 #2). Pure — what is planned from what is known — so the slots are tested
 * without a phone; reminders.ts hands the plan to the device.
 *
 * 1. Training: each training day of the PROGRAM (ADR-090 Ek 1: the program is where the days are made; the profile's list is only
 *    what is used before the program has been read), the lead before the user's own usual time (a default when they gave none:
 *    onboarding no longer asks, ADR-072 #4), in the user's own sentence (I1 F4, C2-C3). On the
 *    The weigh-in count no longer rides this reminder (ADR-089 Ek 2 → ADR-120 #5): it has its own morning, below.
 *    The time is learned from the sessions when there are enough (ADR-120 #3); today's weekday is planned by date, so a day with a
 *    session already on rings nothing (ADR-120 #2). Every kind opens its own place when tapped (ADR-120 #1).
 * 2. Check-in: the check-in day, in the morning (I1 F4, D1).
 * 3. Quiet: once, a quiet spell after the app was last opened, framed in self-compassion (I1 F4, C6; U7: no blame).
 * 4. Weigh-in (ADR-120 #5): while the week's weigh-ins are behind and reachable, the next morning before the check-in day, one at a time.
 * 5. Meal (ADR-090 #2, K-1063): learned from the user's own meal times (mealRhythm.ts), at most `meal_reminder_max_per_day` a
 *    day, only for a slot still empty, planned by date for today and the day after.
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { photoOpensOn } from '@/photos/window';

import { type MealRhythm, mealMoments } from './mealRhythm';
import type { Opens } from './openOnTap';
import { notificationParams as P } from './params';
import type { TrainingRhythm, WeighInRhythm } from './trainingRhythm';

export type Schedule = components['schemas']['Schedule'];
export type ReminderKind = 'training' | 'check_in' | 'quiet' | 'meal' | 'walk' | 'weigh_in' | 'photo';
/** Weekly: the phone's calendar, weekday 1 = Sunday … 7 = Saturday (expo-notifications' WeeklyTriggerInput). Once: a moment. */
export type ReminderTime = { weekday: number; hour: number; minute: number } | { at: Date };
/** `opens`: where a tap on it goes (K-1278, ADR-120 #1): the meal reminder opens meal logging on its slot, every other kind its own place. */
export type Reminder = { id: string; kind: ReminderKind; when: ReminderTime; title: string; body: string; opens?: Opens };
/**
 * Where the first call stands (K-992, ADR-077 Ek 2), from the server's FirstWeeks: its day still to come (`firstCallOn`);
 * `weekly`, made or the first weeks over (and what an account kept nothing of before K-992 counts as); `off`, no calls at
 * all (no health data consent).
 */
export type FirstCall = { on: string } | 'weekly' | 'off';

/**
 * The week's weigh-ins as the server counted them (FirstWeeks.weighInWeek, ADR-089), as much as the plan reads: the block
 * (`from`..`to`, `to` the check-in day), the days weighed in it, the count needed, and whether the block can no longer
 * reach it (the server gave `callsFrom`). Kept on the phone from the last read.
 */
export type WeighInFacts = { from: string; to: string; weighed: number; needed: number; short: boolean };

/** The facts the plan keeps of a FirstWeeks.weighInWeek: its count of days weighed inside the block, and whether it is short. */
export function weighInFactsOf(week: components['schemas']['WeighInWeek']): WeighInFacts {
  const weighed = week.weighedDays.filter((day) => day >= week.from && day <= week.to).length;
  return { from: week.from, to: week.to, weighed, needed: week.needed, short: week.callsFrom !== undefined };
}

/**
 * What the evening walk nudge goes by (K-1216): the day of the last read of the steps, how many were left then (the engine's target
 * less Apple Health's count) and the line to say (the route and back, or the minutes). Kept on the phone from that read.
 */
export type WalkNudgeFacts = { day: string; remaining: number; body: string };

export type PlanInput = {
  schedule: Schedule | null;
  /**
   * The weekdays the program trains on, as last read (ADR-090 Ek 1): the training days of the plan. None known, or a program
   * with no day on a weekday: the schedule's own list.
   */
  programDays?: Schedule['trainingDays'] | null;
  /** The user's own routine sentence, kept on the phone; blank means none. */
  cue: string | null;
  lastOpened: Date | null;
  now: Date;
  /** A declared state (sick, exams — K-516) silences every slot. */
  muted: boolean;
  /**
   * Its last day, when it has one (K-518): nothing until it ends, then the training days and the check-in mornings of the
   * weeks after it by date, so they come back with no open needed — as after a week off. Null: until the user is back.
   */
  mutedUntil: string | null;
  /** A week off in force (Program.restUntil, a calendar day): no training reminder until it ends (ADR-037 › 51b). */
  restUntil: string | null;
  firstCall: FirstCall;
  /** The week's weigh-ins, while no call has read the scale (ADR-089 Ek 2); none or absent: no line. */
  weighInWeek?: WeighInFacts | null;
  /** The user's usual meal times, learned from their logs and kept from the last read (ADR-090 #2); none: no meal reminder. */
  meals?: MealRhythm | null;
  /** The meal reminder switched off on its own (the other kinds stay). */
  mealsOff?: boolean;
  /** The steps left at the last read (K-1216); none, or absent: no nudge. Only ever given while the flag is on (reminders.ts). */
  walkNudge?: WalkNudgeFacts | null;
  /**
   * The sessions as last read (ADR-120 #2-#3): the learned training time, and whether today already has one (no training reminder today).
   * None: the profile's time, else the default.
   */
  training?: TrainingRhythm | null;
  /** The weigh-ins as last read (ADR-120 #5): the learned weigh-in time, and whether today has one. */
  weighIns?: WeighInRhythm | null;
  /** The user's own training time, minutes after midnight (ADR-120 #4, Your routine); none: learned, else usual. */
  ownTime?: number | null;
  /**
   * The progress photos as last read (ADR-220 #3): the day of the last one and the gap the person goes by. None (no photo yet, or
   * not read): no photo reminder, the starting photo is offered on Progress.
   */
  photo?: { lastOn: string; weeks: number } | null;
  /** The photo reminder switched off on its own (the other kinds stay). */
  photosOff?: boolean;
};

/** Where the training time comes from (ADR-120 #3-#4): the user's own, learned from the sessions, or the usual one (the profile's, else the default). */
export type TrainingTimeSource = 'yours' | 'learned' | 'usual';

/** The training time the reminder goes by, and where it is from. */
export function trainingTimeOf(ownTime: number | null | undefined, training: TrainingRhythm | null | undefined, profileTime: string | undefined): { minute: number; source: TrainingTimeSource } {
  if (ownTime != null) return { minute: ownTime, source: 'yours' };
  if (training?.minute != null) return { minute: training.minute, source: 'learned' };
  return { minute: minutesOf(profileTime ?? P.defaultTrainingTime), source: 'usual' };
}

const WEEKDAYS: Schedule['checkInDay'][] = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const MINUTES_A_DAY = 24 * 60;
const MINUTES_A_WEEK = 7 * MINUTES_A_DAY;

/** "HH:mm" as minutes after midnight; the contract's pattern (Schedule.usualTrainingTime) guarantees the shape. */
export function minutesOf(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

/** A weekday and a minute of that day, moved back by some minutes — across midnight, and Sunday into Saturday. */
function weeklyAt(day: Schedule['checkInDay'], minuteOfDay: number, earlier = 0): ReminderTime {
  const ofWeek = (((WEEKDAYS.indexOf(day) * MINUTES_A_DAY + minuteOfDay - earlier) % MINUTES_A_WEEK) + MINUTES_A_WEEK) % MINUTES_A_WEEK;
  const inDay = ofWeek % MINUTES_A_DAY;
  return { weekday: Math.floor(ofWeek / MINUTES_A_DAY) + 1, hour: Math.floor(inDay / 60), minute: inDay % 60 };
}

/** The phone's calendar day of a moment, as the API writes a day. */
export const dayOf = (moment: Date) =>
  `${moment.getFullYear()}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`;

/** The days after a calendar day, for the weeks the reminders come back by date (rest_resume_weeks). */
function daysAfter(day: string): Date[] {
  const [year, month, date] = day.split('-').map(Number);
  return Array.from({ length: P.restResumeWeeks * 7 }, (_, i) => new Date(year, month - 1, date + i + 1));
}

/** The calendar day before one, so a day itself can start the dated weeks (daysAfter counts from the day after). */
function dayBefore(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return dayOf(new Date(year, month - 1, date - 1));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/**
 * The weigh-in line for a training day (ADR-089 Ek 2), or none: the block is behind and, with every morning from that day
 * to the check-in day weighed, still reachable. The day is inside the block and before the check-in day; a short week,
 * enough, or no calls at all say nothing. The count is the server's; only the mornings left are counted here.
 */
function weighInLine(facts: PlanInput['weighInWeek'], firstCall: FirstCall, day: string): string | null {
  if (facts == null || facts.short || firstCall === 'off') return null;
  const missing = facts.needed - facts.weighed;
  if (missing <= 0 || day < facts.from || day >= facts.to) return null;
  // That day's morning and every one after it up to the check-in day.
  if (missing > daysBetween(day, facts.to) + 1) return null;
  const weekday = WEEKDAYS[new Date(`${facts.to}T00:00:00Z`).getUTCDay()];
  return t(missing === 1 ? 'reminders.training.weighIns.one' : 'reminders.training.weighIns.other', { count: missing, day: t(`onboarding.schedule.dayName.${weekday}`) });
}

export function planReminders({ schedule: kept, programDays, cue, lastOpened, now, muted, mutedUntil, restUntil, firstCall, weighInWeek, meals, mealsOff, walkNudge, training, ownTime, weighIns, photo, photosOff }: PlanInput): Reminder[] {
  // The program's weekdays are the training days (one source, ADR-090 Ek 1); the schedule keeps the rest (check-in day, time).
  const schedule: Schedule | null = kept === null ? null : { ...kept, trainingDays: programDays != null && programDays.length > 0 ? programDays : kept.trainingDays };
  if (muted && mutedUntil === null) return [];
  const plan: Reminder[] = [];
  // A state with a last day still on (K-518): every slot waits for it to end.
  const until = muted && mutedUntil !== null && mutedUntil >= dayOf(now) ? mutedUntil : null;
  // Training waits for the later of a week off and a state.
  const offUntil = [restUntil, until].filter((day): day is string => day !== null && day >= dayOf(now)).sort().at(-1) ?? null;

  if (schedule !== null) {
    // The user's own time, else the one learned from the sessions (ADR-120 #3-#4), else the one the profile has, else the default: no
    // training reminder was ever planned for a new user without one (K-1060).
    const usual = trainingTimeOf(ownTime, training, schedule.usualTrainingTime).minute;
    const title = t('reminders.training.title', { minutes: P.trainingLeadMinutes });
    const body = cue?.trim() || t('reminders.training.body');
    const today = dayOf(now);
    // A session already on today (ADR-120 #2): that day's training reminder is not planned.
    const trainedToday = training != null && training.day === today && training.trainedToday;
    const opens: Opens = { pathname: '/train' };
    const timeOf = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, usual - P.trainingLeadMinutes);
    if (offUntil === null) {
      // In the week's order, so the plan reads Monday first whatever order the profile lists them in. Today's weekday is never weekly
      // (a weekly trigger cannot skip a day a session is done, ADR-120 #2): today, unless trained, and the same weekday after, by date;
      // the next open plans again from its own day.
      const todays = WEEKDAYS[now.getDay()];
      for (const day of WEEKDAYS.filter((d) => schedule.trainingDays.includes(d) && d !== todays)) {
        plan.push({ id: `training-${day}`, kind: 'training', when: weeklyAt(day, usual, P.trainingLeadMinutes), title, body, opens });
      }
      if (schedule.trainingDays.includes(todays)) {
        for (let ahead = 0; ahead <= P.planDaysAhead; ahead += 7) {
          const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
          const at = timeOf(day);
          if (at > now && !(ahead === 0 && trainedToday)) plan.push({ id: `training-${dayOf(day)}`, kind: 'training', when: { at }, title, body, opens });
        }
      }
    } else {
      // A week off (ADR-037 › 51b) or a state (K-518): nothing until it ends — a weekly reminder cannot skip a week — then
      // the training days of the weeks after it, by date, so they come back with no open needed; the next open turns them
      // weekly again.
      for (const day of daysAfter(offUntil ?? dayBefore(today))) {
        if (!schedule.trainingDays.includes(WEEKDAYS[day.getDay()])) continue;
        // Minutes past midnight, the lead taken off: a negative count is the evening before (Date carries it over).
        const at = timeOf(day);
        if (at > now && !(dayOf(day) === today && trainedToday)) plan.push({ id: `training-${dayOf(day)}`, kind: 'training', when: { at }, title, body, opens });
      }
    }
  }

  // The first call's day still to come (K-992): a weekly morning would ring on a check-in day the server opens no check-in
  // on, so the mornings from that day are planned by date and the next open after it turns them weekly. No calls, none.
  const firstOn = typeof firstCall === 'object' && firstCall.on > dayOf(now) ? dayBefore(firstCall.on) : null;
  // The mornings by date start after the later of a state and the day before the first call.
  const checkInAfter = [until, firstOn].filter((day): day is string => day !== null).sort().at(-1) ?? null;
  if (schedule === null || firstCall === 'off') {
    // Nothing to plan a check-in on.
  } else if (checkInAfter === null) {
    const when = weeklyAt(schedule.checkInDay, minutesOf(P.checkInTime));
    plan.push({ id: 'check-in', kind: 'check_in', when, title: t('reminders.checkIn.title'), body: t('reminders.checkIn.body'), opens: { pathname: '/check-in' } });
  } else {
    // The check-in mornings after a state (K-518) or from the first call's day (K-992), by date.
    for (const day of daysAfter(checkInAfter).filter((d) => WEEKDAYS[d.getDay()] === schedule.checkInDay)) {
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutesOf(P.checkInTime));
      plan.push({ id: `check-in-${dayOf(day)}`, kind: 'check_in', when: { at }, title: t('reminders.checkIn.title'), body: t('reminders.checkIn.body'), opens: { pathname: '/check-in' } });
    }
  }

  if (lastOpened !== null) {
    // The calendar's days, not 7 × 24 hours: across a clock change the message keeps the time of day it was opened at.
    const at = new Date(lastOpened);
    at.setDate(at.getDate() + P.quietDays);
    // Already past: this spell's message was due (and went, if it could). One per spell — the next open starts another.
    // Not inside a state still on: the user said why the app is quiet (K-518).
    if (at > now && (until === null || dayOf(at) > until)) {
      plan.push({ id: 'quiet', kind: 'quiet', when: { at }, title: t('reminders.quiet.title'), body: t('reminders.quiet.body'), opens: { pathname: '/' } });
    }
  }

  // The weigh-in morning (ADR-120 #5): while the week's weigh-ins are behind and still reachable, the next morning before the check-in
  // day, at the usual weigh-in time, not a morning already weighed and not inside a state still on. One at a time: the next open plans
  // again from what the scale says. A week off does not stop it (the scale is not training).
  if (weighInWeek != null) {
    const today = dayOf(now);
    const minute = weighIns?.minute ?? minutesOf(P.weighInReminderTime);
    const weighedToday = weighIns != null && weighIns.day === today && weighIns.weighedToday;
    for (let ahead = 0; ahead < daysBetween(today, weighInWeek.to); ahead++) {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
      const day = dayOf(date);
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, minute);
      const line = weighInLine(weighInWeek, firstCall, day);
      if (line === null || at <= now || (day === today && weighedToday) || (until !== null && day <= until)) continue;
      plan.push({ id: `weigh-in-${day}`, kind: 'weigh_in', when: { at }, title: t('reminders.weighIn.title'), body: line, opens: { pathname: '/weigh-in' } });
      break;
    }
  }

  // The meal reminder: a slot still empty, near its usual time. Not inside a state still on (the user said why the app is quiet).
  if (mealsOff !== true) {
    for (const { slot, at, day } of mealMoments(meals ?? null, now)) {
      if (until !== null && day <= until) continue;
      plan.push({ id: `meal-${day}-${slot}`, kind: 'meal', when: { at }, title: t('reminders.meal.title', { slot: t(`food.slot.${slot}`) }), body: t('reminders.meal.body'), opens: { pathname: '/meal', slot } });
    }
  }

  // The evening walk nudge (K-1216, behind a flag): today only, by date, when enough steps were left at the last read and the time is
  // still ahead. Not inside a state still on. The words are the line the home screen shows: an offer, never a debt (U7).
  if (walkNudge != null && walkNudge.day === dayOf(now) && walkNudge.remaining >= P.walkNudgeMinRemaining && (until === null || walkNudge.day > until)) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, minutesOf(P.walkNudgeTime));
    if (at > now) plan.push({ id: `walk-${walkNudge.day}`, kind: 'walk', when: { at }, title: t('reminders.walk.title'), body: walkNudge.body, opens: { pathname: '/walk' } });
  }

  // The photo morning (ADR-220 #3): once, the morning the next window opens, at the weigh-in's time (H1: the photo on the same
  // morning as the scale, before food and training), with the guide in its words. Once that morning has passed it is not planned
  // again: the window stays open on Progress, never chased (U7). Not inside a state still on.
  if (photo != null && photosOff !== true) {
    const opensOn = photoOpensOn(photo.lastOn, photo.weeks);
    const [year, month, date] = opensOn.split('-').map(Number);
    const at = new Date(year, month - 1, date, 0, weighIns?.minute ?? minutesOf(P.weighInReminderTime));
    if (at > now && (until === null || opensOn > until)) {
      plan.push({ id: `photo-${opensOn}`, kind: 'photo', when: { at }, title: t('reminders.photo.title'), body: t('reminders.photo.body'), opens: { pathname: '/progress' } });
    }
  }

  return plan;
}
