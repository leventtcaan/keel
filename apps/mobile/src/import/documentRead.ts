/**
 * A program read from a document's words and their boxes, on the phone (K-1283, ADR-099 #2, Ek 1). A word drawn twice (a
 * shadow) is one; words make pieces, split where a column's gap is; day headings (a weekday, "Day 1", "Gün A") each own the
 * pieces below them and to their right, until a wide gap ends the card; a piece with sets and reps is a row, the name lines
 * to its left and the effort under it its own (a superset row's name lines each a move). A PDF and a photo are read by the
 * same rules (data/import/document-rules.json, data/parameters/import.json). What is not surely a move is kept as written for
 * the preview: never guessed at (U3), never dropped. The formats people bring beyond day cards (ADR-099 Ek 2): what a line
 * adds (a load, a rest, a tempo, a side, a pyramid) is cut out of the name into `notes`; what the app cannot hold (5/3/1,
 * AMRAP alone, EMOM, cardio, drop-set chains) is refused whole; a document's chrome (status bar, dates, handles, page
 * numbers) is dropped; a table's header line fixes its columns by x, and an app's set table is one move.
 */
import { workoutParams as limits } from '@/train/params';

import rules from '../../../../data/import/document-rules.json';
import type { DocumentRead, DocumentText, Effort, InferredField, ReadDay, ReadMove, ReadRow, UnreadLine } from './documentText';
import { foldText } from './match';
import { importParams } from './params';

/** What one line (or one table row) says: `read` on a piece is a row already read cell by cell. */
type LineRead = { name: string; hasSets: boolean; target?: SetTarget; effort?: Effort; marker: boolean; notes: string[]; key?: string; refuse: boolean; inferred: InferredField[] };
type Piece = { text: string; x: number; y: number; right: number; bottom: number; height: number; read?: LineRead };
type Weekday = NonNullable<ReadDay['weekday']>;
type Heading = Pick<ReadDay, 'heading' | 'weekday' | 'inferred'> & { rest?: boolean };
type SetTarget = Pick<ReadMove, 'sets' | 'reps'>;
type Card = Piece & Heading & { pieces: Piece[] };
type Hit = { index: number; length: number; note?: string; effort?: Effort; marker?: boolean; sets?: boolean; target?: SetTarget; key?: string; timed?: boolean; refuse?: boolean; filler?: boolean; inferred?: InferredField };
type Band = { kind: string; piece: Piece };

const p = importParams.document;
const g = (pattern: string) => new RegExp(pattern, 'giu');
const tokens = rules.tokens;
const setsPattern = new RegExp(rules.sets, 'gu');
const setsWordsPattern = g(tokens.setsWords);
const separators = new RegExp(rules.pieceSeparators, 'u');
const nameStrip = new RegExp(rules.nameStrip, 'gu');
const emptyGroup = new RegExp(rules.emptyGroup, 'gu');
const dayWords = rules.dayWords.join('|');
const dayLabels = [rules.dayLabel, ...rules.dayLabelMore].map((pattern) => new RegExp(pattern.replace('{dayWord}', dayWords), 'u'));
const weekdays = new Map(Object.entries(rules.weekdays).flatMap(([day, words]) => words.map((word) => [word, day as Weekday] as const)));
const weekdayWord = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...weekdays.keys()].join('|')})(?![\\p{L}\\p{N}_])`, 'u');
const splitLabel = `(?:${[...rules.splitLabels.en, ...rules.splitLabels.tr].sort((a, b) => b.length - a.length).join('|')})${rules.splitSuffix}`;
const splitHeading = new RegExp(`^${splitLabel}(?:${rules.splitSeparator}${splitLabel})*$`, 'u');
const restHeading = new RegExp(`^(?:${rules.restDays.join('|')})$`, 'u');
// The words that say a heading is Turkish: its weekdays (the English aliases are prefixes of their weekday keys), "gün", its labels.
const turkishWords = new Set([
  ...rules.turkishWords,
  ...rules.splitLabels.tr.flatMap((label) => label.split(' ')),
  ...[...weekdays].filter(([word, day]) => !day.toLowerCase().startsWith(word)).map(([word]) => word),
]);
const chrome = rules.chrome.map(g);
const refusals = rules.refuse.map((pattern) => new RegExp(pattern, 'iu'));
const refusalsWithoutSets = rules.refuseWithoutSets.map((pattern) => new RegExp(pattern, 'iu'));
const headerKinds = new Map(Object.entries(rules.tableHeaders).flatMap(([kind, words]) => words.map((word) => [word, kind] as const)));
const weekHeader = new RegExp(rules.weekHeader, 'u');
const cellRules = {
  sets: new RegExp(rules.cells.sets, 'u'),
  reps: new RegExp(rules.cells.reps, 'u'),
  effort: new RegExp(rules.cells.effort, 'u'),
  order: new RegExp(rules.cells.order, 'u'),
  appSet: new RegExp(rules.cells.appSet, 'u'),
};
const byPosition = (a: Piece, b: Piece) => a.y - b.y || a.x - b.x;
const centre = (piece: Piece) => piece.y + piece.height / 2;
const ocrFixes = rules.ocrFixes.map(({ pattern, replace }) => [new RegExp(pattern, 'gu'), replace] as const);
/** Folded for the rules, with text recognition's known misreadings put right; each fix keeps the length, so offsets still map. */
const fold = (text: string) => ocrFixes.reduce((folded, [pattern, replace]) => folded.replace(pattern, replace), foldText(text));
const setTokens = (folded: string) => [...folded.matchAll(setsPattern), ...folded.matchAll(setsWordsPattern)];

function lines<T extends Piece>(pieces: T[], headingRows = false): T[][] {
  const level = headingRows ? (piece: Piece) => piece.y : centre;
  const groups: T[][] = [];
  for (const piece of [...pieces].sort((a, b) => level(a) - level(b))) {
    const last = groups[groups.length - 1];
    if (last && level(piece) - level(last[0]) <= Math.min(piece.height, last[0].height) / (headingRows ? 1 : 2)) last.push(piece);
    else groups.push([piece]);
  }
  return groups.map((group) => group.sort((a, b) => a.x - b.x));
}

function piecesOf({ pages }: DocumentText): Piece[] {
  const words: Piece[] = [];
  const seen = new Map<string, Piece[]>();
  let offset = 0;
  for (const page of pages) {
    for (const { text, x, y, width, height } of page.words) {
      const near = p.sameWordRatio * height;
      const earlier = seen.get(text) ?? [];
      const top = y + offset;
      if (earlier.some((word) => Math.abs(word.x - x) <= near && Math.abs(word.y - top) <= near)) continue;
      const word = { text, x, y: top, height, right: x + width, bottom: top + height };
      earlier.push(word);
      seen.set(text, earlier);
      words.push(word);
    }
    offset += page.height;
  }
  return lines(words).flatMap((line) => {
    const pieces: Piece[] = [];
    let piece: Piece | undefined;
    let previous: Piece | undefined;
    for (const word of line) {
      if (!piece || !previous || word.x - previous.right > p.wordGapRatio * Math.min(word.height, previous.height)) {
        piece = { ...word };
        pieces.push(piece);
      } else {
        piece.text += ` ${word.text}`;
        piece.y = Math.min(piece.y, word.y);
        piece.right = Math.max(piece.right, word.right);
        piece.bottom = Math.max(piece.bottom, word.bottom);
        piece.height = piece.bottom - piece.y;
      }
      previous = word;
    }
    return pieces;
  });
}

/** A document's chrome (status bar, links, handles, phone numbers, dates, page numbers) is no line of the program. */
function withoutChrome(piece: Piece): Piece[] {
  const text = chrome.reduce((rest, pattern) => rest.replace(pattern, ' '), piece.text).replace(/\s+/g, ' ').trim();
  if (text === piece.text) return [piece];
  return /[\p{L}\p{N}]/u.test(text) ? [{ ...piece, text }] : [];
}

function headingOf(piece: Piece): Heading | null {
  const folded = fold(piece.text).trim();
  const bare = folded.replace(/[:.]+$/, '');
  const match = weekdayWord.exec(folded);
  const rest = restHeading.test(bare);
  if (!rest && match?.index !== 0 && !dayLabels.some((label) => label.test(folded)) && !splitHeading.test(bare)) return null;
  if (setTokens(folded).length > 0 || folded.split(/\s+/).length > rules.headingMaxWords) return null;
  const weekday = match ? weekdays.get(match[0]) : undefined;
  const locale = /[çğıöşü]/iu.test(piece.text) || folded.split(/[^a-z0-9]+/).some((word) => turkishWords.has(word)) ? 'tr' : 'en';
  // A weekday alone is shown as the weekday is written (a photo reads PAZARTESİ as PAZARTESI).
  const display: Record<string, string> = rules.weekdayDisplay;
  let label = Object.hasOwn(display, folded) ? display[folded] : piece.text.trim();
  // A heading in capitals is tidied word by word ("1. GÜN: GÖĞÜS & ARKA KOL" → "1. Gün: Göğüs & Arka Kol").
  if (/\p{Lu}/u.test(label) && !/\p{Ll}/u.test(label)) {
    label = label.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => word.charAt(0).toLocaleUpperCase(locale) + word.slice(1).toLocaleLowerCase(locale));
  }
  let heading = '';
  for (const character of label) {
    if (heading.length + character.length > limits.programDayNameMaxChars) break;
    heading += character;
  }
  // A split label without a weekday or a day word ("Push A") is a heading the reader inferred (ADR-099 Ek 2 #2).
  const inferred = !rest && match?.index !== 0 && !dayLabels.some((label) => label.test(folded));
  return { heading: heading.trim(), weekday, rest, ...(inferred && { inferred: true as const }) };
}

type Source = (from: number, to: number) => string;

/** The original text between two offsets of the folded text (folding can change a character's length). */
function sourceOf(text: string, folded: string): Source {
  const offsets = [0];
  if (text.length !== folded.length) {
    let end = 0;
    for (const character of text) {
      end += character.length;
      for (let units = foldText(character).length; units > 0; units--) offsets.push(end);
      offsets[offsets.length - 1] = end;
    }
  }
  const at = (offset: number) => offsets[offset] ?? offset;
  return (from, to) => text.slice(at(from), at(to));
}

/** The text left when the tokens a line carries are cut out. */
function nameOf(source: Source, length: number, hits: Hit[]): string {
  let start = 0;
  const parts = [...hits].sort((a, b) => a.index - b.index).map(({ index, length: size }) => {
    const part = index >= start ? source(start, index) : '';
    start = Math.max(start, index + size);
    return part;
  });
  return [...parts, source(start, length)].join(' ').replace(emptyGroup, ' ').replace(nameStrip, '').replace(/\s+/g, ' ').trim();
}

function target(sets: number, min: number, max: number): SetTarget | undefined {
  if (sets >= 1 && sets <= limits.programMoveSetsMax && min >= 1 && min <= max && max <= limits.maxReps) return { sets, reps: { min, max } };
}
const setTarget = (match: RegExpMatchArray) => target(Number(match[1]), Number(match[2]), Number(match[3] ?? match[2]));
const effortOf = (min: number, max = min): Effort | undefined => (min >= 0 && min <= max && max <= 9 ? { rirMin: min, rirMax: max } : undefined);
/** RPE is RIR from the top of the scale: RPE 8-9 is RIR 1-2; a half point is not turned into one. */
function rpeEffort(low: number, high: number): Effort | undefined {
  return Number.isInteger(low) && Number.isInteger(high) ? effortOf(rules.rpeScaleTop - high, rules.rpeScaleTop - low) : undefined;
}

type Reading = Omit<Hit, 'index' | 'length'>;
const asWritten = (match: RegExpMatchArray, source: Source) => source(match.index!, match.index! + match[0].length).trim();
const noted = (match: RegExpMatchArray, source: Source): Reading => ({ note: asWritten(match, source) });
const reserve = (match: RegExpMatchArray): Reading => ({ effort: effortOf(Number(match[1]), Number(match[2] ?? match[1])) });

/** What a line can carry, in the order they claim their words: a claimed word is not read again by a later rule. */
const tokenRules: [RegExp, (match: RegExpMatchArray, source: Source) => Reading][] = [
  [g(tokens.listPrefix), () => ({})],
  [g(tokens.groupPrefix), (match) => ({ key: match[1] ?? match[3] })],
  [g(tokens.restLabelled), noted],
  [g(tokens.restBare), (match, source) => ({ ...noted(match, source), timed: true })],
  [g(tokens.tempo), noted],
  [g(rules.rir), (match) => ({ effort: { rirMin: match[3] ? 0 : Number(match[1]), rirMax: Number(match[2] ?? match[1]) } })],
  [g(tokens.effortAfter), reserve],
  [g(tokens.repsLeft), reserve],
  [g(tokens.failureLeft), reserve],
  [g(tokens.rpe), (match, source) => ({ ...noted(match, source), inferred: 'effort', effort: rpeEffort(...([match[1], match[2] ?? match[1]].map((n) => Number(n.replace(',', '.'))) as [number, number])) })],
  [g(tokens.qualifiedEffort), noted],
  [g(rules.failure), () => ({ effort: { rirMin: 0, rirMax: 0 } })],
  [g(tokens.load), noted],
  [g(tokens.sides), noted],
  [g(tokens.plus), noted],
  // 3x10/8/6: a pyramid when the reps listed are as many as the sets; any other count is not guessed at.
  [g(tokens.pyramid), (match, source) => {
    const reps = match[2].split('/').map(Number);
    const found = reps.length === Number(match[1]) ? target(reps.length, Math.min(...reps), Math.max(...reps)) : undefined;
    const end = match.index! + match[0].length;
    return found ? { sets: true, target: found, inferred: 'reps', note: source(end - match[2].length, end).trim() } : { sets: true, refuse: true };
  }],
  [g(tokens.setRange), (match, source) => {
    const found = Number(match[1]) < Number(match[2]) ? target(Number(match[1]), Number(match[3]), Number(match[4] ?? match[3])) : undefined;
    return { sets: true, target: found, ...(found && { note: asWritten(match, source), inferred: 'sets' as const }) };
  }],
  [g(tokens.warmup), (match, source) => ({ sets: true, inferred: 'sets', target: target(Number(match[2]), Number(match[3]), Number(match[4] ?? match[3])), note: source(match.index!, match.index! + match[1].length).trim() })],
  [setsPattern, (match) => ({ sets: true, target: setTarget(match) })],
  [setsWordsPattern, (match) => ({ sets: true, target: setTarget(match) })],
  [g(tokens.filler), () => ({ filler: true })],
  [g(rules.superset), () => ({ marker: true })],
];

const unreadLine: LineRead = { name: '', hasSets: false, marker: false, notes: [], refuse: true, inferred: [] };

/** One line read: its name with what it carries cut out, sets and reps, effort, notes; or refused whole. */
function readLine(text: string): LineRead {
  const folded = fold(text);
  if (refusals.some((pattern) => pattern.test(folded))) return unreadLine;
  const source = sourceOf(text, folded);
  const hits: Hit[] = [];
  let mask = folded;
  for (const [pattern, read] of tokenRules) {
    for (const match of mask.matchAll(pattern)) {
      const size = match[0].length;
      if (size === 0) continue;
      hits.push({ index: match.index!, length: size, ...read(match, source) });
      mask = mask.slice(0, match.index!) + ' '.repeat(size) + mask.slice(match.index! + size);
    }
  }
  const sets = hits.filter((hit) => hit.sets);
  const timed = hits.some((hit) => hit.timed) || refusalsWithoutSets.some((pattern) => pattern.test(folded));
  if (hits.some((hit) => hit.refuse) || (sets.length === 0 && timed)) return unreadLine;
  const used = hits.filter((hit) => !hit.filler || sets.length > 0);
  const name = nameOf(source, folded.length, used);
  return {
    name: /\p{L}/u.test(name) ? name : '',
    hasSets: sets.length > 0,
    target: sets.length === 1 ? sets[0].target : undefined,
    effort: hits.find((hit) => hit.effort)?.effort,
    marker: hits.some((hit) => hit.marker),
    notes: used.sort((a, b) => a.index - b.index).flatMap(({ note }) => (note === undefined ? [] : [note])),
    key: hits.find((hit) => hit.key)?.key,
    refuse: false,
    inferred: [...new Set(hits.flatMap((hit) => (hit.inferred === undefined || (hit.inferred === 'effort' && !hit.effort) ? [] : [hit.inferred])))],
  };
}

const classify = (piece: Piece) => ({ ...piece, ...readLine(piece.text) });

const lineText = (line: Piece[]) => line.map(({ text }) => text).join(' ');
const topOf = (line: Piece[]) => line.reduce((first, piece) => (byPosition(piece, first) < 0 ? piece : first));
const unreadText = (pieces: Piece[]) => lines(pieces).sort((a, b) => byPosition(topOf(a), topOf(b))).map(lineText);

const bottomOf = (line: Piece[]) => Math.max(...line.map(({ bottom }) => bottom));
function merged(line: Piece[]): Piece {
  const y = Math.min(...line.map((piece) => piece.y));
  const bottom = bottomOf(line);
  return { text: lineText(line), x: Math.min(...line.map((piece) => piece.x)), y, right: Math.max(...line.map((piece) => piece.right)), bottom, height: bottom - y };
}

/** A table's header line: two or more cells, every one from the header vocabulary (or a "Week n"); its cells fix the columns. */
function bandsOf(line: Piece[]): Band[] | undefined {
  const kinds = line.map((piece) => {
    const folded = fold(piece.text).trim();
    return headerKinds.get(folded) ?? (weekHeader.test(folded) ? 'week' : undefined);
  });
  return line.length >= 2 && kinds.every((kind): kind is string => kind !== undefined) ? line.map((piece, i) => ({ kind: kinds[i], piece })) : undefined;
}

/** The column a cell is in: the header it overlaps most by x, else the nearest one. */
function bandOf(piece: Piece, bands: Band[]): number {
  const overlap = ({ piece: head }: Band) => Math.min(piece.right, head.right) - Math.max(piece.x, head.x);
  const best = bands.reduce((best, band, i) => (overlap(band) > overlap(bands[best]) ? i : best), 0);
  if (overlap(bands[best]) > 0) return best;
  return bands.reduce((near, band, i) => (Math.abs(band.piece.x - piece.x) < Math.abs(bands[near].piece.x - piece.x) ? i : near), 0);
}

function cellsOf(line: Piece[], bands: Band[]): string[] {
  const cells = bands.map(() => '');
  for (const piece of line) {
    const i = bandOf(piece, bands);
    cells[i] = `${cells[i]} ${piece.text}`.trim();
  }
  return cells;
}

/** A table row read cell by cell: Sets, Reps, RIR and RPE by their column, rest, tempo, load and notes kept whole as notes, any other column read like a line. */
function readCells(bands: Band[], cells: string[]): LineRead {
  const read: LineRead = { name: '', hasSets: false, marker: false, notes: [], refuse: false, inferred: [] };
  const firstWeek = bands.findIndex(({ kind }) => kind === 'week');
  let sets: number | undefined;
  let reps: SetTarget['reps'] | undefined;
  let found: SetTarget | undefined;
  bands.forEach(({ kind, piece }, i) => {
    const cell = cells[i].trim();
    if (!cell || kind === 'previous' || (kind === 'week' && i !== firstWeek)) return;
    const folded = fold(cell).trim();
    const whole = cell.replace(/^\((.*)\)$/, '$1').trim();
    if (kind === 'order') {
      const order = cellRules.order.exec(folded);
      if (order) read.key = order[1] ?? order[3];
    } else if (kind === 'sets') {
      if (cellRules.sets.test(folded)) sets = Number(folded);
      else read.refuse = true;
    } else if (kind === 'reps') {
      const count = cellRules.reps.exec(folded);
      if (count) reps = { min: Number(count[1]), max: Number(count[2] ?? count[1]) };
      else read.refuse = true;
      if (count && /\/\s*\p{L}/u.test(folded)) read.notes.push(whole);
    } else if (kind === 'rir' || kind === 'rpe') {
      const range = cellRules.effort.exec(folded);
      const [low, high] = [Number(range?.[1]), Number(range?.[2] ?? range?.[1])];
      const effort = kind === 'rir' ? effortOf(low, high) : rpeEffort(low, high);
      if (kind === 'rpe') read.notes.push(`${piece.text} ${whole}`);
      if (effort && kind === 'rpe') read.inferred.push('effort');
      if (effort) read.effort ??= effort;
      else if (kind === 'rir' && /^(?:failure|fail|tukenis)$/.test(folded)) read.effort ??= { rirMin: 0, rirMax: 0 };
      else if (kind === 'rir') read.notes.push(whole);
    } else if (kind === 'rest' || kind === 'tempo' || kind === 'notes' || kind === 'load') {
      read.notes.push(whole);
    } else {
      const line = readLine(cell);
      read.refuse = read.refuse || line.refuse;
      if (kind === 'name') read.name = line.name;
      else if (line.name) read.notes.push(line.name);
      read.notes.push(...line.notes);
      read.effort ??= line.effort;
      read.marker = read.marker || line.marker;
      read.key ??= line.key;
      found ??= line.target;
      read.inferred.push(...line.inferred);
    }
  });
  read.target = sets !== undefined && reps ? target(sets, reps.min, reps.max) : found;
  read.hasSets = read.target !== undefined;
  return read;
}

/**
 * Tables in a day: the rows under a header line are read cell by cell (one move a row); only the first "Week n" column is the
 * program, the later weeks' headers are said as not read. An app's set table (SET PREVIOUS KG REPS) under a move's name line
 * is that move: its numbered rows are the sets, its reps their range, a W row a warm-up.
 */
function readTables(pieces: Piece[], notRead: string[]): Piece[] {
  const rows = lines(pieces);
  const kept: Piece[][] = [];
  for (let at = 0; at < rows.length; at++) {
    const header = rows[at];
    const bands = bandsOf(header);
    if (!bands) {
      kept.push(header);
      continue;
    }
    const app = bands.some(({ kind }) => kind === 'previous');
    const setColumn = bands.findIndex(({ kind }) => kind === 'sets');
    const body: Piece[][] = [];
    for (let next = at + 1; next < rows.length && !bandsOf(rows[next]); next++) {
      const row = rows[next];
      const inTable = app
        ? row.some((piece) => bandOf(piece, bands) === setColumn && cellRules.appSet.test(fold(piece.text).trim()))
        : row[0].y - bottomOf(rows[next - 1]) <= p.cardGapRatio * row[0].height;
      if (!inTable) break;
      body.push(row);
    }
    at += body.length;
    const firstWeek = bands.findIndex(({ kind }) => kind === 'week');
    bands.forEach(({ kind, piece }, i) => kind === 'week' && i !== firstWeek && notRead.push(piece.text));
    if (!app) {
      for (const row of body) kept.push([{ ...merged(row), read: readCells(bands, cellsOf(row, bands)) }]);
      continue;
    }
    const name = kept[kept.length - 1];
    const cells = body.map((row) => cellsOf(row, bands)).filter((row) => /^\d/.test(fold(row[setColumn]).trim()));
    const reps = cells.map((row) => Number(row[bands.findIndex(({ kind }) => kind === 'reps')]));
    if (!name || name.some((piece) => piece.read) || cells.length === 0 || reps.some((count) => !(count >= 1))) {
      kept.push(header, ...body);
      continue;
    }
    kept.pop();
    const found = target(cells.length, Math.min(...reps), Math.max(...reps));
    kept.push([{ ...merged(name), bottom: bottomOf(body[body.length - 1]), read: { ...readLine(lineText(name)), target: found, hasSets: found !== undefined } }]);
  }
  return kept.flat();
}

function readRows(pieces: Piece[], newGroup: () => number): ReadRow[] {
  const parts = pieces.flatMap((piece) => {
    if (piece.read) return [{ ...piece, ...piece.read }];
    const split = setTokens(fold(piece.text)).length > 1 ? piece.text.split(separators) : [piece.text];
    return split.filter(Boolean).map((text) => classify({ ...piece, text }));
  });
  // What the app cannot hold is shown as written, whole (U3).
  const unread: Piece[] = parts.filter((piece) => piece.refuse);
  // What a line that tried to be a move has, kept beside its text: the screen puts it in the program with the rest to fill.
  const partials = new Map<Piece, NonNullable<UnreadLine['partial']>>();
  const live = parts.filter((piece) => !piece.refuse);
  // A malformed set token can keep its line's name with it in the unread text.
  const anchors = live.filter((piece) => piece.hasSets).map((piece) => ({ piece, attached: [] as typeof parts }));
  for (const piece of live.filter((piece) => !piece.hasSets)) {
    // By the middles of the two: a sets box text recognition draws taller than its line still sits beside its name.
    const distance = ({ piece: anchor }: (typeof anchors)[number]) => Math.abs(centre(anchor) - centre(piece));
    // A name starts left of its sets; its line may run on into the effort beside them ("Wide Grip Row Rir1-Failure").
    const eligible = anchors.filter(({ piece: anchor }) => piece.name
      ? !anchor.name && anchor.x > piece.x + piece.height && Math.abs(centre(anchor) - centre(piece)) <= p.nameReachRatio * piece.height
      : (piece.effort || piece.marker) && anchor.y <= centre(piece));
    const nearest = eligible.sort((a, b) => distance(a) - distance(b) || Math.abs(a.piece.x - piece.x) - Math.abs(b.piece.x - piece.x))[0];
    if (nearest) nearest.attached.push(piece);
    else unread.push(piece);
  }

  const rows: { at: Piece; row: ReadRow }[] = [];
  let moves = 0;
  let chain: number | undefined;
  const ordered = anchors.map(({ piece, attached }) => ({ piece, attached, at: topOf([piece, ...attached]) }));
  // A numbering prefix (A1/A2, 2a/2b) shared by two or more rows of the day is a superset; a lone one is only numbering.
  const keyOf = ({ piece, attached }: (typeof ordered)[number]) => [piece, ...attached].find((part) => part.key)?.key;
  const keyed = new Map<string, number>();
  for (const entry of ordered) {
    const key = entry.piece.target && keyOf(entry);
    if (key) keyed.set(key, (keyed.get(key) ?? 0) + 1);
  }
  const keyGroups = new Map<string, number>();
  for (const entry of ordered.sort((a, b) => byPosition(a.at, b.at))) {
    const { piece, attached, at } = entry;
    const { target } = piece;
    const names = piece.name ? [piece] : attached.filter(({ name }) => name).sort(byPosition);
    const marked = piece.marker || attached.some(({ marker }) => marker);
    const effort = piece.effort ?? attached.find(({ effort }) => effort)?.effort;
    if (!target || names.length === 0 || moves === limits.programDayMovesMax) {
      chain = undefined;
      if (moves < limits.programDayMovesMax && !target && names.length > 0) partials.set(piece, { name: names.map(({ name }) => name).join(' ') });
      if (moves < limits.programDayMovesMax && target && names.length === 0) partials.set(piece, { ...target });
      unread.push(piece, ...attached);
      continue;
    }
    const split = marked && names.length > 1;
    const key = keyOf(entry);
    if (key && (keyed.get(key) ?? 0) > 1 && !keyGroups.has(key)) keyGroups.set(key, newGroup());
    const superset = (key && (keyed.get(key) ?? 0) > 1 ? keyGroups.get(key) : undefined) ?? (marked ? (split ? newGroup() : chain ?? newGroup()) : undefined);
    chain = split ? undefined : superset;
    const moveNames = split ? names.map(({ name }) => name) : [names.map(({ name }) => name).join(' ')];
    const notes = [...attached.filter(({ name }) => name), piece, ...attached.filter(({ name }) => !name)].flatMap((part) => part.notes);
    const available = limits.programDayMovesMax - moves;
    const own = [piece, ...attached];
    const inferred = [...new Set([...(!split && names.length > 1 ? (['name'] as const) : []), ...own.flatMap((part) => part.inferred)])];
    for (const name of moveNames.slice(0, available)) {
      rows.push({ at, row: { kind: 'move', name, ...target, ...(effort && { effort }), ...(superset !== undefined && { superset }), ...(notes.length > 0 && { notes }), ...(inferred.length > 0 && { inferred }) } });
      moves++;
    }
    if (moveNames.length > available) unread.push(...names.slice(available), piece, ...attached.filter(({ name }) => !name));
  }
  for (const line of lines(unread)) {
    const partial = line.map((piece) => partials.get(piece)).find((found) => found !== undefined);
    rows.push({ at: topOf(line), row: { kind: 'unread', text: lineText(line), ...(partial && { partial }) } });
  }
  return rows.sort((a, b) => byPosition(a.at, b.at)).map(({ row }) => row);
}

export function readDocument(text: DocumentText): DocumentRead {
  const pieces = piecesOf(text).flatMap(withoutChrome).sort(byPosition);
  // A table's header cells ("Rest", "Dinlenme") are columns, not headings.
  const headers = new Set(lines(pieces).filter((line) => bandsOf(line) !== undefined).flat());
  const titles: Card[] = [];
  const body: Piece[] = [];
  for (const piece of pieces) {
    const heading = headers.has(piece) ? null : headingOf(piece);
    if (heading) titles.push({ ...piece, ...heading, pieces: [] });
    else body.push(piece);
  }
  const headings = lines(titles, true).flat();
  const cards: (Heading & { pieces: Piece[] })[] = headings.length > 0 ? headings.slice(0, limits.programDaysMax) : [{ heading: null, pieces: body }];
  const unread: Piece[] = headings.slice(limits.programDaysMax);
  if (headings.length > 0) {
    for (const piece of body) {
      const above = headings.filter((head) => head.y <= centre(piece));
      const left = above.filter((head) => head.x <= piece.x + piece.height);
      const latest = left.reduce<Card | undefined>((best, head) => !best || head.y > best.y ? head : best, undefined);
      const card = latest && left.filter((head) => latest.y - head.y <= latest.height).sort((a, b) => b.x - a.x || b.y - a.y)[0];
      if (card && cards.includes(card)) card.pieces.push(piece);
      else if (above.length > 0 || setTokens(fold(piece.text)).length > 0) unread.push(piece);
    }
  }

  let group = 0;
  const notRead: string[] = [];
  const used = new Set<Weekday>();
  const days = cards.flatMap(({ heading, weekday, rest, inferred, pieces: cardPieces }) => {
    // A rest day ends the day before and starts none.
    if (rest) unread.push(...cardPieces);
    if (rest || cardPieces.length === 0) return [];
    const pieces = readTables(cardPieces, notRead).sort(byPosition);
    const heights = pieces.map(({ height }) => height).sort((a, b) => a - b);
    const middle = Math.floor(heights.length / 2);
    const median = (heights[middle] + heights[Math.ceil(heights.length / 2) - 1]) / 2;
    // Measured from the lowest point so far: the piece before may be a short one beside a taller one.
    let lowest = -Infinity;
    const end = pieces.findIndex((piece, i) => {
      const gap = i > 0 && piece.y - lowest > p.cardGapRatio * median;
      lowest = Math.max(lowest, piece.bottom);
      return gap;
    });
    const rows = readRows(end < 0 ? pieces : pieces.slice(0, end), () => ++group);
    if (end >= 0) unread.push(...pieces.slice(end));
    if (rows.length === 0) return [];
    const marked = inferred ? { inferred } : {};
    if (weekday === undefined || used.has(weekday)) return [{ heading, rows, ...marked }];
    used.add(weekday);
    return [{ heading, weekday, rows, ...marked }];
  });
  if (!days.some(({ rows }) => rows.some(({ kind }) => kind === 'move'))) {
    return { days: [], unread: [...unreadText([...new Set([...unread, ...cards.flatMap(({ pieces }) => pieces)])]), ...notRead] };
  }
  return { days, unread: [...unreadText(unread), ...notRead] };
}
