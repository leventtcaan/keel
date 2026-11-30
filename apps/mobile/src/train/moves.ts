/**
 * Finding a move to add to a session (K-416): by its name or what people also call it (the catalog's aliases,
 * data/copy/<language>.json › exercises.<id>.aliases, in every language: ADR-180 #3) — the user's own moves by the name they
 * gave (K-416) —, whatever the case or the letters — on the phone, offline too. A name that starts with what was typed comes
 * first (after one of its names exactly, plurals aside), then a name that has it, then an alias that has it, then a name or alias with every word typed at the start of one
 * of its words, plurals as their singular ("cable crunches", "crunch cable"), then one that has it with the spaces and
 * dashes left out ("pull down", "pushup").
 */
import { foldText, shownName, singular, spellingsOf } from '@/import/match';

import { workoutParams } from './params';
import type { Move } from './trainData';

const words = (text: string) => text.trim().toLocaleLowerCase('en');
const plain = (text: string) => foldText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const wordsOf = (text: string) => plain(text).split(' ').filter((w) => w !== '').map(singular);
const joined = (text: string) => plain(text).replace(/ /g, '');

/**
 * "Add a move" with nothing typed (K-1013, 10 Oct walkthrough): the catalog itself, by name, so a move can be picked without
 * knowing what to type. A list, not a best guess: it is not cut at move_search_results. The search (`findMoves`) stays
 * empty for nothing typed, as the own-move form's "Is it one of these?" needs.
 */
export function browseMoves(catalog: Move[], except: ReadonlySet<string> = new Set()): Move[] {
  return catalog.filter((move) => !except.has(move.id)).sort((a, b) => words(shownName(a)).localeCompare(words(shownName(b)), 'en'));
}

function rankOf(query: string, move: Move): number {
  const q = plain(query);
  const name = plain(shownName(move));
  const spellings = spellingsOf(move);
  // Exactly one of its names, plurals aside ("Push Ups", "Şınav", "Calf raises"): before every move that only has it in it.
  const typed = wordsOf(query).join(' ');
  if (spellings.some((s) => wordsOf(s).join(' ') === typed)) return 0;
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 1.5;
  if (spellings.some((s) => plain(s).includes(q))) return 2;
  if (spellings.some((s) => wordsOf(query).every((w) => wordsOf(s).some((own) => own.startsWith(w))))) return 3;
  const q2 = joined(query);
  if (q2.length >= 3 && spellings.some((s) => joined(s).includes(q2))) return 4;
  return -1;
}

export function findMoves(query: string, catalog: Move[], except: ReadonlySet<string> = new Set()): Move[] {
  if (plain(query) === '') return [];
  const ranked: { move: Move; rank: number }[] = [];
  for (const move of catalog) {
    if (except.has(move.id)) continue;
    const rank = rankOf(query, move);
    if (rank >= 0) ranked.push({ move, rank });
  }
  return ranked
    .sort((a, b) => a.rank - b.rank)
    .slice(0, workoutParams.moveSearchResults)
    .map((r) => r.move);
}
