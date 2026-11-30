/**
 * A serving's words in the language showing (K-1341, walk-through of 30 Nov #5, #9): the database names its servings in English ("1 large",
 * "1 cup, chopped", "1 packet (0.5 oz)"). A Turkish phone reads the known words in Turkish from the copy files (K2); numbers, grams and the
 * words it does not know stay as they are. The unit itself, what is sent, never changes. An English phone reads the database's words.
 */
import { amountPhrase, portionLabel, servingName, unitAfterNumber, unitLabel } from '@/food/amountText';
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

  test('a US measure says its millilitres, so it is not taken for a Turkish one', () => {
    expect(servingName('1 cup')).toBe('1 kupa (240 ml)');
    expect(servingName('1 tbsp')).toBe('1 yemek kaşığı (15 ml)');
    expect(servingName('1 tsp')).toBe('1 tatlı kaşığı (5 ml)');
  });

  test('punctuation, numbers in brackets and unknown words stay', () => {
    expect(servingName('1 cup, chopped')).toBe('1 kupa (240 ml), doğranmış');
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
});
