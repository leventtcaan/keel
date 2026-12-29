import type { components } from '@/api/schema';
import { has, t } from '@/copy';

import { PORTION } from './draft';
import { TURKISH_MEASURE, isTurkishMeasure } from './turkishMeasures';

const GRAMS = 'g';

/** A serving's name may begin with its own count: "1 medium", "2 tbsp", "1/2 pie", "½ cup". */
const BEGINS_WITH_COUNT = /^\s*(\d+([./]\d+)?|[¼½¾⅓⅔⅛])\s/;

/**
 * A food and its amount as one line ("Potato, baked · 1 medium", K-1029). `unit` is grams, millilitres or the name of a serving
 * (Amount.unit). A serving named with its count already says the amount once ("1 medium"), so the quantity is not put before
 * it again ("1 1 medium"); several of such a serving is "2 × 1 medium". Any other unit follows the quantity ("170 g", "1 bowl").
 * Only the words are arranged: no amount is worked out here (U1).
 */
export function amountLine(name: string, amount: Pick<components['schemas']['Amount'], 'quantity' | 'unit'>): string {
  const { quantity } = amount;
  const unit = amount.unit === PORTION ? unitLabel(PORTION, quantity) : servingName(amount.unit);
  if (BEGINS_WITH_COUNT.test(unit)) {
    return quantity === 1 ? t('food.suggestions.itemServing', { name, unit }) : t('food.suggestions.itemServings', { name, quantity, unit });
  }
  return t('food.suggestions.item', { name, quantity, unit });
}

/**
 * A serving's name in the language showing (K-1341): the database names servings in English ("1 large", "1 cup, chopped"); each word the
 * copy file knows (meal.item.servingWord) is read in the language showing, a US cup named as one ("1 ABD kupası", not a su bardağı), and the
 * numbers, brackets and unknown words stay. Only the words shown change: the unit sent is the database's.
 */
export function servingName(unit: string): string {
  return unit.replace(/\p{L}+/gu, (word) => {
    const key = `meal.item.servingWord.${word.toLowerCase()}`;
    if (!has(key)) return word;
    const shown = t(key);
    return shown === word.toLowerCase() ? word : shown;
  });
}

/** A unit on its chip: grams, a recipe's portions (one is "portion") and a Turkish measure in the app's words, a serving by its name. */
export function unitLabel(unit: string, quantity?: number | null): string {
  if (unit === GRAMS) return t('meal.item.grams');
  if (isTurkishMeasure(unit)) return t(`meal.item.measure.${unit.slice(TURKISH_MEASURE.length)}`);
  return unit === PORTION ? t(quantity === 1 ? 'meal.item.portion' : 'meal.item.portions') : servingName(unit);
}

/** What a chip says for a unit: the server's label for its own portions ("1 large"), the app's words for a Turkish measure. */
export function portionLabel(portions: readonly { unit: string; label: string }[] | undefined, unit: string): string {
  if (isTurkishMeasure(unit)) return unitLabel(unit);
  const label = portions?.find((p) => p.unit === unit)?.label;
  return label === undefined ? unitLabel(unit) : servingName(label);
}

/**
 * What stands after the number on an amount field: the chip's words, and "× 1 medium" for a serving named with its own count,
 * as `amountLine` writes it ("2 × 1 medium"), so the field never reads "2 1 medium".
 */
export function unitAfterNumber(unit: string, quantity?: number | null): string {
  return BEGINS_WITH_COUNT.test(unit) ? t('meal.item.servingOf', { unit: servingName(unit) }) : unitLabel(unit, quantity);
}

/**
 * An amount alone, as a row's second line says it (K-1063): "1 large", "2 × 1 large", "150 g", "1.5 cup". The same arranging of words
 * as `amountLine`, without the food's name before it.
 */
export function amountPhrase(amount: Pick<components['schemas']['Amount'], 'quantity' | 'unit'>): string {
  const { quantity, unit } = amount;
  if (BEGINS_WITH_COUNT.test(unit)) return quantity === 1 ? servingName(unit) : t('food.suggestions.times', { quantity, unit: servingName(unit) });
  return t('food.suggestions.amount', { quantity, unit: unitLabel(unit, quantity) });
}
