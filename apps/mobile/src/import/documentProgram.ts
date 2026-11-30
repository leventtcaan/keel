/**
 * The program read from a document, as the one screen holds and changes it (K-1283, ADR-099 Ek 2). Days as the document has
 * them; each row a whole move whose fields are `read` (a sure rule), `inferred` (a loose one: a fuzzy match, an own move made
 * from the name, a pyramid's range, a set range, a heading without a day word) or `missing` (a part the line did not have).
 * A line that is no move stays where it stood as an `unused` note, and can be made a move. A move is chosen per name (`key`),
 * so a change to a name is a change to every row that names it. What the user sets is read from then on. Saving waits only
 * on what is missing and on what the server would refuse (a day with no move, a weekday on two days). Pure: the screen and
 * the tests share it.
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { workoutParams as limits } from '@/train/params';
import { newClientId } from '@/sync/send';
import type { Move } from '@/train/trainData';

import rules from '../../../../data/import/document-rules.json';
import { documentNames } from './documentDraft';
import type { DocumentRead, Effort, ReadRow } from './documentText';
import { sameName } from './draft';
import { matchNames } from './match';
import type { MoveWith, Region } from '@/train/ownAnswers';

import { type Field, type OwnGuess, guessOwnMove, withAnswers } from './ownMoveGuess';
import { importParams } from './params';

type Schemas = components['schemas'];
type Weekday = Schemas['Weekday'];
type RepRange = Schemas['RepRange'];
type Own = Schemas['NewCustomExercise'];

export type MoveChoice = { kind: 'catalog'; exerciseId: string } | { kind: 'own'; clientId: string; own: OwnGuess };
export type MoveRow = {
  kind: 'move';
  id: string;
  /** The move this row names: `p.moves[key]`. One name is one key, however many rows. */
  key: string;
  /** The name as the document has it (empty when the line had none). */
  read: string;
  sets: Field<number>;
  reps: Field<RepRange>;
  effort?: Effort;
  effortInferred?: boolean;
  superset?: number;
  notes: string[];
};
export type UnusedRow = { kind: 'unused'; id: string; text: string };
export type ProgramRow = MoveRow | UnusedRow;
export type ProgramDay = { id: string; name: Field<string>; weekday?: Weekday; rows: ProgramRow[] };
export type DocumentProgram = { days: ProgramDay[]; unused: string[]; moves: Record<string, Field<MoveChoice>> };
/** The two plain questions an own move asks (ADR-180 #4); what else it has is worked out from them. */
export type OwnField = 'region' | 'moveWith';
/** A field of an own move the user can set: an answer, or a worked-out detail changed. */
export type OwnSettable = OwnField | 'kind' | 'load' | 'equipment' | 'unilateral';
export type Blocker =
  | { kind: 'missing'; rowId: string; field: 'move' | 'sets' | 'reps' }
  | { kind: 'ownMissing'; key: string; field: OwnField }
  | { kind: 'emptyDay'; dayId: string }
  | { kind: 'noName'; dayId: string }
  | { kind: 'dayFull'; dayId: string }
  | { kind: 'weekdayTwice'; weekday: Weekday }
  | { kind: 'noDay' };

function read<T>(value: T): Field<T> {
  return { value, state: 'read' };
}
function missing<T>(): Field<T> {
  return { value: undefined, state: 'missing' };
}
const ownKey = (id: string) => `row ${id}`;

/** The day a document gave, its rows and their moves: a name the catalog has exactly is read, a close one inferred, any other the user's own. */
/** `newId`: the screen's ids for days and rows; `clientId`: an own move's id for the server (a UUID, ADR-024). */
export function buildProgram(document: DocumentRead, catalog: Move[], newId: () => string, clientId: () => string = newClientId): DocumentProgram {
  // A broken line's name is matched as a whole line's is.
  const names = documentNames(document);
  for (const row of document.days.flatMap((day) => day.rows)) {
    if (row.kind === 'unread' && row.partial?.name !== undefined) names.set(row.partial.name, (names.get(row.partial.name) ?? 0) + 1);
  }
  const options = { spellings: rules.spellings, synonyms: rules.synonyms };
  const exact = new Map(matchNames(names, catalog, options).map((m) => [m.name, m.sure]));
  const close = new Map(matchNames(names, catalog, { ...options, sureMin: importParams.document.matchSureMin, sureMargin: importParams.document.matchSureMargin }).map((m) => [m.name, m.sure]));
  const moves: Record<string, Field<MoveChoice>> = {};
  const choose = (name: string): string => {
    const key = sameName(name);
    if (moves[key] !== undefined) return key;
    const sure = exact.get(name);
    const near = close.get(name);
    // A name joined from two lines that is a catalog name exactly is that move: the match is the proof the lines belong together.
    if (typeof sure === 'string') moves[key] = read({ kind: 'catalog', exerciseId: sure });
    else if (typeof near === 'string') moves[key] = { value: { kind: 'catalog', exerciseId: near }, state: 'inferred' };
    else moves[key] = { value: { kind: 'own', clientId: clientId(), own: guessOwnMove(name) }, state: 'inferred' };
    return key;
  };
  const rowOf = (row: ReadRow): ProgramRow => {
    const id = newId();
    if (row.kind === 'move') {
      const inferred = new Set(row.inferred ?? []);
      return {
        kind: 'move',
        id,
        key: choose(row.name),
        read: row.name,
        sets: { value: row.sets, state: inferred.has('sets') ? 'inferred' : 'read' },
        reps: { value: row.reps, state: inferred.has('reps') ? 'inferred' : 'read' },
        ...(row.effort && { effort: row.effort, ...(inferred.has('effort') && { effortInferred: true }) }),
        ...(row.superset !== undefined && { superset: row.superset }),
        notes: row.notes ?? [],
      };
    }
    const partial = row.partial;
    if (partial === undefined) return { kind: 'unused', id, text: row.text };
    const key = partial.name === undefined ? ownKey(id) : choose(partial.name);
    if (partial.name === undefined) moves[key] = missing();
    return {
      kind: 'move',
      id,
      key,
      read: partial.name ?? '',
      sets: partial.sets === undefined ? missing() : read(partial.sets),
      reps: partial.reps === undefined ? missing() : read(partial.reps),
      notes: [],
    };
  };
  const days = document.days.map((day, index) => ({
    id: newId(),
    name: day.heading === null ? { value: t('programEditor.defaultName', { number: index + 1 }), state: 'inferred' as const } : { value: day.heading, state: day.inferred ? ('inferred' as const) : ('read' as const) },
    ...(day.weekday !== undefined && { weekday: day.weekday }),
    rows: day.rows.map(rowOf),
  }));
  return { days, unused: document.unread, moves };
}

const moveRows = (p: DocumentProgram) => p.days.flatMap((day) => day.rows.filter((row): row is MoveRow => row.kind === 'move'));
const withRow = (p: DocumentProgram, rowId: string, change: (row: ProgramRow) => ProgramRow): DocumentProgram => ({
  ...p,
  days: p.days.map((day) => (day.rows.some((row) => row.id === rowId) ? { ...day, rows: day.rows.map((row) => (row.id === rowId ? change(row) : row)) } : day)),
});
const withDay = (p: DocumentProgram, dayId: string, change: (day: ProgramDay) => ProgramDay): DocumentProgram => ({ ...p, days: p.days.map((day) => (day.id === dayId ? change(day) : day)) });

/** The move a name is, for every row naming it; the user's choice is read. */
export function chooseMove(p: DocumentProgram, key: string, choice: MoveChoice): DocumentProgram {
  return { ...p, moves: { ...p.moves, [key]: read(choice) } };
}

/**
 * An own move's answer, set by the user: one of the two questions (the rest worked out again from both, K-1383), or a worked-out
 * detail changed.
 */
export function setOwnField<F extends OwnSettable>(p: DocumentProgram, key: string, field: F, value: NonNullable<OwnGuess[F]['value']>): DocumentProgram {
  const choice = p.moves[key]?.value;
  if (choice?.kind !== 'own') return p;
  const own: OwnGuess =
    field === 'region' || field === 'moveWith'
      ? withAnswers(choice.own.name, field === 'region' ? read(value as Region) : choice.own.region, field === 'moveWith' ? read(value as MoveWith) : choice.own.moveWith)
      : { ...choice.own, [field]: read(value) };
  return { ...p, moves: { ...p.moves, [key]: { ...p.moves[key], value: { ...choice, own } } } };
}

/** A row the document gave no name: named now, with the move the user chose for it. */
export function nameRow(p: DocumentProgram, rowId: string, name: string, choice: MoveChoice): DocumentProgram {
  const key = sameName(name);
  const named = withRow(p, rowId, (row) => (row.kind === 'move' ? { ...row, key, read: name.trim() } : row));
  return chooseMove(named, key, choice);
}

export function setSets(p: DocumentProgram, rowId: string, sets: number): DocumentProgram {
  if (!Number.isInteger(sets) || sets < 1 || sets > limits.programMoveSetsMax) return p;
  return withRow(p, rowId, (row) => (row.kind === 'move' ? { ...row, sets: read(sets) } : row));
}

export function setReps(p: DocumentProgram, rowId: string, reps: RepRange): DocumentProgram {
  if (reps.min < 1 || reps.min > reps.max || reps.max > limits.maxReps) return p;
  return withRow(p, rowId, (row) => (row.kind === 'move' ? { ...row, reps: read({ ...reps }) } : row));
}

/** A row taken to another place: in its own day or another, at `index` there (after it is taken out); none past a day's most. */
export function moveRow(p: DocumentProgram, rowId: string, dayId: string, index: number): DocumentProgram {
  const row = p.days.flatMap((day) => day.rows).find((r) => r.id === rowId);
  const target = p.days.find((day) => day.id === dayId);
  if (row === undefined || target === undefined) return p;
  const without = p.days.map((day) => ({ ...day, rows: day.rows.filter((r) => r.id !== rowId) }));
  const there = without.find((day) => day.id === dayId)!;
  if (there.rows.filter((r) => r.kind === 'move').length >= limits.programDayMovesMax && !target.rows.includes(row)) return p;
  const at = Math.max(0, Math.min(index, there.rows.length));
  return { ...p, days: without.map((day) => (day.id === dayId ? { ...day, rows: [...day.rows.slice(0, at), row, ...day.rows.slice(at)] } : day)) };
}

export function removeRow(p: DocumentProgram, rowId: string): DocumentProgram {
  return { ...p, days: p.days.map((day) => ({ ...day, rows: day.rows.filter((row) => row.id !== rowId) })) };
}

/** A note made a move: its text the name to choose, its sets and reps to fill. */
export function unusedToMove(p: DocumentProgram, rowId: string): DocumentProgram {
  const key = ownKey(rowId);
  const made = withRow(p, rowId, (row) => (row.kind === 'unused' ? { kind: 'move', id: row.id, key, read: row.text, sets: missing(), reps: missing(), notes: [] } : row));
  return { ...made, moves: { ...made.moves, [key]: missing() } };
}

/** A move the user adds at the end of a day, from the program's defaults for a new move. */
export function addMove(p: DocumentProgram, dayId: string, name: string, choice: MoveChoice, id = `added ${Date.now()}`): DocumentProgram {
  const key = sameName(name);
  const row: MoveRow = { kind: 'move', id, key, read: name, sets: read(limits.programNewMoveSets), reps: read({ ...limits.programNewMoveReps.COMPOUND }), notes: [] };
  return chooseMove(withDay(p, dayId, (day) => ({ ...day, rows: [...day.rows, row] })), key, choice);
}

export function setDayName(p: DocumentProgram, dayId: string, name: string): DocumentProgram {
  return withDay(p, dayId, (day) => ({ ...day, name: read(name) }));
}

/** A day on a weekday, or on none (undefined); two days on one weekday are said by `blockers`, never moved for the user. */
export function setWeekday(p: DocumentProgram, dayId: string, weekday: Weekday | undefined): DocumentProgram {
  return withDay(p, dayId, ({ weekday: _was, ...day }) => (weekday === undefined ? day : { ...day, weekday }));
}

/** A day after the last, by the name given, with no move yet (it waits on one, `blockers`); none past the most a program has. */
export function addDay(p: DocumentProgram, id: string, name: string): DocumentProgram {
  if (p.days.length >= limits.programDaysMax) return p;
  return { ...p, days: [...p.days, { id, name: read(name), rows: [] }] };
}

export function removeDay(p: DocumentProgram, dayId: string): DocumentProgram {
  return { ...p, days: p.days.filter((day) => day.id !== dayId) };
}

const OWN_FIELDS: OwnField[] = ['region', 'moveWith'];
const rowInferred = (p: DocumentProgram, row: MoveRow) => p.moves[row.key]?.state === 'inferred' || row.sets.state === 'inferred' || row.reps.state === 'inferred' || row.effortInferred === true;

/** What saving waits on, in the order the screen shows them: what the server would refuse (no move, too many, no name, a weekday twice) and what is missing. */
export function blockers(p: DocumentProgram): Blocker[] {
  if (p.days.length === 0) return [{ kind: 'noDay' }];
  const found: Blocker[] = [];
  for (const day of p.days) {
    const count = day.rows.filter((row) => row.kind === 'move').length;
    if (count === 0) found.push({ kind: 'emptyDay', dayId: day.id });
    if (count > limits.programDayMovesMax) found.push({ kind: 'dayFull', dayId: day.id });
    if ((day.name.value ?? '').trim() === '') found.push({ kind: 'noName', dayId: day.id });
    for (const row of day.rows) {
      if (row.kind !== 'move') continue;
      const field = p.moves[row.key]?.value === undefined ? 'move' : row.sets.value === undefined ? 'sets' : row.reps.value === undefined ? 'reps' : undefined;
      if (field) found.push({ kind: 'missing', rowId: row.id, field });
    }
  }
  const keys = [...new Set(moveRows(p).map((row) => row.key))];
  for (const key of keys) {
    const choice = p.moves[key]?.value;
    if (choice?.kind === 'own') for (const field of OWN_FIELDS) if (choice.own[field].value === undefined) found.push({ kind: 'ownMissing', key, field });
  }
  const weekdays = p.days.flatMap((day) => (day.weekday === undefined ? [] : [day.weekday]));
  for (const weekday of new Set(weekdays.filter((w, i) => weekdays.indexOf(w) !== i))) found.push({ kind: 'weekdayTwice', weekday });
  return found;
}

/** The strip at the top: how many moves, how many inferred to look at, how many rows (or own moves) with something to fill. */
export function summary(p: DocumentProgram): { moves: number; check: number; missing: number } {
  const rows = moveRows(p);
  const block = blockers(p);
  const missingRows = new Set(block.flatMap((b) => (b.kind === 'missing' ? [b.rowId] : [])));
  const missingOwn = new Set(block.flatMap((b) => (b.kind === 'ownMissing' ? [b.key] : [])));
  return {
    moves: rows.length,
    check: rows.filter((row) => !missingRows.has(row.id) && rowInferred(p, row)).length + p.days.filter((day) => day.name.state === 'inferred').length,
    missing: missingRows.size + missingOwn.size,
  };
}

/**
 * What "Use this program" sends: the own moves the program names, each once in the order first named (made first, ADR-073
 * Ek 2), and the program naming them by the ids the server gives (`build`, in that order). Null while anything blocks.
 */
export function toSave(p: DocumentProgram): { own: Own[]; build: (ids: string[]) => Schemas['OwnProgram'] } | null {
  if (blockers(p).length > 0) return null;
  const ownKeys = [...new Set(moveRows(p).map((row) => row.key))].filter((key) => p.moves[key].value?.kind === 'own');
  const own = ownKeys.map((key) => {
    const choice = p.moves[key].value as Extract<MoveChoice, { kind: 'own' }>;
    const { name, kind, load, equipment, unilateral, muscles } = choice.own;
    return { clientId: choice.clientId, name, kind: kind.value!, load: load.value!, equipment: equipment.value!, unilateral: unilateral.value!, muscles: [...muscles] };
  });
  const build = (ids: string[]): Schemas['OwnProgram'] => ({
    days: p.days.map((day) => {
      const exercises = day.rows.flatMap((row) => {
        if (row.kind !== 'move') return [];
        const choice = p.moves[row.key].value!;
        const exerciseId = choice.kind === 'catalog' ? choice.exerciseId : ids[ownKeys.indexOf(row.key)];
        return [{ exerciseId, sets: row.sets.value!, reps: { ...row.reps.value! } }];
      });
      const name = [...day.name.value!.trim()].slice(0, limits.programDayNameMaxChars).join('');
      return day.weekday === undefined ? { name, exercises } : { name, weekday: day.weekday, exercises };
    }),
  });
  return { own, build };
}
