/**
 * A serving's words in the language showing (K-1341, walk-through of 30 Nov #5, #9): the database names its servings in English ("1 large",
 * "1 cup, chopped", "1 packet (0.5 oz)"). A Turkish phone reads the known words in Turkish from the copy files (K2); numbers, grams and the
 * words it does not know stay as they are. The unit itself, what is sent, never changes. An English phone reads the database's words.
 */
import { amountLine, amountPhrase, portionLabel, servingName, unitAfterNumber, unitLabel } from '@/food/amountText';
import { setActiveLocale } from '@/copy/locales';

afterEach(() => setActiveLocale('en'));

describe('a serving in English', () => {
  test('is the database name, unchanged', () => {
    expect(servingName('1 large')).toBe('1 large');
    expect(servingName('1 cup, chopped')).toBe('1 cup, chopped');
    expect(portionLabel([{ unit: '1 large', label: '1 large' }], '1 large')).toBe('1 large');
    expect(amountPhrase({ quantity: 2, unit: '1 slice' })).toBe('2 × 1 slice');
  });
});

describe('a serving in Turkish', () => {
  beforeEach(() => setActiveLocale('tr'));

  test('sizes and pieces in Turkish: an egg is "1 büyük boy"', () => {
    expect(servingName('1 large')).toBe('1 büyük boy');
    expect(servingName('1 medium')).toBe('1 orta boy');
    expect(servingName('1 extra large')).toBe('1 çok büyük boy');
    expect(servingName('1 slice')).toBe('1 dilim');
    expect(servingName('1 container')).toBe('1 kap');
  });

  test('a US cup says it is one, so it is not taken for a su bardağı; no volume is written beside a count it would not fit', () => {
    // Review of #949: "(240 ml)" stood beside "2 cups" and "1/2 cup" too, a volume that was not the amount (U1). Listed for Levent (K1).
    expect(servingName('1 cup')).toBe('1 ABD kupası');
    expect(servingName('2 cups')).toBe('2 ABD kupası');
    expect(servingName('1/2 cup')).toBe('1/2 ABD kupası');
    expect(servingName('1 tbsp')).toBe('1 yemek kaşığı');
    expect(servingName('1 tsp')).toBe('1 tatlı kaşığı');
  });

  test('punctuation, numbers in brackets and unknown words stay', () => {
    expect(servingName('1 cup, chopped')).toBe('1 ABD kupası, doğranmış');
    expect(servingName('1 packet (0.5 oz)')).toBe('1 paket (0.5 oz)');
    expect(servingName('1 Large')).toBe('1 büyük boy');
    expect(servingName('1 zorbleflap')).toBe('1 zorbleflap');
  });

  test('every place a serving is shown reads it so; the unit sent stays the database one', () => {
    expect(portionLabel([{ unit: '1 large', label: '1 large' }], '1 large')).toBe('1 büyük boy');
    expect(unitLabel('1 large')).toBe('1 büyük boy');
    expect(unitAfterNumber('1 large')).toBe('× 1 büyük boy');
    expect(amountPhrase({ quantity: 1, unit: '1 large' })).toBe('1 büyük boy');
    expect(amountPhrase({ quantity: 2, unit: '1 large' })).toBe('2 × 1 büyük boy');
    expect(unitLabel('g')).toBe('g');
    expect(unitLabel('tr:su-bardagi')).toBe('su bardağı (200 ml)');
  });

  test('a part of a portion is written with the language\'s decimal mark: 1,5 in Turkish (simulator, 30 Nov)', () => {
    expect(amountPhrase({ quantity: 1.5, unit: '1 cup' })).toBe('1,5 × 1 ABD kupası');
    expect(amountPhrase({ quantity: 12.5, unit: 'g' })).toBe('12,5 g');
    expect(amountLine('Süt', { quantity: 1.5, unit: '1 cup' })).toBe('Süt · 1,5 × 1 ABD kupası');
  });
});

describe('a part of a portion in English', () => {
  test('keeps the point', () => {
    expect(amountPhrase({ quantity: 1.5, unit: '1 cup' })).toBe('1.5 × 1 cup');
    expect(amountLine('Milk', { quantity: 12.5, unit: 'g' })).toBe('Milk · 12.5 g');
  });
});
