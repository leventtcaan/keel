/**
 * The share stickers' words (K-975, ADR-076 #2): four stickers, each from the server's numbers as they are (the workout's
 * summary, the consistency record, the training progress). Nothing is computed beyond a difference of two kilos the
 * server states; no body weight, calorie, body fat or estimated max is ever read here (U4, V3, B10), no blame (U7). The weekly
 * call is a card only as ADR-076 Ek 2 allows: a training or adherence call share.json lists,
 * its sentence and one reason that counts only the plan and the sessions; never a safety call. Drawing them is Sticker.tsx;
 * handing them on is shareImage.ts.
 */
import { formatDate, formatNumber } from '@/copy/format';
import type { components } from '@/api/schema';
import { has, t } from '@/copy';
import { shortLine } from '@/today/callReasons';
import { dayName, exerciseName, shortDate } from '@/train/program';
import type { Move } from '@/train/trainData';
import { type UnitSystem, formatLoad, volumeValue } from '@/units/units';

import { shareParams } from './params';

type Schemas = components['schemas'];

export type StickerKind = 'workout' | 'pr' | 'call' | 'streak' | 'progress';
export type WeekCell = Schemas['ConsistencyWeek']['state'];
/** A number and what it counts. */
export type Stat = { value: string; label: string };
/** The workout's record (or its baseline): the move as the app names it and the set, drawn one over the other, and both as one line to be read out. */
export type Mark = { kind: 'record' | 'baseline'; label: string; text: string; move: string; set: string };
export type Sticker = { kind: StickerKind; kicker: string; title: string; stats: Stat[]; mark?: Mark; lines: string[]; weeks: WeekCell[] };

export type StickerFacts = {
  /** The workout's summary (the server's) and the program day it was done on; the program names the day. */
  workout: { summary: Schemas['WorkoutSummary']; program: Schemas['Program'] | null; programDayId: string | null; endedAt?: string } | null;
  consistency: Schemas['Consistency'] | null;
  progress: Schemas['TrainingProgress'] | null;
  /** The catalog's moves and the user's own, by id. */
  moves: ReadonlyMap<string, Move>;
  /** This week's call, as the server made it (ADR-076 Ek 2); none when there is none or it could not be read. */
  call?: Schemas['Decision'] | null;
};

const NUMBER = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
const plural = (key: string, n: number) => t(`${key}.${n === 1 ? 'one' : 'other'}`);

/** The stickers there is something true to say for, in the order the screen offers them. */
export function stickersFor(facts: StickerFacts, units: UnitSystem): Sticker[] {
  return [workout(facts, units), personalRecord(facts, units), weeklyCall(facts, units), streak(facts), progress(facts, units)].filter((s): s is Sticker => s !== null);
}

/** A set as the app writes it everywhere: a load added to the body is "+2.5 kg × 8" (K-1560). */
const setText = (move: Move | undefined, loadKg: number, reps: number, units: UnitSystem) =>
  t(move?.load === 'BODYWEIGHT_PLUS_EXTERNAL' && loadKg > 0 ? 'workout.added' : 'workoutEnd.set', { load: formatLoad(loadKg, units), reps });
const NO_BREAK = '\u00a0';
/** The day a workout ended, on this phone's calendar ("Oct 13"). */
const endDay = (endedAt: string) => formatDate(new Date(endedAt), { month: 'short', day: 'numeric' });

function workout({ workout: end, moves }: StickerFacts, units: UnitSystem): Sticker | null {
  if (end === null) return null;
  const { summary } = end;
  const day = end.program?.days.find((d) => d.id === end.programDayId);
  const stats: Stat[] = [];
  if (summary.minutes !== undefined) stats.push({ value: String(summary.minutes), label: plural('workoutEnd.minutes', summary.minutes) });
  stats.push({ value: NUMBER(volumeValue(summary.liftedKg, units)), label: t(units === 'METRIC' ? 'workoutEnd.liftedKg' : 'workoutEnd.liftedLb') });
  stats.push({ value: String(summary.workingSets), label: plural('workoutEnd.sets', summary.workingSets) });
  // A record before a baseline; the move as the app names it, the set beside it (ADR-094 Ek 2 › Uygulama #10).
  const marked = summary.marks.find((m) => m.kind === 'RECORD') ?? summary.marks.find((m) => m.kind === 'BASELINE');
  let mark: Mark | undefined;
  if (marked !== undefined) {
    const move = exerciseName(marked.exerciseId, moves);
    // Held together with no-break spaces: "28 kg × 6" never breaks.
    const set = setText(moves.get(marked.exerciseId), marked.loadKg, marked.reps, units).replace(/ /g, NO_BREAK);
    const record = marked.kind === 'RECORD';
    mark = { kind: record ? 'record' : 'baseline', label: t(record ? 'workoutEnd.recordKicker' : 'workoutEnd.baseline'), text: t('share.sticker.mark', { move, set }), move, set };
  }
  const kicker = end.endedAt === undefined ? t('workoutEnd.title') : t('share.sticker.workout.kicker', { date: endDay(end.endedAt) });
  return { kind: 'workout', kicker, title: day === undefined ? t('share.sticker.workout.plain') : dayName(day), stats, mark, lines: [], weeks: [] };
}

function personalRecord({ workout: end, progress: trained, moves }: StickerFacts, units: UnitSystem): Sticker | null {
  const marks = end?.summary.marks ?? [];
  const record = marks.find((m) => m.kind === 'RECORD');
  if (record === undefined) {
    const baseline = marks.find((m) => m.kind === 'BASELINE');
    if (baseline === undefined) return null;
    return { kind: 'pr', kicker: exerciseName(baseline.exerciseId, moves), title: t('workoutEnd.baseline'), stats: [], lines: [t('workoutEnd.baselineBody')], weeks: [] };
  }
  const stats: Stat[] = [{ value: setText(moves.get(record.exerciseId), record.loadKg, record.reps, units), label: t('share.sticker.pr.best') }];
  const lift = trained?.lifts.find((l) => l.exerciseId === record.exerciseId);
  if (lift !== undefined && gain(lift) > 0) {
    stats.push({ value: t('share.sticker.pr.change', { load: formatLoad(gain(lift), units) }), label: t('share.sticker.pr.since', { date: shortDate(lift.baseline.day) }) });
  }
  return { kind: 'pr', kicker: t('share.sticker.pr.kicker'), title: exerciseName(record.exerciseId, moves), stats, lines: [], weeks: [] };
}

/**
 * This week's call (ADR-076 Ek 2): its sentence as the call screen says it, and the first reason share.json lists
 * (the plan's and the lifts'; never one about the body, the food or the scale) whose short line counts only what it allows (the
 * plan's and the sessions' counts; never a weight pace or a calorie step). Only a call share.json
 * lists by its copy key; never one resting on the safety net. No reason that can be said: no card.
 */
function weeklyCall({ call }: StickerFacts, units: UnitSystem): Sticker | null {
  if (call == null || call.safety === true || !shareParams.callCardKeys.includes(call.copyKey)) return null;
  const title = `${call.copyKey}.title`;
  if (!has(title)) return null;
  const allowed = new Set(shareParams.callCardReasonNumbers);
  const reason = call.reasons
    .filter((r) => shareParams.callCardReasonRules.includes(r.rule) && has(`decision.ruleShort.${r.rule}`))
    .filter((r) => [...t(`decision.ruleShort.${r.rule}`).matchAll(/\{(\w+)\}/g)].every(([, name]) => allowed.has(name)))
    .map((r) => shortLine(r, units))
    .find((line): line is string => line !== null);
  if (reason === undefined) return null;
  return { kind: 'call', kicker: t('share.sticker.call.kicker'), title: t(title), stats: [], lines: [reason], weeks: [] };
}

/** The kilos a lift's best set is above its baseline: two numbers the server gives, one subtraction. */
const gain = (lift: Schemas['LiftProgress']) => lift.best.loadKg - lift.baseline.loadKg;

function streak({ consistency }: StickerFacts): Sticker | null {
  const record = consistency?.record;
  if (consistency == null || record === undefined || record.countedWeeks === 0) return null;
  const lines = record.forgivenWeeks > 0 ? [t(`share.sticker.streak.spare.${record.forgivenWeeks === 1 ? 'one' : 'other'}`, { count: record.forgivenWeeks })] : [];
  return {
    kind: 'streak',
    kicker: t('share.sticker.streak.kicker'),
    title: t('share.sticker.streak.title', { onTrack: record.onTrackWeeks, counted: record.countedWeeks }),
    stats: [],
    lines,
    weeks: consistency.weeks.map((w) => w.state),
  };
}

function progress({ consistency, progress: trained, moves }: StickerFacts, units: UnitSystem): Sticker | null {
  const gained = (trained?.lifts ?? []).filter((l) => l.stronger && gain(l) > 0);
  if (gained.length === 0) return null;
  // Most kilos first; lifts that gained the same stay in the program's order.
  const top = gained.map((lift, order) => ({ lift, order })).sort((a, b) => gain(b.lift) - gain(a.lift) || a.order - b.order).slice(0, shareParams.progressLifts);
  const weeks = consistency?.record.countedWeeks ?? 0;
  return {
    kind: 'progress',
    kicker: t('share.sticker.progress.kicker'),
    title: weeks > 0 ? t(`share.sticker.progress.inWeeks.${weeks === 1 ? 'one' : 'other'}`, { count: weeks }) : t('share.sticker.progress.soFar'),
    stats: [],
    lines: top.map(({ lift }) => t('share.sticker.progress.lift', { move: exerciseName(lift.exerciseId, moves), load: formatLoad(gain(lift), units) })),
    weeks: [],
  };
}
