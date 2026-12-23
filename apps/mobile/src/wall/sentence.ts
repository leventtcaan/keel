/** One's own line while it is chosen (K-1552): the sentence as it will read, in the app's language. The server writes the one others see. */
import { activeLocale } from '@/copy/locales';

import type { WallChoices } from './wall';

type Pattern = WallChoices['patterns'][number];
type Word = WallChoices['words'][number];
export type Chosen = { pattern: string; word: string | undefined };

const PLACE = '{word}';
const PLACE_CAPITAL = '{Word}';

/** The sentence with its word in place; with none chosen, the place is left open ("…"). */
export function sentence(pattern: Pattern, word: Word | undefined): string {
  if (!pattern.takesWord) return pattern.text;
  if (word === undefined) return pattern.text.replace(PLACE, '…').replace(PLACE_CAPITAL, '…');
  const [first = '', ...others] = [...word.text];
  return pattern.text.replace(PLACE, word.text).replace(PLACE_CAPITAL, first.toLocaleUpperCase(activeLocale()) + others.join(''));
}

const one = <T>(from: T[], random: () => number): T | undefined => from[Math.floor(random() * from.length)];

/** Another sentence than the one showing, by chance, whole as it stands. `random` is [0, 1). */
export function another(choices: WallChoices, now: Chosen | null, random: () => number = Math.random): Chosen | null {
  const pattern = one(choices.patterns.filter((p) => p.id !== now?.pattern), random);
  if (pattern === undefined) return now;
  if (!pattern.takesWord) return { pattern: pattern.id, word: undefined };
  return { pattern: pattern.id, word: one(choices.words.filter((w) => w.id !== now?.word), random)?.id };
}
