/**
 * What an error report keeps of the text (ADR-230 #4, V3): the same cleaning as the server's (backend telemetry/ClientText), its
 * cases carried over, so the phone and the server agree. The route's template keeps the contract's pattern.
 */
import { cleanError, cleanFrame, cleanMessage, screenTemplate } from '@/telemetry/clean';
import { telemetryParams } from '@/telemetry/params';

test('numbers in a message become a mark', () => {
  expect(cleanMessage('Weight 82.4 is above 500 for set 3', 300)).toBe('Weight #.# is above # for set #');
});

test('quoted text is dropped, whatever the quote', () => {
  expect(cleanMessage('No food matches "bal kaymak" or \'çiçek balı\' or “honey” or ‘x’ or `y`', 300)).toBe('No food matches … or … or … or … or …');
});

test('addresses and folders go; a file keeps its name', () => {
  expect(cleanMessage('Failed for ada@example.com at https://api.getlure.xyz/v1/foods/search?q=bal', 300)).toBe('Failed for at');
  expect(cleanMessage('Failed keel://settings now', 300)).toBe('Failed now');
  expect(cleanFrame('at render (/private/var/containers/Bundle/Application/5F1C-AB/Keel.app/main.jsbundle:1:48211)', 200)).toBe('at render (main.jsbundle:1:48211)');
});

test('a stack line keeps its line and column', () => {
  expect(cleanFrame('at   onPress   (main.jsbundle:12:3456)', 200)).toBe('at onPress (main.jsbundle:12:3456)');
});

test('the result is cut to its length, and nothing is nothing', () => {
  expect(cleanMessage('a'.repeat(400), 300)).toHaveLength(300);
  expect(cleanMessage(null, 300)).toBe('');
  expect(cleanMessage('  \n ', 300)).toBe('');
  expect(cleanFrame('b'.repeat(250), 200)).toHaveLength(200);
});

describe('the route template', () => {
  test('is the segments joined, never a parameter', () => {
    expect(screenTemplate(['(tabs)', 'food'], 80)).toBe('/(tabs)/food');
    expect(screenTemplate(['exercise', '[id]'], 80)).toBe('/exercise/[id]');
  });
  test('is left out when empty, too long, or not of the contract\'s shape', () => {
    expect(screenTemplate([], 80)).toBeUndefined();
    expect(screenTemplate(['a'.repeat(90)], 80)).toBeUndefined();
    expect(screenTemplate(['Food Today'], 80)).toBeUndefined();
  });
});

describe('an error as the contract takes it', () => {
  const at = new Date('2026-12-01T10:00:00Z');
  const limits = telemetryParams;

  test('its name and message are cleaned, its stack is cut to ten lines, its screen kept', () => {
    const error = new Error('Could not log "chicken breast" 250 g');
    error.name = 'LogFailed';
    error.stack = ['LogFailed: Could not log', ...Array.from({ length: 14 }, (_, i) => `    at fn${i} (/var/app/main.jsbundle:${i + 1}:9)`)].join('\n');
    const report = cleanError(error, { fatal: true, screen: '/(tabs)/food', at }, limits);
    expect(report).toMatchObject({ at: '2026-12-01T10:00:00.000Z', fatal: true, name: 'LogFailed', message: 'Could not log … # g', screen: '/(tabs)/food' });
    expect(report.frames).toHaveLength(10);
    expect(report.frames[0]).toBe('at fn0 (main.jsbundle:1:9)');
  });

  test('a thrown string or a thing that is not an error still makes a report, and a bad screen is omitted', () => {
    expect(cleanError('boom 7', { fatal: false, screen: 'Not A Route', at }, limits)).toEqual({ at: at.toISOString(), fatal: false, name: 'Error', message: 'boom #', frames: [] });
    expect(cleanError({ weird: true }, { fatal: false, at }, limits).name).toBe('Unknown');
  });
});
