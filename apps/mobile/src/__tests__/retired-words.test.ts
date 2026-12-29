/**
 * The app's own words that leave its text (ADR-286 #1, K-1591): call, check-in, ledger, the floor, signals, and the same in Turkish.
 * The list is data (data/copy/retired-words.json, K2). `waiting` names the texts that still say one: a new text may not, and one that is
 * rewritten or deleted leaves the list, so it only gets shorter. The task is done when it is empty.
 */
import en from '../../../../data/copy/en.json';
import retired from '../../../../data/copy/retired-words.json';
import tr from '../../../../data/copy/tr.json';

type Json = { [key: string]: string | Json };
type Language = 'en' | 'tr';

const COPY: Record<Language, Json> = { en: en as Json, tr: tr as Json };

function strings(tree: Json, prefix = ''): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]): [string, string][] => (typeof v === 'string' ? [[`${prefix}${k}`, v]] : strings(v, `${prefix}${k}.`)));
}

const says = (language: Language, text: string) => retired.words[language].filter((word) => new RegExp(word.pattern, 'i').test(text)).map((word) => word.id);

/** The texts that say a retired word. The exercises' how-to is left out: "the floor" is the one under the feet there. */
const found = (language: Language) =>
  strings(COPY[language])
    .filter(([key, text]) => !retired.leftOut.some((tree) => key.startsWith(tree)) && says(language, text).length > 0)
    .map(([key]) => key);

describe.each(['en', 'tr'] as const)('%s', (language) => {
  test.each(retired.words[language].map((word) => [word.id, word] as const))('the pattern of "%s" catches its examples and lets the others through', (id, word) => {
    for (const text of word.examples) expect(says(language, text)).toContain(id);
    for (const text of word.nonExamples) expect(says(language, text)).not.toContain(id);
  });

  test('no new text says a retired word', () => {
    const waiting = new Set(retired.waiting[language]);
    expect(found(language).filter((key) => !waiting.has(key))).toEqual([]);
  });

  test('a text that no longer says one, or is gone, is off the waiting list', () => {
    const still = new Set(found(language));
    expect(retired.waiting[language].filter((key) => !still.has(key))).toEqual([]);
  });
});
