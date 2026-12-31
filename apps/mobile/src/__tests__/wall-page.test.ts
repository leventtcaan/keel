// constitution-audit (tools/anayasa-denetimi.sh)
/**
 * The wall page (K-1553; docs/yasal/site/wall and tr/duvar, built by tools/wall_page/build.py): it holds the sentences of
 * data/wall/lines.json as they are, writes and deals them exactly as the app does, sends nothing anywhere, and its own words
 * keep the phrase rules (U4, U6, U7, K-523, ADR-070 #7). The page lives on the site; it is tested here because the app's rule is.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';

import { setActiveLocale } from '@/copy/locales';
import * as app from '@/wall/sentence';

const ROOT = path.resolve(__dirname, '../../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file: string) => JSON.parse(read(file));

type Entry = { id: string; en: string; tr: string; retired?: boolean };
type Choices = { patterns: { id: string; text: string; takesWord: boolean }[]; words: { id: string; text: string }[] };

// The page's rule runs as the browser runs it: a plain script, untransformed, with nothing but `self` around it.
const sandbox: { self: { WallSentence?: any } } = { self: {} };
vm.runInNewContext(read('docs/yasal/site/assets/wall/sentence.js'), sandbox);
const site = sandbox.self.WallSentence;

const lines = json('data/wall/lines.json') as { patterns: Entry[]; words: Entry[] };
const web = json('data/copy/web/wall.json');
const forbidden = json('data/copy/forbidden-phrases.json');
const forbiddenTr = json('data/copy/forbidden-phrases.tr.json');

/** As Python's html.escape(text, quote=True), which the builder uses. */
const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

const pages = (['en', 'tr'] as const).map((language) => {
  const html = read(`docs/yasal/site/${web[language].path}index.html`);
  const data = JSON.parse(/<script id="wall-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'null');
  return { language, html, data: data as Choices & { lang: string; strings: Record<string, string> } };
});

afterEach(() => setActiveLocale('en'));

describe.each(pages.map((p) => [p.language, p] as const))('%s', (language, { html, data }) => {
  const choices: Choices = { patterns: data.patterns, words: data.words };

  test('holds every sentence and word of the wall that is not retired, and no other', () => {
    const live = (entries: Entry[]) => entries.filter((entry) => !entry.retired);
    expect(data.patterns).toEqual(live(lines.patterns).map((p) => ({ id: p.id, text: p[language], takesWord: /\{word\}/i.test(p.en) })));
    expect(data.words).toEqual(live(lines.words).map((w) => ({ id: w.id, text: w[language] })));
    expect(data.lang).toBe(language);
  });

  test('writes every sentence as the app does, the capital included', () => {
    setActiveLocale(language);
    for (const pattern of data.patterns) {
      for (const word of [undefined, ...data.words]) {
        expect(site.sentence(pattern, word, data.lang)).toBe(app.sentence(pattern, word));
      }
    }
  });

  test('deals and picks as the app does', () => {
    const rolls = Array.from({ length: 40 }, (_, i) => i / 40);
    let now: app.Chosen | null = null;
    for (const roll of rolls) {
      const next: app.Chosen | null = app.another(choices, now, () => roll);
      expect({ ...site.another(choices, now, () => roll) }).toEqual(next);
      now = next;
      for (const { id } of data.patterns) {
        expect({ ...site.withPattern(choices, now, id, () => roll) }).toEqual(app.withPattern(choices, now as app.Chosen, id, () => roll));
      }
    }
  });

  test('a picked word keeps a sentence that takes one, and is dealt one where it does not', () => {
    const takes = data.patterns.filter((p) => p.takesWord).map((p) => p.id);
    for (const { id, takesWord } of data.patterns) {
      const next = site.withWord(choices, { pattern: id, word: undefined }, 'pigeon', () => 0.5);
      expect(next.word).toBe('pigeon');
      if (takesWord) expect(next.pattern).toBe(id);
      else expect(takes).toContain(next.pattern);
    }
  });

  test('says the app’s labels, that the sentences are its own, and where the app is', () => {
    const sheet = json(`data/copy/${language}.json`).wall.sheet;
    expect(html).toContain(`<html lang="${language}">`);
    expect(html).toContain(`>${esc(sheet.another)}</button>`);
    expect(html).toContain(`<summary>${esc(sheet.choose)}</summary>`);
    for (const key of ['title', 'copy', 'word', 'sentence', 'about', 'honest', 'store', 'privacy']) expect(html).toContain(esc(web[language][key]));
    expect(data.strings).toEqual({ copied: web[language].copied, copyFailed: web[language].copyFailed });
    expect(html).toContain(`href="https://apps.apple.com/app/id${json('apps/mobile/eas.json').submit.production.ios.ascAppId}"`);
  });

  test('loads only its own files', () => {
    const loaded = [...html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('https://leventtcaan.github.io/keel/'));
    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded.filter((url) => !url.startsWith('../'))).toEqual([]);
  });

  test('no forbidden phrase, no long or middle dash, no person', () => {
    const own = Object.values(web[language]).filter((v): v is string => typeof v === 'string').concat(Object.values(web[language].meta));
    const rules = (language === 'en' ? forbidden : forbiddenTr).rules as { id: string; pattern: string }[];
    expect(own.flatMap((text) => rules.filter((r) => new RegExp(r.pattern, 'iu').test(text)).map((r) => `${r.id}: ${text}`))).toEqual([]);
    expect(html).not.toMatch(/[‒–—―]/);
    expect(html).not.toMatch(new RegExp(forbidden.personNames.pattern));
  });
});

test('the page sends, stores and counts nothing, and its styles load nothing', () => {
  const code = ['sentence.js', 'page.js'].map((f) => read(`docs/yasal/site/assets/wall/${f}`)).join('\n');
  expect(code).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|\.cookie|WebSocket|EventSource|import\(|https?:/);
  expect(read('docs/yasal/site/assets/wall/style.css')).not.toMatch(/url\(|@import|@font-face/);
});
