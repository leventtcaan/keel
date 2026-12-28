/** The keys of the workout's own number pad (K-1585): what each does to the text in the box. The marks are both read by parseLoadKg. */

/** Whole digits a box takes: the heaviest load and the most reps the server takes have no more (set_max_load_kg). */
const MAX_WHOLE = 4;

/**
 * `fresh`: the box was just opened, so the first key takes the place of the number in it. `decimals`: how many the number keeps, 0 for
 * reps.
 */
export function pressKey(text: string, key: string, { fresh, decimals }: { fresh: boolean; decimals: number }): string {
  const from = fresh ? '' : text;
  if (key === 'delete') return from.slice(0, -1);
  const mark = /[.,]/.exec(from);
  if (key === '.' || key === ',') return decimals === 0 || mark !== null ? from : `${from === '' ? '0' : from}${key}`;
  if (mark !== null) return from.length - mark.index - 1 >= decimals ? from : from + key;
  if (from === '0') return key;
  return from.length >= MAX_WHOLE ? from : from + key;
}
