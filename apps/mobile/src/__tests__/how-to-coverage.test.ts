/**
 * How to do it (K-1372, ADR-171): every catalog move says how to do it, in every language: four steps (set up, then the rep) and its two
 * common mistakes, each a short line, none empty, none the same as another of the move's, and no two moves with the same steps.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..', '..', '..', '..');
const ids = readdirSync(join(root, 'data', 'exercises'))
  .filter((file) => file.endsWith('.yaml'))
  .map((file) => file.replace(/\.yaml$/, ''));
const LANGS = ['en', 'tr'] as const;
const KEYS = ['step1', 'step2', 'step3', 'step4', 'mistake1', 'mistake2'] as const;
const copy = Object.fromEntries(LANGS.map((lang) => [lang, JSON.parse(readFileSync(join(root, 'data', 'copy', `${lang}.json`), 'utf8')) as { exercises: Record<string, Record<string, string>> }]));
// A line read at a glance in the gym, not a paragraph.
const MAX_WORDS = 16;

test('the catalog has moves to measure', () => {
  expect(ids.length).toBeGreaterThanOrEqual(40);
});

describe.each(LANGS)('%s', (lang) => {
  test.each(ids)('%s: four steps and two mistakes, short, distinct, no dash between clauses', (id) => {
    const own = copy[lang].exercises[id];
    expect(own).toBeDefined();
    const lines = KEYS.map((key) => own[key]);
    for (const line of lines) {
      expect(typeof line).toBe('string');
      expect(line.trim().length).toBeGreaterThan(0);
      expect(line.split(/\s+/).length).toBeLessThanOrEqual(MAX_WORDS);
      expect(line).not.toMatch(/ [-–—] /);
    }
    expect(new Set(lines).size).toBe(lines.length);
  });

  test('no two moves have the same four steps', () => {
    const lists = ids.map((id) => KEYS.slice(0, 4).map((key) => copy[lang].exercises[id][key]).join('|'));
    expect(new Set(lists).size).toBe(ids.length);
  });
});
