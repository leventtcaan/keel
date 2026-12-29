/**
 * What a search box is given as its value (K-1052): nothing while it holds words, so they are the box's own. A value sent back on
 * every key raced the keys and dropped letters typed fast ("bench press" became "bench pr"). An empty value is sent, so the screen
 * can still empty the box (something picked, the search cleared); the box reports each change as before.
 */
export function heldWords(value: string): { value?: string } {
  return value === '' ? { value } : {};
}
