/**
 * What the home screen and lock screen widgets say (K-1391, ADR-191), from what Today has just read: nothing is asked of the server
 * for them, and nothing is decided here (U1): the call is the engine's label, the food left the server's range shown as its middle
 * (ADR-090 #5), the weigh-ins the server's count, today's training the Train tab's own rule (`todayCardOf`).
 *
 * Two sides, by where the widget is seen:
 * - `lock`: the lock screen and StandBy are seen without unlocking. No weight, no calorie, no protein (V3, ADR-048 #2): the call's
 *   label and when it is looked at again, today's training by its name, and the weigh-ins as a count of mornings ("2 of 4"). A count of
 *   entries is not a health measure; a kilo or a calorie is.
 * - `home`: the home screen, seen unlocked, adds the food left today. Marked privacy-sensitive in the layout too, so StandBy and a
 *   locked phone that shows home widgets redact it where the user has asked iOS to.
 *
 * Every line is a whole sentence of the copy file (K2), so the widget extension only lays them out. No blame (U7): food past its target
 * is said as the app says it, once, never as a debt for tomorrow.
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { budgetLine, kcalShown } from '@/food/budget';
import { mid } from '@/food/single';
import type { Loaded } from '@/today/today';
import { type TodayCard } from '@/today/todayWorkout';
import { weekdayOf } from '@/today/week';
import { type WeighInWeek, counterOf } from '@/today/weighInWeek';
import { dayName } from '@/train/program';

import { lockScreenCall } from './lockScreen';

type Schemas = components['schemas'];

/** Where a tap on each part opens (expo-router paths under the app's scheme). */
export const WIDGET_LINKS = { today: 'keel:///', train: 'keel:///train', food: 'keel:///food', weighIn: 'keel:///weigh-in', call: 'keel:///weekly-update' } as const;

export type WidgetLines = {
  /** Today's training: "Upper A", "Rest day", "Done today". */
  train: string;
  /** Under it, or null: "Next: Lower A on Thursday", "Under way". */
  trainSub: string | null;
  /** Where the training line opens: the session under way or today's, else the Train tab. */
  trainLink: string;
  /** The week's call by its label ("Keep going"), and when it is looked at again ("Next call Mon 7 Dec"), or null. */
  call: string;
  callNext: string | null;
  /** The week's weigh-ins as a count ("2 of 4", and "2/4" for the lock screen's ring); null before there is a week to count. */
  weighIns: string | null;
  weighInsShort: string | null;
  weighInsReached: boolean;
  /** The inline lock screen widget's one line ("Keep going · Upper A"), and the rectangle's last ("Upper A · Weigh-ins 2 of 4"). */
  inline: string;
  lockFoot: string;
};

export type WidgetFood = {
  /** "Food left", "Over by", "Around target", as Today's food line says it. */
  lead: string;
  /** "1,240 kcal", or null where the range says neither left nor past. */
  kcal: string | null;
  /** "86 g protein", or "Protein target reached". */
  protein: string;
};

/** What a widget is given: the words for both sides, and the food only for the home screen. */
export type WidgetSnapshot = {
  /** The day it was read for, and the end of the week its weigh-ins count (the call's day), for the next midnight's entry. */
  day: string;
  weekTo: string | null;
  /** The lines before they are joined into the lock screen's (`joined`), kept so the next day's can be joined again. */
  base: Base;
  lines: WidgetLines;
  food: WidgetFood | null;
};

export type SnapshotInput = {
  day: string;
  card: TodayCard;
  /** The week's call as Today read it; a call behind the subscription (`locked`) is said to be ready, never what it says. */
  decision: Loaded<Schemas['Decision']> | { state: 'locked' };
  weighInWeek: WeighInWeek | null;
  budget: Loaded<Schemas['DayBudget']>;
};

function trainOf(card: TodayCard): Pick<WidgetLines, 'train' | 'trainSub' | 'trainLink'> {
  switch (card.kind) {
    case 'session':
      return { train: dayName(card.day), trainSub: t('widget.train.today'), trainLink: WIDGET_LINKS.train };
    case 'open':
      return { train: card.day === null ? t('widget.train.free') : dayName(card.day), trainSub: t('widget.train.underWay'), trainLink: WIDGET_LINKS.train };
    case 'done':
      return { train: t('widget.train.done'), trainSub: card.day === null ? null : dayName(card.day), trainLink: WIDGET_LINKS.train };
    case 'moved':
      return { train: t('widget.train.rest'), trainSub: t('widget.train.moved', { name: dayName(card.day), weekday: t(`onboarding.schedule.dayName.${weekdayOf(card.to)}`) }), trainLink: WIDGET_LINKS.train };
    case 'skipped':
      return { train: t('widget.train.rest'), trainSub: t('widget.train.skipped', { name: dayName(card.day) }), trainLink: WIDGET_LINKS.train };
    case 'restWeek':
      return { train: t('widget.train.restWeek'), trainSub: null, trainLink: WIDGET_LINKS.train };
    case 'rest':
      return { train: t('widget.train.rest'), trainSub: null, trainLink: WIDGET_LINKS.train };
    case 'none':
      return { train: t('widget.train.none'), trainSub: null, trainLink: WIDGET_LINKS.train };
  }
}

function foodOf(budget: SnapshotInput['budget']): WidgetFood | null {
  if (budget.state !== 'ready') return null;
  const { kcal, protein } = budgetLine(budget.value.left);
  const amount = (value: number, unit: string) => t('food.budget.single', { value: formatNumber(value), unit });
  return {
    lead: t(kcal.kind === 'left' ? 'thisWeek.food.left' : kcal.kind === 'over' ? 'thisWeek.food.over' : 'thisWeek.food.around'),
    kcal: kcal.kind === 'around' ? null : amount(kcalShown(kcal), t('food.budget.kcalUnit')),
    protein: protein.kind === 'done' ? t('food.budget.proteinDone') : amount(mid(protein), t('food.budget.proteinUnit')),
  };
}

type Base = Omit<WidgetLines, 'weighIns' | 'inline' | 'lockFoot' | 'weighInsShort'> & { counted: { count: number; needed: number } | null };

/** The lines made of other lines, each a sentence of the copy file: the inline lock screen widget's, the rectangle's last, the ring's. */
function joined({ counted, ...base }: Base): WidgetLines {
  return {
    ...base,
    weighIns: counted === null ? null : t('thisWeek.counter.of', counted),
    weighInsShort: counted === null ? null : t('widget.weighInsShort', counted),
    inline: base.callNext === null ? base.call : t('widget.inline', { call: base.call, train: base.train }),
    lockFoot: counted === null ? base.train : t('widget.lockFoot', { train: base.train, count: counted.count, needed: counted.needed }),
  };
}

export function widgetSnapshot({ day, card, decision, weighInWeek, budget }: SnapshotInput): WidgetSnapshot {
  const call = decision.state === 'locked' ? { line: t('widget.call.ready'), next: null } : lockScreenCall(decision.state === 'ready' ? decision.value : null);
  const counter = weighInWeek === null ? null : counterOf(weighInWeek, day);
  const base: Base = {
    ...trainOf(card),
    call: call.line,
    callNext: call.next,
    counted: counter === null ? null : { count: counter.count, needed: counter.needed },
    weighInsReached: counter?.reached === true,
  };
  return { day, weekTo: weighInWeek?.to ?? null, base, lines: joined(base), food: foodOf(budget) };
}

/**
 * The same widget from the next midnight, before the app has read the new day: the call still holds (it is the week's) and the
 * week's weigh-ins while the week lasts; today's training and food do not, so they say to open the app instead of yesterday's.
 */
export function nextDay(snapshot: WidgetSnapshot, day: string): WidgetSnapshot {
  const weekOver = snapshot.weekTo === null || day > snapshot.weekTo;
  const base: Base = {
    ...snapshot.base,
    train: t('widget.newDay'),
    trainSub: null,
    trainLink: WIDGET_LINKS.today,
    ...(weekOver ? { counted: null, weighInsReached: false } : {}),
  };
  return { day, weekTo: snapshot.weekTo, base, lines: joined(base), food: null };
}

/** Signed out, or nothing read yet: one line that says where to start, nothing of anyone's week. */
export function emptySnapshot(day: string): WidgetSnapshot {
  const base: Base = { train: t('widget.empty'), trainSub: null, trainLink: WIDGET_LINKS.today, call: t('widget.call.none'), callNext: null, counted: null, weighInsReached: false };
  return { day, weekTo: null, base, lines: joined(base), food: null };
}
