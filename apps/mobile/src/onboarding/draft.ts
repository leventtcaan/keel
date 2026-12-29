/**
 * The onboarding draft (K-306): the answers so far, kept as typed (text fields stay text until the end, so a half-typed
 * "17" is not rejected mid-word), the rule for leaving each step, and the profile the finished draft becomes.
 * Pure: the screens and the tests share it. The order of the steps is the route's (flow.ts).
 */
import type { components } from '@/api/schema';
import { type UnitSystem, heightCmFromImperial, parseWaistCm, parseWeightKg, roundTo } from '@/units/units';

import { type Answers, type RetiredStep, walk } from './flow';
import { type FirstStep, answered } from './planFirst';
import { defaultTrainingDays, onboardingParams as P } from './params';
import type { StartingWeights } from './weights';

type Schemas = components['schemas'];
export type Weekday = Schemas['Weekday'];
export type Profile = Schemas['Profile'];
export type AnyProfile = Profile | Schemas['ProfileBasics'];
export type Equipment = Schemas['ProgramEquipment'];

export const WEEK: readonly Weekday[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export type Draft = {
  goal: Profile['goal'] | null;
  experience: Schemas['Experience'] | null;
  programChoice: Profile['programChoice'] | null;
  /** Placed by the app from the number of days chosen (ADR-072 #4, default_day_sets). */
  trainingDays: Weekday[];
  /** Metric fills `cm`, imperial `feet` and `inches`; only the fields of the units shown count. */
  height: { cm: string; feet: string; inches: string };
  birthYear: string;
  sex: Schemas['Sex'] | null;
  activityLevel: Schemas['ActivityLevel'] | null;
  healthConsent: 'granted' | 'declined' | null;
  weight: string;
  waist: string;
  /** The starting weights set, in kg by move (weights.ts); a move not here is skipped (ADR-072 #5). */
  startingWeights: StartingWeights;
  ids: { weighIn: string; waist: string };
  /**
   * The program the user brought in, as the server kept it (PUT /v1/program, K-968) and as the review left it; its review
   * rides on it. Set, it is the user's program on the server already: the end of the walk keeps it and builds none.
   */
  ownProgram: Schemas['Program'] | null;
  /** The catalog's load types and movement kinds, also available for any changes made by the review. */
  ownProgramCatalog: NonNullable<Answers['ownProgramCatalog']>;
  /** The user decided on that program's review: changes applied, or kept as it is (ADR-073 #3). */
  reviewed: boolean;
  /** Walked with no account yet: the plan comes first and the answers wait on the phone (K-1588, planFirst.ts). */
  planFirst: boolean;
  /** They said they are 18 or older, before the first question (ADR-286 Ek 1 #3). */
  adult: boolean;
  /** What the program is built for (ADR-289); not asked when none is built. */
  equipment: Equipment | null;
  /** They only want to log: no program is built and none is brought in. */
  justLog: boolean;
  /** A program of their own, to be brought in later from the Workout tab. */
  ownLater: boolean;
  /** The one offer after the plan was on screen: never a second time (ADR-286 #2). */
  offered: boolean;
};

export const emptyDraft: Draft = {
  goal: null,
  experience: null,
  programChoice: null,
  trainingDays: [],
  height: { cm: '', feet: '', inches: '' },
  birthYear: '',
  sex: null,
  activityLevel: null,
  healthConsent: null,
  weight: '',
  waist: '',
  startingWeights: {},
  ids: { weighIn: '', waist: '' },
  ownProgram: null,
  ownProgramCatalog: [],
  reviewed: false,
  planFirst: false,
  adult: false,
  equipment: null,
  justLog: false,
  ownLater: false,
  offered: false,
};

/** What the health data consent covers, unanswered: a consent declined leaves none of it behind. */
export const withoutHealth: Pick<Draft, 'height' | 'birthYear' | 'sex' | 'activityLevel' | 'weight' | 'waist'> = {
  height: emptyDraft.height,
  birthYear: '',
  sex: null,
  activityLevel: null,
  weight: '',
  waist: '',
};

/**
 * Where the walk's own answers start (prototype S.ob.daysN: 3): the days question opens on three boxes' worth of days, a tap
 * away from another count. Not in `emptyDraft`, which asks everything. The sex has no start: it feeds the energy math and the
 * observation days, so it is always the person's own answer (K-1049, orchestrator decision).
 */
export function startingAnswers(): Pick<Draft, 'trainingDays'> {
  return { trainingDays: defaultTrainingDays(P.defaultTrainingDays) ?? [] };
}

/**
 * A program brought in (ADR-073 #1) answers the days question: its weekdays are the training days, Monday first. A day
 * on no weekday adds none. A program brought in anew is reviewed anew.
 */
export function broughtProgram(program: Schemas['Program']): Pick<Draft, 'ownProgram' | 'trainingDays' | 'reviewed'> {
  const on = new Set(program.days.flatMap((day) => (day.weekday === undefined ? [] : [day.weekday])));
  return { ownProgram: program, trainingDays: WEEK.filter((weekday) => on.has(weekday)), reviewed: false };
}

export type BirthYearProblem = 'missing' | 'not_a_year' | 'too_young';

/**
 * Only the year is kept, so an adult is someone certainly 18 on every day of this year: born at least 19 years before
 * it (ADR-027 #13, the contract's rule). A younger year is never sent.
 */
export function birthYearProblem(typed: string, thisYear: number): BirthYearProblem | null {
  const text = typed.trim();
  if (text === '') return 'missing';
  if (!/^\d{4}$/.test(text)) return 'not_a_year';
  const year = Number(text);
  if (year < P.birthYearMin || year > thisYear) return 'not_a_year';
  return thisYear - year < P.adultMinYearGap ? 'too_young' : null;
}

const wholeNumber = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);
const decimalNumber = (text: string): number | null =>
  /^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : null;

/**
 * Whole centimetres, rounded once (ADR-029), within what the profile accepts; null when it is not a height. Imperial with the
 * centimetres kept beside the inches: a height answered in centimetres and only shown in whole inches since the units changed
 * (wheels.ts › heightForUnits); the centimetres are the answer until an inch is picked (which clears them), so 176 cm stays 176.
 */
export function heightCm(height: Draft['height'], system: UnitSystem): number | null {
  let cm: number | null;
  if (system === 'METRIC' || (height.cm.trim() !== '' && height.feet.trim() !== '')) {
    const typed = decimalNumber(height.cm);
    cm = typed === null ? null : roundTo(typed, 0);
  } else {
    const feet = wholeNumber(height.feet);
    const inches = height.inches.trim() === '' ? 0 : wholeNumber(height.inches);
    cm = feet === null || inches === null || inches >= 12 ? null : heightCmFromImperial(feet, inches);
  }
  return cm !== null && cm >= P.heightMinCm && cm <= P.heightMaxCm ? cm : null;
}

/** Whether the step's answers let the user go on. The information steps ask nothing. */
export function stepComplete(step: FirstStep | RetiredStep, draft: Draft, system: UnitSystem, thisYear: number): boolean {
  switch (step) {
    case 'goal':
      return draft.goal !== null;
    case 'experience':
      return draft.experience !== null;
    case 'program':
      return draft.programChoice !== null;
    case 'ownProgram':
      return draft.ownProgram !== null;
    case 'review':
      return draft.ownProgram !== null && draft.reviewed;
    case 'equipment':
      return draft.equipment !== null;
    case 'days':
      return draft.trainingDays.length > 0;
    case 'consent':
      return draft.healthConsent !== null;
    case 'about':
      return (
        heightCm(draft.height, system) !== null &&
        birthYearProblem(draft.birthYear, thisYear) === null &&
        draft.sex !== null &&
        (draft.healthConsent !== 'granted' || healthAnswersValid(draft, system))
      );
    case 'activity':
      return draft.activityLevel !== null;
    case 'weights':
      // Continue sends the weights set; with none, the step's own "Skip" goes on (each move skippable, ADR-072 #5).
      return Object.keys(draft.startingWeights).length > 0;
    case 'photos':
    case 'expectations':
    case 'appleHealth':
      return true;
  }
}

/**
 * The first thing about you still needs, in the screen's order, for the line under a grey Continue (ADR-150 #2): an untouched
 * wheel is not an answer. null when nothing is missing, or when what is wrong says so itself (a waist that is not one).
 */
export function missingAbout(draft: Draft, system: UnitSystem, thisYear: number): 'height' | 'weight' | 'born' | 'sex' | null {
  if (heightCm(draft.height, system) === null) return 'height';
  if (draft.healthConsent === 'granted' && startingWeightKg(draft.weight, system) === null) return 'weight';
  if (birthYearProblem(draft.birthYear, thisYear) !== null) return 'born';
  if (draft.sex === null) return 'sex';
  return null;
}

/** With the consent, about you asks the weight (needed for the starting calories, K-114) and, if typed, the waist. */
function healthAnswersValid(draft: Draft, system: UnitSystem): boolean {
  return startingWeightKg(draft.weight, system) !== null && (draft.waist.trim() === '' || startingWaistCm(draft.waist, system) !== null);
}

// Within what the server keeps (the contract's bounds, after the one rounding): a value it would refuse must not leave
// onboarding looking saved and then vanish from the queue.
const within = (value: number | null, max: number) => (value !== null && value > 0 && value <= max ? value : null);

/** The starting weight in kg, rounded once (K-310); null when it is not one the server keeps. */
export function startingWeightKg(typed: string, system: UnitSystem): number | null {
  return within(parseWeightKg(typed, system), P.weighInMaxKg);
}

/** The waist in cm, rounded once; null when it is not one the server keeps. */
export function startingWaistCm(typed: string, system: UnitSystem): number | null {
  return within(parseWaistCm(typed, system), P.waistMaxCm);
}

type Context = { units: UnitSystem; timeZone: string; thisYear: number };

/** The steps a profile needs left unanswered; the starting weights go to the program, not the profile, and may all be skipped. */
const unanswered = (draft: Draft, units: UnitSystem, thisYear: number) =>
  walk(draft).find((step) => step !== 'weights' && !stepComplete(step, draft, units, thisYear));

/** Whether the walk's answers make a profile (the plan can be prepared on them). */
export function profileReady(draft: Draft, units: UnitSystem, thisYear: number): boolean {
  if (draft.planFirst) return answered(draft, units, thisYear);
  return unanswered(draft, units, thisYear) === undefined;
}

/** The profile to PUT. Throws on a draft that is not complete: the screens only offer "finish" once it is. */
export function toProfile(draft: Draft, { units, timeZone, thisYear }: Context): AnyProfile {
  if (draft.planFirst) return planFirstProfile(draft, { units, timeZone, thisYear });
  const incomplete = unanswered(draft, units, thisYear);
  if (incomplete !== undefined) throw new Error(`onboarding step ${incomplete} is not complete`);
  // Checked by stepComplete above; the non-null reads below cannot fail. Last month's sessions and a usual time are no
  // longer asked, so none goes out (ADR-072 #4).
  return {
    goal: draft.goal!,
    sex: draft.sex!,
    heightCm: heightCm(draft.height, units)!,
    birthYear: Number(draft.birthYear.trim()),
    activityLevel: draft.activityLevel!,
    experience: draft.experience!,
    programChoice: draft.programChoice!,
    schedule: {
      trainingDays: draft.trainingDays,
      checkInDay: P.checkInDay,
      timeZone,
    },
    units,
  };
}

/**
 * The same for the walk before the account. Without the consent nothing about the body was asked, and what comes out is the basics,
 * which have no place for it (K-1594). Training days are only those a program is built on: a program brought in names its own, and
 * someone who only logs has none.
 */
function planFirstProfile(draft: Draft, { units, timeZone, thisYear }: Context): AnyProfile {
  if (!answered(draft, units, thisYear)) throw new Error('onboarding is not complete');
  const basics = {
    goal: draft.goal!,
    experience: draft.experience!,
    programChoice: draft.programChoice!,
    schedule: {
      trainingDays: draft.programChoice === 'BUILD_ONE_FOR_ME' || draft.ownProgram !== null ? draft.trainingDays : [],
      checkInDay: P.checkInDay,
      timeZone,
    },
    units,
  };
  if (draft.healthConsent !== 'granted') return basics;
  return { ...basics, sex: draft.sex!, heightCm: heightCm(draft.height, units)!, birthYear: Number(draft.birthYear.trim()), activityLevel: draft.activityLevel! };
}
