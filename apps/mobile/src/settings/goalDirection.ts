/**
 * The goal changed after onboarding turns the plan (K-1340, ADR-140): the server says what would change
 * (`POST /v1/plan/direction/preview`), the page shows it old to new, and only a confirmed change is written
 * (`PUT /v1/plan/direction`: the goal and the plan in one go). The numbers are the server's; the phone works none out (U1).
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import type { ChangeRow } from '@/today/callChanges';

type Schemas = components['schemas'];
export type Goal = Schemas['Goal'];
export type DirectionPreview = Schemas['DirectionPreview'];

/** By name, so the page's action can word it (V3: never the body). */
function failure(name: 'NoConnection' | 'DirectionFailed', message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

async function answer(call: () => Promise<{ data?: DirectionPreview; response: Response }>, what: string): Promise<DirectionPreview> {
  let result;
  try {
    result = await call();
  } catch {
    throw failure('NoConnection', `${what}: no answer`);
  }
  if (result.data === undefined) throw failure('DirectionFailed', `${what} failed with HTTP ${result.response.status}`);
  return result.data;
}

/** What changing the goal would do now; nothing is written. */
export const previewDirection = (api: Pick<ApiClient, 'POST'>, goal: Goal) =>
  answer(() => api.POST('/v1/plan/direction/preview', { body: { goal } }), 'direction preview');

/** The goal, and the plan with it, changed. */
export const changeDirection = (api: Pick<ApiClient, 'PUT'>, goal: Goal) =>
  answer(() => api.PUT('/v1/plan/direction', { body: { goal } }), 'direction change');

/** Whether the plan turns: only then is there something to confirm. */
export const turns = (preview: DirectionPreview): boolean => preview.phase !== undefined;

type Whole = Schemas['WholeChange'] | undefined;

function row(id: string, label: string, from: string | null, to: string): ChangeRow {
  if (from === null) {
    const named = t('callScreen.changes.new', { what: label });
    return { id, kind: 'new', label: named, from: null, to, spoken: t('callScreen.changes.spokenValue', { what: named, to }) };
  }
  return { id, kind: 'change', label, from, to, spoken: t('callScreen.changes.spoken', { what: label, from, to }) };
}

/** A whole-number target old to new, the unit on the new value only; one the server sent no side of has no row. */
function wholeRow(id: string, change: Whole, unit: (n: string) => string): ChangeRow | null {
  if (change === undefined || change.after === undefined) return null;
  const from = change.before === undefined ? null : formatNumber(change.before);
  return row(id, t(`settings.goalChange.label.${id}`), from, unit(formatNumber(change.after)));
}

const cardioText = (week: Schemas['CardioWeekSize'] | undefined) =>
  week === undefined ? null : t('settings.goalChange.cardio', { sessions: week.sessionsPerWeek, minutes: week.minutes });

/** The rows the page shows, in the order the plan reads: the phase, the calories, the macros, the week's cardio. */
export function directionRows(preview: DirectionPreview): ChangeRow[] {
  const rows: (ChangeRow | null)[] = [];
  if (preview.phase !== undefined) {
    rows.push(row('PHASE', t('callScreen.changes.label.PHASE'), t(`callScreen.changes.phase.${preview.phase.before}`), t(`callScreen.changes.phase.${preview.phase.after}`)));
  }
  rows.push(wholeRow('CALORIES', preview.targetKcal, (kcal) => t('callScreen.changes.kcal', { kcal })));
  rows.push(wholeRow('PROTEIN', preview.proteinG, (g) => t('settings.goalChange.grams', { g })));
  rows.push(wholeRow('CARBS', preview.carbsG, (g) => t('settings.goalChange.grams', { g })));
  rows.push(wholeRow('FAT', preview.fatG, (g) => t('settings.goalChange.grams', { g })));
  if (preview.cardio !== undefined) {
    const before = cardioText(preview.cardio.before);
    const after = cardioText(preview.cardio.after) ?? t('settings.goalChange.cardioNone');
    rows.push(row('CARDIO', t('settings.goalChange.label.CARDIO'), before, after));
  }
  return rows.filter((r): r is ChangeRow => r !== null);
}

/** The sentences under the rows: when the calories move, a call that is past, and the engine turning it back on today's data. */
export function directionNotes(preview: DirectionPreview): string[] {
  const notes: string[] = [];
  if (preview.watchDays !== undefined) notes.push(t('settings.goalChange.watch', { days: preview.watchDays }));
  if (preview.callPassed) notes.push(t('settings.goalChange.callPassed'));
  if (preview.turnsBack !== undefined) notes.push(t(`settings.goalChange.turnsBack.${preview.turnsBack.to}`));
  return notes;
}
