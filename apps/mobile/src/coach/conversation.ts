/**
 * What the coach says (K-509, ADR-043 #76, ADR-092): the server sends either the model's words, which it checked (every number one
 * the engine gave, nothing that changes or concedes the call: `reply`), or what a message is about and which of the call's rules
 * answers it, or the key of the engine's own words; the phone shows the checked words as they came and says the rest from the
 * copy. A topic not about the call (a doctor, something else) says only itself: no call "standing" after a doctor (U6), and no
 * model words. The day's chips are answered here, without the model: no quota, nothing sent.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { has } from '@/copy';
import { type CallRead, chips, load, type TodayData } from '@/today/today';

import { type EntryDraft, entryDrafts } from './entryDrafts';
import type { Offer } from './OfferCard';
import { type MealDraft, type MealPick, mealDrafts, mealPicks } from './mealDraft';

type Schemas = components['schemas'];

/** A line the coach says: a copy key and its values. */
export type Line = { key: string; values?: Record<string, string | number> };

/**
 * What the coach says back: the model's checked words (`text`, ADR-092) before its lines, the call it is about, a way on (today's
 * session, by its program day), and the meals it drafted for the person to save (ADR-277 #3, K-1480).
 */
export type Said = {
  lines: Line[];
  text?: string;
  heading?: string;
  call?: Schemas['CoachCall'];
  open?: { key: string; day: string };
  drafts?: MealDraft[];
  /** Meals to choose on the meal screen (K-1484): found, but an amount or a food not sure. */
  picks?: MealPick[];
  /** A weigh-in, sets, cardio, today's swap or something to remember (K-1481), each saved with one tap. */
  entries?: EntryDraft[];
  /** What the subscription adds here, where the rule-based coach stops (ADR-279 #5): the server's, never the phone's. */
  offer?: Offer;
  /** A doctor's matter (U6): its answer leads on to saying life got in the way, and its question is nothing to remember (tour O36, O37). */
  health?: boolean;
};

/** How a day is shown ("Mon, Oct 5"), handed in so this stays a pure reading of the answer. */
type DayWords = (day: string) => string;

/** Topics not about the call: their own sentence and nothing of the call standing (U6: a doctor first), whatever came. */
const NOT_ABOUT_THE_CALL = new Set<Schemas['CoachAnswer']['topic']>(['HEALTH', 'LOG', 'SWAP', 'REMEMBER', 'OFF_TOPIC']);

/**
 * Logging talk (K-1480), a swap for today and something to remember (K-1481): not about the call, but the server shows their checked
 * words, and their drafts with them.
 */
const RECORDING = new Set<Schemas['CoachAnswer']['topic']>(['LOG', 'SWAP', 'REMEMBER']);

/** Whether the model's checked words are shown: about the call, or logging talk; never for a doctor or something else (U6). */
const wordsShown = (answer: Schemas['CoachAnswer']) =>
  answer.mode === 'MODEL' && answer.reply !== undefined && (answer.topic === undefined || RECORDING.has(answer.topic) || !NOT_ABOUT_THE_CALL.has(answer.topic));

export function linesOf(answer: Schemas['CoachAnswer'], date: DayWords): Line[] {
  // The engine's own words; a key missing is the call as it stands, never an empty answer.
  if (answer.mode === 'DETERMINISTIC') return [{ key: answer.copyKey ?? 'coach.answer.call' }];
  const lines: Line[] = [];
  const aboutTheCall = answer.topic === undefined || !NOT_ABOUT_THE_CALL.has(answer.topic);
  // The model's words, checked on the server, say the topic and the rule themselves; the call then stands, in the app's words —
  // after logging talk, nothing more: it is not about the call.
  if (wordsShown(answer)) {
    if (aboutTheCall && answer.call !== undefined) lines.push(stands(answer.call.nextCallOn, date));
    return lines;
  }
  if (answer.topic !== undefined) lines.push({ key: `coach.topic.${answer.topic.toLowerCase()}` });
  // Only a topic about the call carries a rule; after it, the call stands until new data looks at it again.
  if (answer.rule !== undefined && !NOT_ABOUT_THE_CALL.has(answer.topic)) {
    const rule = `decision.rule.${answer.rule}`;
    if (has(rule)) lines.push({ key: rule });
    if (answer.call !== undefined) lines.push(stands(answer.call.nextCallOn, date));
  }
  return lines;
}

/** The chips the day offers (today.chips.*), each answered on the phone. */
const CHIP_WORDS: Record<string, string> = {
  'today.chips.weighIn': 'coach.chip.weighIn',
  'today.chips.start': 'coach.chip.start',
  'today.chips.swap': 'coach.chip.swap',
};

export function isChip(key: string): boolean {
  return key === 'today.chips.why' || key in CHIP_WORDS;
}

/** A meal said in words, read into a draft of the database's foods (K-504): always on offer in the coach. */
export const MEAL_CHIP = 'coach.meal.chip';

/** The starter questions (ADR-092 #7), for the model: the first is sent as it is; the second is the start of the user's own. */
export const STARTERS = ['week', 'whatif'] as const;

/**
 * The ready questions under the box (ADR-092 Ek 2 #4): questions only, each one the day gives a reason for, three at most. Without the
 * model (today, everyone): why this call (a call read), why weigh in every morning (none today), how it works. With the model on
 * and paid for, the questions it answers: this week, and what if. "Explain this call" is not one: "Why this call?" asks it.
 */
export function readyQuestions(today: TodayData, day: string, modelOn: boolean): string[] {
  const own = chips(today, day).filter((key) => key === 'today.chips.why' || key === 'today.chips.weighIn');
  if (modelOn) return [...own.filter((key) => key === 'today.chips.why'), ...STARTERS.map((starter) => `coach.starter.${starter}`)];
  return [...own, 'today.chips.start'].slice(0, 3);
}

/**
 * A chip's answer. "Why this call?": every rule's sentence (none for a safety call — its general change only, ADR-028
 * #24) and that the call stands, with the call; no call yet says so; a call that could not be read is not "none" — it
 * says it could not be read (and without the health data consent, that it needs it).
 */
export function chipAnswer(chip: string, decision: CallRead, date: DayWords, session?: string): Said {
  if (chip === 'today.chips.why') {
    if (decision.state === 'none') return { lines: [{ key: 'coach.answer.no_call' }] };
    if (decision.state === 'consent') return { lines: [{ key: 'today.consent.body' }] };
    // A call the account has not unlocked (ADR-091 Ek 1): that it is ready, nothing of what it says.
    if (decision.state === 'locked') return { lines: [{ key: 'lockedCall.line', values: { date: date(decision.value.weekOf) } }] };
    // The call needs no subscription (ADR-056 #10): that answer here is one more call not read.
    if (decision.state === 'failed' || decision.state === 'subscription') return { lines: [{ key: 'coach.chip.unread' }] };
    const call = decision.value;
    const reasons = call.safety === true ? [] : call.reasons.map((reason) => `decision.rule.${reason.rule}`).filter((key) => has(key));
    return {
      lines: [...reasons.map((key) => ({ key })), stands(call.nextCallOn, date)],
      call: { decisionId: call.id, copyKey: call.copyKey, nextReview: call.nextReview, nextCallOn: call.nextCallOn },
    };
  }
  const said: Said = { lines: [{ key: CHIP_WORDS[chip] }] };
  // A different move is done in the session (its "add a move"), opened on today's program day as Train opens it.
  return chip === 'today.chips.swap' && session !== undefined ? { ...said, open: { key: 'coach.chip.openWorkout', day: session } } : said;
}

/**
 * That the call stands, until the day the next call opens: the server's Decision.nextCallOn (U1; the phone works out no
 * date, and not nextReview, which is the engine's window for the data). Without it the sentence has no date.
 */
function stands(nextCallOn: string | undefined, date: DayWords): Line {
  return nextCallOn === undefined ? { key: 'coach.answer.standsNoDate' } : { key: 'coach.answer.stands', values: { date: date(nextCallOn) } };
}

/** A topic of the rule-based coach (ADR-279 #2). */
export type FreeTopic = Schemas['CoachFreeTopic'];

/** The rule-based coach's chips, without a subscription (ADR-279 #4): every topic it answers from the data, in this order. */
export const FREE_CHIPS: FreeTopic[] = ['WHY_CALL', 'THIS_WEEK', 'PROTEIN', 'STEPS', 'TRAINING', 'WEIGHT', 'FOOD_LOGGING', 'WHAT_IF'];

/** A chip's words (coach.free.chip.*). */
export const freeChipKey = (topic: FreeTopic) => `coach.free.chip.${topic.toLowerCase()}`;

/** How a weight in kg is said in the person's unit, handed in as the day is. */
type WeightWords = (kg: number) => string;

/**
 * The rule-based coach's lines (ADR-279 #3): the app's sentences as the server named them, its numbers as numbers, its weights in the
 * person's unit and its day as the app says one. A key this build does not have is left out (the contract's word).
 */
export function freeLines(free: Schemas['CoachFreeAnswer'], date: DayWords, weight: WeightWords): Line[] {
  return free.lines.filter((line) => has(line.key)).map((line) => {
    const values: Record<string, string | number> = { ...(line.numbers ?? {}) };
    Object.entries(line.weights ?? {}).forEach(([name, kg]) => (values[name] = weight(kg)));
    if (line.date !== undefined) values.date = date(line.date);
    return Object.keys(values).length === 0 ? { key: line.key } : { key: line.key, values };
  });
}

export type Asked =
  | { state: 'ready'; said: Said; standard: boolean }
  | { state: 'consent' }
  /** The model's answer needs a subscription (403 ENTITLEMENT_REQUIRED, K-703): the way to the plans (K-702). */
  | { state: 'subscription' }
  | { state: 'failed' };

/**
 * A message to the coach: its answer said from the copy, the engine's own words marked as such; or why there is none. `free`: a chip's
 * topic for the rule-based coach and how it says a weight (ADR-279); its answer is said from its own lines, with its card.
 */
export async function ask(api: ApiClient, text: string, date: DayWords, decisionId?: string, free?: { topic?: FreeTopic; weight: WeightWords }): Promise<Asked> {
  const body = { text, ...(decisionId === undefined ? {} : { decisionId }), ...(free?.topic === undefined ? {} : { topic: free.topic }) };
  const answer = await load(() => api.POST('/v1/coach/messages', { body }));
  if (answer.state === 'consent') return { state: 'consent' };
  if (answer.state === 'subscription') return { state: 'subscription' };
  if (answer.state !== 'ready') return { state: 'failed' };
  const { value } = answer;
  if (value.free !== undefined) {
    const lines = freeLines(value.free, date, free?.weight ?? String);
    const said: Said = { lines: lines.length > 0 ? lines : [{ key: 'coach.answer.call' }], ...(value.call === undefined ? {} : { call: value.call }) };
    if (value.free.offer !== undefined) said.offer = value.free.offer.reason;
    if (value.free.topic === 'HEALTH') said.health = true;
    return { state: 'ready', said, standard: false };
  }
  // A topic not about the call shows no card either: nothing says the call stands after "your doctor comes first" (U6).
  const aboutTheCall = value.mode === 'DETERMINISTIC' || !NOT_ABOUT_THE_CALL.has(value.topic);
  const shown = wordsShown(value);
  // The meals the coach drafted go with its shown words (ADR-277 #7: the server sends none for a doctor or something else), or on logging
  // talk with the app's own sentence when the server dropped the words (K-1484: the draft is the server's, checked without them).
  const carried = shown || (value.mode === 'MODEL' && RECORDING.has(value.topic));
  const drafts = carried ? mealDrafts(value.drafts) : [];
  const picks = carried ? mealPicks(value.drafts) : [];
  const entries = carried ? entryDrafts(value.drafts) : [];
  const said: Said = { lines: linesOf(value, date), text: shown ? value.reply : undefined, call: aboutTheCall ? value.call : undefined };
  // A doctor's matter, from the model's topic or the engine's safe sentence (U6).
  if (value.topic === 'HEALTH' || value.copyKey === 'coach.topic.health') said.health = true;
  return {
    state: 'ready',
    said: { ...said, ...(drafts.length > 0 ? { drafts } : {}), ...(picks.length > 0 ? { picks } : {}), ...(entries.length > 0 ? { entries } : {}) },
    standard: value.mode === 'DETERMINISTIC',
  };
}

export type Read = { state: 'ready'; draft: Schemas['MealDraft'] } | { state: 'consent' } | { state: 'subscription' } | { state: 'failed' };

/** A meal in words, read into a draft (K-504): the database's foods for each, nothing of what they hold (U1). */
export async function readMeal(api: ApiClient, text: string): Promise<Read> {
  const draft = await load(() => api.POST('/v1/meals/parse', { body: { text } }));
  if (draft.state === 'consent') return { state: 'consent' };
  if (draft.state === 'subscription') return { state: 'subscription' };
  return draft.state === 'ready' ? { state: 'ready', draft: draft.value } : { state: 'failed' };
}


/**
 * Which coach this account has, in the server's words, not guessed (K6): `model` — the server has a provider (its AI offer; 404 while it
 * has none, ADR-064 #5) and the subscription is active (ADR-091 b); `free` — the server says there is no subscription: the rule-based
 * coach, never the model (ADR-279); `engine` — anything else (a subscription with no provider, or either one unread): the engine's
 * own questions, answered on the phone.
 */
export type CoachMode = 'model' | 'free' | 'engine';

export async function coachMode(api: ApiClient): Promise<CoachMode> {
  const [offer, subscription] = await Promise.all([load(() => api.GET('/v1/consents/ai-offer')), load(() => api.GET('/v1/subscription'))]);
  if (subscription.state !== 'ready') return 'engine';
  if (!subscription.value.active) return 'free';
  return offer.state === 'ready' ? 'model' : 'engine';
}

/** Whether the coach's model is on for this account (coachMode's `model`). */
export async function modelOn(api: ApiClient): Promise<boolean> {
  return (await coachMode(api)) === 'model';
}

/** One message of the conversation, as the phone shows it: the user's own words (which they may ask the coach to remember), or the coach's. */
export type Past =
  | { from: 'user'; text: string; id: string }
  | { from: 'coach'; said: Said; standard: boolean; id: string };

/**
 * The conversation so far, from the server (ADR-092 #3), oldest first; none when it cannot be read (no history is no reason to
 * stop the coach). The coach's engine sentences come back as their key, said from the copy and marked as the engine's.
 */
export async function loadHistory(api: ApiClient): Promise<Past[]> {
  const history = await load(() => api.GET('/v1/coach/history'));
  if (history.state !== 'ready') return [];
  return history.value.messages.flatMap((message): Past[] => {
    if (message.role === 'USER') return message.text === undefined ? [] : [{ from: 'user', text: message.text, id: message.id }];
    if (message.text !== undefined) return [{ from: 'coach', said: { lines: [], text: message.text }, standard: false, id: message.id }];
    if (message.copyKey === undefined || !has(message.copyKey)) return [];
    return [{ from: 'coach', said: { lines: [{ key: message.copyKey }] }, standard: message.copyKey.startsWith('coach.answer.'), id: message.id }];
  });
}

export type Remembered = 'saved' | 'full' | 'refused' | 'failed';

/** "Remember this" (ADR-092 #3): the user's own sentence, kept only because they asked. 409 is a full list, 400 words the coach could not say. */
export async function remember(api: ApiClient, text: string): Promise<Remembered> {
  try {
    const answer = await api.POST('/v1/coach/memory', { body: { text } });
    if (answer.data !== undefined) return 'saved';
    if (answer.response.status === 409) return 'full';
    return answer.response.status === 400 ? 'refused' : 'failed';
  } catch {
    return 'failed';
  }
}
