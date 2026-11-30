/**
 * Another app's move names, mapped to the catalog on the phone (K-609, ADR-053 §5). A name is its words and, in brackets,
 * the equipment ("Bench Press (Barbell)", H13 B2). It is matched — `sure` — only when its words are exactly a catalog
 * name's or alias's (data/copy/en.json › exercises.<id>) with the move's equipment, or an own move's name, and only one
 * move is so. Anything less is never matched for the user: the closest few are offered instead (U5), the closest first.
 * A program read from a document (K-1283, ADR-099 Ek 1) passes options: known misspellings and synonyms
 * (data/import/document-rules.json), letters folded to their Latin base, and a name alike enough to one move and clearly
 * more than to any other taken as it; the document's preview shows the name beside the move, changeable. Without options
 * the history import's matching is as it was.
 */
import type { components } from '@/api/schema';
import { has, inEveryLanguage, t } from '@/copy';
import type { Move } from '@/train/trainData';

import { importParams } from './params';

type Equipment = components['schemas']['Equipment'];

export type Matched = {
  /** The name as the file has it. */
  name: string;
  /** How many of the file's sets carry it. */
  sets: number;
  /** The move it is, when that is certain; null when the user picks. */
  sure: string | null;
  /** The closest moves, the closest first, at most import_match_suggestions, none under import_match_suggest_min. */
  suggestions: string[];
};

/** The words an equipment in brackets is written with; the bracket's other words are just more words. */
const EQUIPMENT_WORDS: Record<string, Equipment> = {
  barbell: 'BARBELL',
  dumbbell: 'DUMBBELL',
  cable: 'CABLE',
  machine: 'MACHINE',
  smith: 'MACHINE',
  bodyweight: 'BODYWEIGHT',
  // A weighted pull-up is the pull-up with a load added (BODYWEIGHT_PLUS_EXTERNAL). "Assisted" is not here on purpose: an
  // assisted pull-up takes weight off, and is not the move with a load on (K-609 review) — it stays a word, never sure.
  weighted: 'BODYWEIGHT',
};
/** Shortenings people write for the same word. */
const SAME_WORD: Record<string, string> = { db: 'dumbbell', bb: 'barbell' };
const EQUIPMENT_TOKEN: Record<Equipment, string> = {
  BARBELL: 'barbell',
  DUMBBELL: 'dumbbell',
  CABLE: 'cable',
  MACHINE: 'machine',
  PLATE_LOADED: 'plate loaded',
  BODYWEIGHT: 'bodyweight',
};

type MatchOptions = { spellings?: Record<string, string>; synonyms?: Record<string, string[]>; sureMin?: number; sureMargin?: number };

export function matchNames(names: Map<string, number>, moves: Move[], options?: MatchOptions): Matched[] {
  const tokenize = (text: string) => tokens(text, options);
  const candidates = moves.map((move) => ({ move, spellings: spellings(move, options?.synonyms).map(tokenize) }));
  // A word many moves share ("press", "dumbbell") tells less than one few do ("incline"): it orders the offers, while
  // the plain share of words decides whether a move is offered at all (import_match_suggest_min keeps its meaning).
  const movesWith = new Map<string, number>();
  for (const { spellings: own } of candidates) {
    for (const word of new Set(own.flatMap((words) => [...words]))) movesWith.set(word, (movesWith.get(word) ?? 0) + 1);
  }
  const weight = (word: string) => 1 + Math.log((candidates.length + 1) / ((movesWith.get(word) ?? 0) + 1));
  return [...names.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, sets]) => {
      const file = split(name, tokenize);
      const scored = candidates.map(({ move, spellings: own }) => {
        // The move's equipment is part of its words only when the file names one: "Pull Up" is the pull-up as it is.
        const theirs = own.map((words) => (file.equipment === null ? words : withWords(words, tokenize(EQUIPMENT_TOKEN[move.equipment]))));
        const exact = file.equipment === null || file.equipment === move.equipment ? theirs.some((words) => equal(words, file.words)) : false;
        const score = Math.max(...theirs.map((words) => dice(words, file.words, () => 1)));
        const rank = Math.max(...theirs.map((words) => dice(words, file.words, weight)));
        // The equipment the file names is the user's own word: a move of other equipment is offered after the ones of it.
        const agrees = file.equipment === null || file.equipment === move.equipment;
        return { id: move.id, exact, score, rank, agrees };
      });
      const exact = scored.filter((s) => s.exact);
      let sure = exact.length === 1 ? exact[0].id : null;
      if (exact.length === 0 && options?.sureMin !== undefined && options.sureMargin !== undefined) {
        const [best, next] = [...scored].sort((a, b) => b.score - a.score);
        if (best && best.score >= options.sureMin && (!next || best.score >= next.score + options.sureMargin)) sure = best.id;
      }
      const suggestions = scored
        .filter((s) => s.score >= importParams.matchSuggestMin)
        .sort((a, b) => Number(b.agrees) - Number(a.agrees) || b.rank - a.rank || a.id.localeCompare(b.id))
        .slice(0, importParams.matchSuggestions)
        .map((s) => s.id);
      return { name, sets, sure, suggestions };
    });
}

/** A file's name: its words, and the equipment in its brackets when it is one we know (its other words join the rest). */
function split(name: string, tokenize: (text: string) => Set<string>): { words: Set<string>; equipment: Equipment | null } {
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(name);
  if (m === null) return { words: tokenize(name), equipment: null };
  const hint = [...tokenize(m[2])];
  const known = hint.map((word) => EQUIPMENT_WORDS[word]).find((e) => e !== undefined) ?? null;
  const words = tokenize(m[1]);
  // "(Machine)" is the equipment's word, kept as it; an unknown bracket ("(Band)") is just more words.
  if (known === null) hint.forEach((word) => words.add(word));
  else words.add(EQUIPMENT_TOKEN[known]);
  return { words, equipment: known };
}

/** The catalog's name and aliases of a move in every language (the app's copy, ADR-180 #3), or the name the user gave their own. */
function spellings(move: Move, synonyms: MatchOptions['synonyms']): string[] {
  const extra = synonyms && Object.hasOwn(synonyms, move.id) ? synonyms[move.id] : [];
  return [...spellingsOf(move), ...extra];
}


/** Lower case, words only, a shortening as its word, a plural as its singular ("Pull-Ups" → pull up, "Crunches" → crunch; "press" stays). */
function tokens(text: string, options?: MatchOptions): Set<string> {
  const extra = options?.spellings;
  // Folded for every caller: the spellings are in every language (ADR-180 #3), and an English name from another app folds
  // to itself.
  const words = foldText(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
    .map((w) => (extra && Object.hasOwn(extra, w) ? extra[w] : SAME_WORD[w] ?? w))
    .map(singular);
  return new Set(words);
}

const withWords = (a: Set<string>, b: Set<string>) => new Set([...a, ...b]);
const equal = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every((w) => b.has(w));

/** Twice the shared words over both counts, each word counted by its weight: 1 the same words, 0 none shared. */
function dice(a: Set<string>, b: Set<string>, weight: (word: string) => number): number {
  const sum = (words: Iterable<string>) => [...words].reduce((total, w) => total + weight(w), 0);
  const both = sum(a) + sum(b);
  return both === 0 ? 0 : (2 * sum([...a].filter((w) => b.has(w)))) / both;
}

/*
 * The words a move is called by (ADR-180 #3), one place for the search (moves.ts) and a document's or another app's names
 * (import/match.ts): the catalog's name and aliases in every language the app has (a Turkish program says "Kablo crunch",
 * an English one "Cable crunches"), the user's own move by the name they gave. Letters folded to their Latin base, a plural
 * as its singular.
 */

/** Lower case, Turkish and accented letters as their Latin base ("SALI", "Salı" and "sali" alike). */
export const foldText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').replace(/ı/g, 'i');

/**
 * An English plural as its singular: "crunches" crunch, "raises" raise, "pull-ups" pull-up; "press", "glutes"' base and
 * short words stay. -ches, -shes, -xes and -sses drop "es"; any other word of three letters or more ending in a single "s"
 * drops the "s".
 */
export function singular(word: string): string {
  if (word.length >= 5 && /(?:ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.length >= 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

/** The name the user sees, in the showing language: the copy's for a catalog move, the given one for an own move. */
export const shownName = (move: Move) => move.name ?? (has(move.nameKey) ? t(move.nameKey) : move.id);

/** Every name and alias of a move, in every language, each once; an own move's given name only. */
export function spellingsOf(move: Move): string[] {
  if (move.name !== undefined) return [move.name];
  const names = inEveryLanguage(move.nameKey);
  const aliases = inEveryLanguage(`exercises.${move.id}.aliases`).flatMap((text) => text.split(','));
  const all = [...(names.length === 0 ? [move.id] : names), ...aliases].map((text) => text.trim()).filter((text) => text !== '');
  return [...new Set(all)];
}
