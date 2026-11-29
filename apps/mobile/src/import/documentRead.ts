/**
 * A program read from a document's words and their boxes, on the phone (K-1283, ADR-099 #2, Ek 1). A word drawn twice (a
 * shadow) is one; words make pieces, split where a column's gap is; day headings (a weekday, "Day 1", "Gün A") each own the
 * pieces below them and to their right, until a wide gap ends the card; a piece with sets and reps is a row, the name lines
 * to its left and the effort under it its own (a superset row's name lines each a move). A PDF and a photo are read by the
 * same rules (data/import/document-rules.json, data/parameters/import.json). What is not surely a move is kept as written for
 * the preview: never guessed at (U3), never dropped.
 */
import { workoutParams as limits } from '@/train/params';

import rules from '../../../../data/import/document-rules.json';
import type { DocumentRead, DocumentText, ReadDay, ReadMove, ReadRow } from './documentText';
import { foldText } from './match';
import { importParams } from './params';

type Piece = { text: string; x: number; y: number; right: number; bottom: number; height: number };
type Weekday = NonNullable<ReadDay['weekday']>;
type Heading = Pick<ReadDay, 'heading' | 'weekday'>;
type SetTarget = Pick<ReadMove, 'sets' | 'reps'>;
type Card = Piece & Heading & { pieces: Piece[] };

const p = importParams.document;
const setsPattern = new RegExp(rules.sets, 'gu');
const rirPattern = new RegExp(rules.rir, 'u');
const failurePattern = new RegExp(rules.failure, 'u');
const supersetPattern = new RegExp(rules.superset, 'u');
const separators = new RegExp(rules.pieceSeparators, 'u');
const nameStrip = new RegExp(rules.nameStrip, 'gu');
const dayLabel = new RegExp(rules.dayLabel.replace('{dayWord}', rules.dayWords.join('|')), 'u');
const weekdays = new Map(Object.entries(rules.weekdays).flatMap(([day, words]) => words.map((word) => [word, day as Weekday] as const)));
const weekdayWord = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${[...weekdays.keys()].join('|')})(?![\\p{L}\\p{N}_])`, 'u');
const byPosition = (a: Piece, b: Piece) => a.y - b.y || a.x - b.x;
const centre = (piece: Piece) => piece.y + piece.height / 2;
const ocrFixes = rules.ocrFixes.map(({ pattern, replace }) => [new RegExp(pattern, 'gu'), replace] as const);
/** Folded for the rules, with text recognition's known misreadings put right; each fix keeps the length, so offsets still map. */
const fold = (text: string) => ocrFixes.reduce((folded, [pattern, replace]) => folded.replace(pattern, replace), foldText(text));
const setTokens = (folded: string) => [...folded.matchAll(setsPattern)];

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

function headingOf(piece: Piece): Heading | null {
  const folded = fold(piece.text).trim();
  const match = weekdayWord.exec(folded);
  if (match?.index !== 0 && !dayLabel.test(folded)) return null;
  if (setTokens(folded).length > 0 || folded.split(/\s+/).length > rules.headingMaxWords) return null;
  const weekday = match ? weekdays.get(match[0]) : undefined;
  // The English aliases are prefixes of their weekday keys in the rules.
  const locale = weekday && match && !weekday.toLowerCase().startsWith(match[0]) ? 'tr' : 'en';
  // A weekday alone is shown as the weekday is written (a photo reads PAZARTESİ as PAZARTESI).
  const display: Record<string, string> = rules.weekdayDisplay;
  let label = Object.hasOwn(display, folded) ? display[folded] : piece.text.trim();
  if (/\p{Lu}/u.test(label) && !/\p{Ll}/u.test(label)) {
    const [first, ...rest] = label;
    label = first.toLocaleUpperCase(locale) + rest.join('').toLocaleLowerCase(locale);
  }
  let heading = '';
  for (const character of label) {
    if (heading.length + character.length > limits.programDayNameMaxChars) break;
    heading += character;
  }
  return { heading: heading.trim(), weekday };
}

/** Match folded tokens, then take them out of the original text by their source offsets. */
function nameOf(text: string, folded: string, tokens: RegExpMatchArray[]): string {
  const offsets = [0];
  if (text.length !== folded.length) {
    let end = 0;
    for (const character of text) {
      end += character.length;
      for (let units = foldText(character).length; units > 0; units--) offsets.push(end);
      offsets[offsets.length - 1] = end;
    }
  }
  let start = 0;
  const parts = tokens.sort((a, b) => a.index! - b.index!).map((token) => {
    const index = token.index!;
    const part = index >= start ? text.slice(offsets[start] ?? start, offsets[index] ?? index) : '';
    start = Math.max(start, index + token[0].length);
    return part;
  });
  return [...parts, text.slice(offsets[start] ?? start)].join(' ').replace(nameStrip, '').replace(/\s+/g, ' ').trim();
}

function setTarget(match: RegExpMatchArray): SetTarget | undefined {
  const sets = Number(match[1]);
  const min = Number(match[2]);
  const max = Number(match[3] ?? match[2]);
  if (sets >= 1 && sets <= limits.programMoveSetsMax && min >= 1 && min <= max && max <= limits.maxReps) return { sets, reps: { min, max } };
}

function classify(piece: Piece) {
  const folded = fold(piece.text);
  const sets = setTokens(folded);
  const rir = rirPattern.exec(folded);
  const failure = rir ? null : failurePattern.exec(folded);
  const marker = supersetPattern.exec(folded);
  const effort = rir ? { rirMin: rir[3] ? 0 : Number(rir[1]), rirMax: Number(rir[2] ?? rir[1]) } : failure ? { rirMin: 0, rirMax: 0 } : undefined;
  const name = nameOf(piece.text, folded, [...sets, ...[rir, failure, marker].filter((token) => token !== null)]);
  return { ...piece, hasSets: sets.length > 0, target: sets.length === 1 ? setTarget(sets[0]) : undefined, name: /\p{L}/u.test(name) ? name : '', effort, marker: marker !== null };
}

const lineText = (line: Piece[]) => line.map(({ text }) => text).join(' ');
const topOf = (line: Piece[]) => line.reduce((first, piece) => (byPosition(piece, first) < 0 ? piece : first));
const unreadText = (pieces: Piece[]) => lines(pieces).sort((a, b) => byPosition(topOf(a), topOf(b))).map(lineText);

function readRows(pieces: Piece[], newGroup: () => number): ReadRow[] {
  const parts = pieces.flatMap((piece) => {
    const split = setTokens(fold(piece.text)).length > 1 ? piece.text.split(separators) : [piece.text];
    return split.filter(Boolean).map((text) => classify({ ...piece, text }));
  });
  // A malformed set token can keep its line's name with it in the unread text.
  const anchors = parts.filter((piece) => piece.hasSets).map((piece) => ({ piece, attached: [] as typeof parts }));
  const unread: Piece[] = [];
  for (const piece of parts.filter((piece) => !piece.hasSets)) {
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
  for (const { piece, attached, at } of ordered.sort((a, b) => byPosition(a.at, b.at))) {
    const { target } = piece;
    const names = piece.name ? [piece] : attached.filter(({ name }) => name).sort(byPosition);
    const marked = piece.marker || attached.some(({ marker }) => marker);
    const effort = piece.effort ?? attached.find(({ effort }) => effort)?.effort;
    if (!target || names.length === 0 || moves === limits.programDayMovesMax) {
      chain = undefined;
      unread.push(piece, ...attached);
      continue;
    }
    const split = marked && names.length > 1;
    const superset = marked ? (split ? newGroup() : chain ?? newGroup()) : undefined;
    chain = split ? undefined : superset;
    const moveNames = split ? names.map(({ name }) => name) : [names.map(({ name }) => name).join(' ')];
    const available = limits.programDayMovesMax - moves;
    for (const name of moveNames.slice(0, available)) {
      rows.push({ at, row: { kind: 'move', name, ...target, ...(effort && { effort }), ...(superset !== undefined && { superset }) } });
      moves++;
    }
    if (moveNames.length > available) unread.push(...names.slice(available), piece, ...attached.filter(({ name }) => !name));
  }
  for (const line of lines(unread)) rows.push({ at: topOf(line), row: { kind: 'unread', text: lineText(line) } });
  return rows.sort((a, b) => byPosition(a.at, b.at)).map(({ row }) => row);
}

export function readDocument(text: DocumentText): DocumentRead {
  const pieces = piecesOf(text).sort(byPosition);
  const titles: Card[] = [];
  const body: Piece[] = [];
  for (const piece of pieces) {
    const heading = headingOf(piece);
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
  const used = new Set<Weekday>();
  const days = cards.flatMap(({ heading, weekday, pieces }) => {
    if (pieces.length === 0) return [];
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
    if (weekday === undefined || used.has(weekday)) return [{ heading, rows }];
    used.add(weekday);
    return [{ heading, weekday, rows }];
  });
  if (!days.some(({ rows }) => rows.some(({ kind }) => kind === 'move'))) {
    return { days: [], unread: unreadText([...new Set([...unread, ...cards.flatMap(({ pieces }) => pieces)])]) };
  }
  return { days, unread: unreadText(unread) };
}
