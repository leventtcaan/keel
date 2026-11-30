/**
 * What an error report keeps of the text (ADR-230 #4, V3): the same allow list as the server's (backend telemetry/ClientText,
 * its cases carried over, and the same word file data/telemetry/error-words.json), so the phone and the server agree. A word
 * a person typed never comes out. The route's template keeps the contract's pattern.
 */
import { cleanError, cleanFrame, cleanMessage, cleanName, screenTemplate } from '@/telemetry/clean';
import { telemetryParams } from '@/telemetry/params';

/** What a person might have typed, each one somewhere in the inputs below; none may come out. */
const TYPED = ['bal', 'kaymak', 'Çiçek', 'balı', 'honey', 'ada', 'example', 'Downtown', '82', '4', 'secret', 'tavuk', 'göğüs', 'Landmine'];

const wordsOf = (text: string) => text.split(/[\s!-/:-@[-`{-~…]+/).filter((word) => word !== '');

describe('a message', () => {
  test('keeps its words and its code', () => {
    expect(cleanMessage("TypeError: Cannot read property 'kcal' of undefined", 300)).toBe('TypeError: Cannot read property … of undefined');
    expect(cleanMessage("undefined is not a function (near '...foodRows.map...')", 300)).toBe('undefined is not a function (near …)');
    expect(cleanMessage('Maximum update depth exceeded in useEffect', 300)).toBe('Maximum update depth exceeded in useEffect');
    expect(cleanMessage('Network request failed after 3 tries', 300)).toBe('Network request failed after # …');
  });

  test('numbers become a mark', () => {
    expect(cleanMessage('Invalid value 82.4 for index 3', 300)).toBe('Invalid value #.# for index #');
  });

  test.each([
    'No food matches "bal kaymak"',
    "No food matches 'çiçek balı' or “honey” or `secret` or «tavuk»",
    'No food matches "bal kaymak',
    "Failed to parse 'Çiçek balı, 82.4 kg",
    'Unexpected token in tavuk göğüs',
    'Note was Landmine press for ada@example.com at https://api.getlure.xyz/v1/foods/search?q=bal',
    'Error in render\nbal kaymak 82.4\n    in Downtown',
    'keel://meal?food=honey failed',
    'Cannot find bal in /private/var/mobile/Containers/Data/Application/5F1C/Documents/secret/',
  ])('nothing a person typed comes out of: %s', (input) => {
    const cleaned = cleanMessage(input, 300);
    for (const typed of TYPED) expect(wordsOf(cleaned)).not.toContain(typed);
    expect(cleaned).not.toMatch(/@|:\/\/|\n|\d/);
  });

  test('an unclosed quote takes everything after it', () => {
    expect(cleanMessage('Cannot parse "bal kaymak and more', 300)).toBe('Cannot parse …');
    expect(cleanMessage("Cannot parse it's bal", 300)).toBe('Cannot parse it…');
  });

  test('only the first line is read', () => {
    expect(cleanMessage('Error in render\n    in MealRow (created by bal)', 300)).toBe('Error in render');
  });

  test('is cut to its length, and nothing is nothing', () => {
    expect(cleanMessage('undefined '.repeat(60), 300).length).toBeLessThanOrEqual(300);
    expect(cleanMessage(null, 300)).toBe('');
    expect(cleanMessage('  \n ', 300)).toBe('');
  });
});

describe('something that only looks like code (the K-1430 review)', () => {
  test.each(['ada.lovelace', 'KitKat', 'getlure.xyz', 'useMealDraft', 'BalKaymak', 'honey.jar()', 'iPhone', 'McDonalds', 'Tavuk.Gogus', 'secretNote', 'Downtown.Gym'])(
    '%s goes from a message and is no name',
    (typed) => {
      expect(cleanMessage(`Cannot read ${typed} of undefined`, 300)).toBe('Cannot read … of undefined');
      expect(cleanName(typed)).toBe('Error');
    },
  );

  test('known code stays: listed APIs, or every part a listed word', () => {
    expect(cleanMessage('JSON.parse() failed in useState for TypeError and Object.keys', 300)).toBe('JSON.parse() failed in useState for TypeError and Object.keys');
    expect(cleanName('ReferenceError')).toBe('ReferenceError');
    expect(cleanName('SyntaxError')).toBe('SyntaxError');
  });
});

test('a name is an identifier or "Error"', () => {
  expect(cleanName('TypeError')).toBe('TypeError');
  expect(cleanName('bal kaymak')).toBe('Error');
  expect(cleanName('Err: 82')).toBe('Error');
  expect(cleanName(null)).toBe('Error');
});

describe('a stack line', () => {
  test('is rewritten to its one form, without its folders', () => {
    expect(cleanFrame('at render (/private/var/containers/Bundle/Application/5F1C-AB/Keel.app/main.jsbundle:1:48211)', 200)).toBe('at render (main.jsbundle:1:48211)');
    expect(cleanFrame('at   onPress   (address at main.jsbundle:12:3456)', 200)).toBe('at onPress (main.jsbundle:12:3456)');
    expect(cleanFrame('at main.jsbundle:1:2', 200)).toBe('at main.jsbundle:1:2');
    expect(cleanFrame('anonymous@main.jsbundle:3:4', 200)).toBe('at anonymous (main.jsbundle:3:4)');
    expect(cleanFrame('at MealRow.render (index.bundle:10:20)', 200)).toBe('at MealRow.render (index.bundle:10:20)');
  });

  test.each([
    'at render (main.jsbundle:1:48211) bal kaymak',
    'bal kaymak 82.4',
    '    in MealRow (created by Downtown)',
    'at "bal" (main.jsbundle:1:2)',
    'at render (bal kaymak.js:1:2)',
    'at render (main.jsbundle:1:2)\nat secret (x.js:1:2)',
    'ada@example.com',
    '',
  ])('any other line is dropped: %j', (input) => {
    expect(cleanFrame(input, 200)).toBe('');
  });

  test('nothing is nothing', () => {
    expect(cleanFrame(null, 200)).toBe('');
  });
});

describe('the route template', () => {
  test('is the segments joined, never a parameter', () => {
    expect(screenTemplate(['(tabs)', 'food'], 80)).toBe('/(tabs)/food');
    expect(screenTemplate(['exercise', '[id]'], 80)).toBe('/exercise/[id]');
  });
  test("is left out when empty, too long, or not of the contract's shape", () => {
    expect(screenTemplate([], 80)).toBeUndefined();
    expect(screenTemplate(['a'.repeat(90)], 80)).toBeUndefined();
    expect(screenTemplate(['Food Today'], 80)).toBeUndefined();
  });
});

describe('an error as the contract takes it', () => {
  const at = new Date('2026-12-01T10:00:00Z');

  test('its name and message are cut, its stack keeps only allowed lines (ten at most), its screen is kept', () => {
    const error = new Error('Could not log "chicken breast" 250 g');
    error.name = 'LogFailed';
    error.stack = ['LogFailed: Could not log', 'free text line', ...Array.from({ length: 14 }, (_, i) => `    at fn${i} (/var/app/main.jsbundle:${i + 1}:9)`)].join('\n');
    const report = cleanError(error, { fatal: true, screen: '/(tabs)/food', at }, telemetryParams);
    // "LogFailed": log is no listed word, so the name is unknown and goes (the K-1430 review: unknown code goes).
    expect(report).toMatchObject({ at: '2026-12-01T10:00:00.000Z', fatal: true, name: 'Error', screen: '/(tabs)/food' });
    expect(report.message).not.toMatch(/chicken|breast|250/);
    expect(report.frames).toHaveLength(10);
    expect(report.frames[0]).toBe('at fn0 (main.jsbundle:1:9)');
  });

  test('a thrown string or a thing that is not an error still makes a report, and a bad screen is omitted', () => {
    expect(cleanError('boom 7', { fatal: false, screen: 'Not A Route', at }, telemetryParams)).toEqual({ at: at.toISOString(), fatal: false, name: 'Error', message: cleanMessage('boom 7', 300), frames: [] });
    expect(cleanError({ weird: true }, { fatal: false, at }, telemetryParams).name).toBe('Error');
  });
});
