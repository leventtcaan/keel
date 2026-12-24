/** One's own line while it is chosen (K-1552): the sentence as it will read, in the app's language. The server writes the one others see. */
import { activeLocale } from '@/copy/locales';

import type { FloorView } from './floor';
import type { WallChoices } from './wall';

type Pattern = WallChoices['patterns'][number];
type Word = WallChoices['words'][number];
export type Chosen = { pattern: string; word: string | undefined };

const PLACE = '{word}';
const PLACE_CAPITAL = '{Word}';

/** The sentence with its word in place; with none chosen, the place is left open ("…"). */
export function sentence(pattern: Pattern, word: Word | undefined): string {
  if (!pattern.takesWord) return pattern.text;
  if (word === undefined) return pattern.text.replace(PLACE, '…').replace(PLACE_CAPITAL, '…').replace('….', '…');
  const [first = '', ...others] = [...word.text];
  return pattern.text.replace(PLACE, word.text).replace(PLACE_CAPITAL, first.toLocaleUpperCase(activeLocale()) + others.join(''));
}

function one<T extends object>(from: T[], random: () => number): T | undefined {
  return from[Math.floor(random() * from.length)];
}

/** The sentence picked, whole: it keeps the word chosen where it takes one, or is dealt one. */
export function withPattern(choices: WallChoices, now: Chosen, id: string, random: () => number = Math.random): Chosen {
  const pattern = choices.patterns.find((p) => p.id === id);
  if (pattern === undefined) return now;
  if (!pattern.takesWord) return { pattern: id, word: undefined };
  return { pattern: id, word: now.word ?? one(choices.words, random)?.id };
}

/** Another sentence than the one showing, by chance, whole as it stands. `random` is [0, 1). */
export function another(choices: WallChoices, now: Chosen | null, random: () => number = Math.random): Chosen | null {
  const pattern = one(choices.patterns.filter((p) => p.id !== now?.pattern), random);
  if (pattern === undefined) return now;
  if (!pattern.takesWord) return { pattern: pattern.id, word: undefined };
  return { pattern: pattern.id, word: one(choices.words.filter((w) => w.id !== now?.word), random)?.id };
}

/** What nobody has up now, so the floor does not say the same thing twice; all of them once every one is up. */
export function notUpYet<S extends { text: string }>(from: S[], floor: FloorView | null): S[] {
  const up = new Set([...(floor?.week ?? []), ...(floor?.items ?? [])].map((item) => item.text));
  const free = from.filter((one) => !up.has(one.text));
  return free.length === 0 ? from : free;
}

/** Another finish note than the one showing, by chance (ADR-284 #4); the same one where the list has no other. */
export function anotherNote<N extends { id: string }>(notes: N[], now: string, random: () => number = Math.random): N {
  return one(notes.filter((note) => note.id !== now), random) ?? (notes.find((note) => note.id === now) as N);
}
