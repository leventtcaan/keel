import type { components } from '@/api/schema';

type Food = components['schemas']['Food'];

/** The words as the server reads them, near enough: lower case, accents and the Turkish dotless i plain, single spaces. */
export const searchKey = (q: string): string =>
  q
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en')
    .replace(/ı/g, 'i')
    .trim()
    .split(/\s+/)
    .join(' ');

/**
 * The answers a picker has had (K-1410, ADR-210 #6), the newest kept: words searched again come back at once. At most `size`; the
 * oldest goes first.
 */
export function searchMemory(size: number) {
  const answers = new Map<string, Food[]>();
  return {
    get: (q: string): Food[] | undefined => answers.get(searchKey(q)),
    keep: (q: string, foods: Food[]) => {
      const key = searchKey(q);
      answers.delete(key);
      answers.set(key, foods);
      while (answers.size > size) answers.delete(answers.keys().next().value as string);
    },
  };
}

/**
 * The foods of a list on the screen that still hold every word of `q` in their name or brand (K-1410): what more letters leave of the
 * old answer while the new one is asked for. A narrowing only, never a food the server did not send.
 */
export function narrowed(foods: readonly Food[], q: string): Food[] {
  const words = searchKey(q).split(' ').filter((word) => word !== '');
  return foods.filter((food) => {
    const text = searchKey(`${food.name} ${food.brand ?? ''}`);
    return words.every((word) => text.includes(word));
  });
}
