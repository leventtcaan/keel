/**
 * The recap after unlogged days on the phone (K-1502, ADR-278): what the server offers for the gap (GET /v1/return/recap) and the
 * answer it keeps (POST). The server cuts the gap into blocks, picks the food anchor and says which questions to ask; the phone
 * shows them, keeps what the person tapped, and works out no day and no number. Nothing is chosen before the person chooses
 * (U9), every question can be left, and "Start from today" sends nothing (U7).
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { track } from '@/telemetry/track';
import { type Loaded, load, weekdayDate } from '@/today/today';
import type { KeyValue } from '@/units/preference';

type Schemas = components['schemas'];
export type RecapPlan = Schemas['RecapPlan'];
export type RecapBlock = Schemas['RecapBlock'];
export type RecapFood = Schemas['RecapFood'];
export type RecapSteps = Schemas['RecapSteps'];
export type RecapUsualPlan = Schemas['RecapUsualPlan'];

/** The pages, in order: each only when the server asks it. */
export type RecapPage = 'food' | 'steps' | 'training' | 'usual' | 'weighIn';

/** What was tapped for one block; a key absent is a question left. `sessions` "NOT_SURE" is said, and sent as nothing. */
export type BlockPicks = { food?: RecapFood; steps?: RecapSteps; sessions?: number | 'NOT_SURE'; usualPlan?: RecapUsualPlan };
export type Picks = Record<string, BlockPicks>;

export const FOOD_CHOICES: RecapFood[] = ['SAME', 'LESS', 'MORE', 'VARIED', 'NOT_SURE'];
export const STEP_CHOICES: RecapSteps[] = ['USUAL', 'LESS', 'MORE', 'NOT_SURE'];
export const USUAL_CHOICES: RecapUsualPlan[] = ['YES', 'PARTLY', 'NO'];

/** A block by its kind and first day, as an answer names it. */
export const blockKey = (block: Pick<RecapBlock, 'kind' | 'from'>): string => `${block.kind}:${block.from}`;

/** The pages the plan asks for: food and the usual plan always; steps where a block asks them; training with a plan; the weigh-in when none today. */
export function pagesOf(plan: RecapPlan): RecapPage[] {
  const pages: RecapPage[] = ['food'];
  if (plan.blocks.some((block) => block.asksSteps)) pages.push('steps');
  if (plan.sessionsPerWeek !== undefined) pages.push('training');
  pages.push('usual');
  if (plan.weighInToday) pages.push('weighIn');
  return pages;
}

/** A block's name: its date for a single day, else the kind ("Weekdays", "The last week"). */
export function blockLabel(block: RecapBlock): string {
  return block.kind === 'DAY' ? weekdayDate(block.from) : t(`return.recap.block.${block.kind}`);
}

/** The counts a block can be given: none up to one a day. */
export function sessionCounts(block: RecapBlock): number[] {
  return Array.from({ length: block.days + 1 }, (_, count) => count);
}

/** Tapped again, a choice is taken back: leaving a question is always possible. */
export function toggled<K extends keyof BlockPicks>(picks: Picks, block: RecapBlock, key: K, value: BlockPicks[K]): Picks {
  const id = blockKey(block);
  const now = { ...(picks[id] ?? {}) };
  if (now[key] === value) delete now[key];
  else now[key] = value;
  return { ...picks, [id]: now };
}

/** The answer to send, a block only with something said of it; null when nothing was said at all (then nothing is sent). */
export function answerOf(plan: RecapPlan, picks: Picks): Schemas['RecapAnswer'] | null {
  const blocks = plan.blocks.flatMap((block) => {
    const said = picks[blockKey(block)] ?? {};
    const answer: Schemas['RecapBlockAnswer'] = { kind: block.kind, from: block.from };
    if (said.food !== undefined) answer.food = said.food;
    if (said.steps !== undefined && block.asksSteps) answer.steps = said.steps;
    if (typeof said.sessions === 'number') answer.sessions = said.sessions;
    if (said.usualPlan !== undefined) answer.usualPlan = said.usualPlan;
    return Object.keys(answer).length > 2 ? [answer] : [];
  });
  return blocks.length === 0 ? null : { blocks };
}

/** The plan, in the states every read has (V3: failed by name only). */
export function readRecap(api: ApiClient): Promise<Loaded<RecapPlan>> {
  return load(() => api.GET('/v1/return/recap'));
}

/** Kept for this gap; throws by name when it was not: `NoConnection`, or `RecapRefused` (the server said no). */
export async function answerRecap(api: ApiClient, body: Schemas['RecapAnswer']): Promise<RecapPlan> {
  let answer;
  try {
    answer = await api.POST('/v1/return/recap', { body });
  } catch {
    throw Object.assign(new Error('recap: no answer'), { name: 'NoConnection' });
  }
  if (answer.data === undefined) throw Object.assign(new Error(`recap not kept: HTTP ${answer.response.status}`), { name: 'RecapRefused' });
  // Counted that it was sent, never what it said (ADR-280 #2, V3: the answers are health data).
  track('RECAP_ANSWERED');
  return answer.data;
}

/** The card set aside for a gap stays aside for it, on this phone only: dismissing is not an answer, nothing is sent (ADR-278 #1). */
const DISMISSED = 'return.recap.dismissed';

export type RecapCards = ReturnType<typeof createRecapCards>;

/** Which gap's card was set aside, by the gap's last log day: only the latest matters, a new gap has another day. */
export function createRecapCards(kv: KeyValue) {
  return {
    dismissed: async (plan: Pick<RecapPlan, 'lastLogOn'>): Promise<boolean> => (await kv.getItemAsync(DISMISSED)) === plan.lastLogOn,
    dismiss: (plan: Pick<RecapPlan, 'lastLogOn'>): Promise<void> => kv.setItemAsync(DISMISSED, plan.lastLogOn),
    /** Signing out: the next person's gaps are their own. */
    forget: (): Promise<unknown> => kv.removeItemAsync(DISMISSED),
  };
}
