// constitution-audit (tools/anayasa-denetimi.sh)
/**
 * The water-or-stall page (docs/yasal/site/water-or-stall and tr/su-mu-durgunluk-mu): its port of the engine's weight rules
 * answers the shared fixtures exactly as the backend engine does (WaterOrStallParityTests holds the engine to the same
 * expectations), and the built pages carry rules.json and the app's own words as they are, with no forbidden phrase, no
 * person's name and no long dash (U4, U6, K-523, ADR-070 #7). The page lives on the site; it is tested here because the
 * phrase lists and their scans already are.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as vm from 'vm';

const ROOT = path.resolve(__dirname, '../../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file: string) => JSON.parse(read(file));

// The reader runs as the browser runs it: a plain script, untransformed, with nothing but `self` around it.
const sandbox: { self: { WaterOrStall?: any } } = { self: {} };
vm.runInNewContext(read('docs/yasal/site/assets/water-or-stall/engine.js'), sandbox);
const engine = sandbox.self.WaterOrStall;
const rules = json('docs/yasal/site/assets/water-or-stall/rules.json');
const fixtures = json('tools/water_or_stall/fixtures.json');
const web = json('data/copy/web/water-or-stall.json');
const forbidden = json('data/copy/forbidden-phrases.json');
const forbiddenTr = json('data/copy/forbidden-phrases.tr.json');

type Fixture = {
  name: string;
  today: string;
  sex: 'male' | 'female';
  phase: 'cut' | 'bulk' | 'maintain';
  start: string;
  planStart?: string;
  kg: (string | null)[];
  expect: { verdict: string; rule: string; nextReview?: string; direction?: string; windowDays?: number };
};

function weighIns(fixture: Fixture) {
  const first = engine.dayOf(fixture.start);
  return fixture.kg.flatMap((kg, i) => (kg === null ? [] : [{ date: engine.isoOf(first + i), kg }]));
}

describe('the port answers every fixture as the engine does', () => {
  test.each((fixtures.fixtures as Fixture[]).map((f) => [f.name, f] as const))('%s', (_name, fixture) => {
    const answer = engine.read(rules, {
      today: fixture.today,
      sex: fixture.sex,
      phase: fixture.phase,
      planStart: fixture.planStart,
      weighIns: weighIns(fixture),
    });
    expect(answer.verdict).toBe(fixture.expect.verdict);
    expect(answer.rule).toBe(fixture.expect.rule);
    if (fixture.expect.nextReview) expect(answer.nextReview).toBe(fixture.expect.nextReview);
    if (fixture.expect.direction) expect(answer.direction).toBe(fixture.expect.direction);
    if (fixture.expect.windowDays) expect(answer.windowDays).toBe(fixture.expect.windowDays);
  });

  test('the fixtures cover every answer and every rule the page has words for', () => {
    const expects = (fixtures.fixtures as Fixture[]).map((f) => f.expect);
    expect(new Set(expects.map((e) => e.verdict))).toEqual(new Set(['not_yet', 'moving', 'one_flat_week', 'real_change', 'holding', 'moved']));
    expect(new Set(expects.map((e) => e.rule))).toEqual(new Set(Object.keys(rules.rules)));
  });

  test('the noise margins are the engine’s, for every pair of weekly counts', () => {
    for (const [pair, margin] of Object.entries(fixtures.noiseMargins as Record<string, number>)) {
      const [first, last] = pair.split(',').map(Number);
      expect([pair, engine.noiseMargin(first, last, rules)]).toEqual([pair, margin]);
    }
  });

  test('the example the page fills in is the page_example fixture', () => {
    const fixture = (fixtures.fixtures as Fixture[]).find((f) => f.name === 'the_page_example');
    expect(fixture?.kg).toEqual(web.example.kg);
    expect([fixture?.phase, fixture?.sex]).toEqual([web.example.phase, web.example.sex]);
  });

  test('a weigh-in typed in lb reads the same as in kg', () => {
    const fixture = (fixtures.fixtures as Fixture[]).find((f) => f.name === 'cut_one_flat_week') as Fixture;
    const inLb = weighIns(fixture).map((w) => ({ date: w.date, kg: engine.typedKg((Number(w.kg) / engine.KG_PER_LB).toFixed(2), 'lb', 2) }));
    expect(engine.read(rules, { today: fixture.today, sex: 'male', phase: 'cut', weighIns: inLb }).verdict).toBe('one_flat_week');
  });
});

describe('what a person types', () => {
  const parse = (text: string, firstDay: string | null = '2026-12-01', unit = 'kg') =>
    engine.parseLines(text, firstDay, unit, '2026-12-16', rules.page.stored_kg_decimals);

  test('one line a morning from the first day; an empty line is a morning without a weigh-in', () => {
    expect(parse('80.4\n\n80,2\n')).toEqual({ weighIns: [{ date: '2026-12-01', kg: '80.40' }, { date: '2026-12-03', kg: '80.20' }] });
  });

  test('a line may carry its own date, and the next lines follow it', () => {
    expect(parse('2026-12-05 80.4\n80.1', null).weighIns).toEqual([{ date: '2026-12-05', kg: '80.40' }, { date: '2026-12-06', kg: '80.10' }]);
    expect(parse('05.12.2026; 80,4 kg', null).weighIns).toEqual([{ date: '2026-12-05', kg: '80.40' }]);
    expect(parse('2026-12-05, 80,4', null).weighIns).toEqual([{ date: '2026-12-05', kg: '80.40' }]);
  });

  test('of two weights on one day the first is kept (the day’s first weigh-in, ADR-053)', () => {
    expect(parse('2026-12-05 80.4\n2026-12-05 81.0', null).weighIns).toEqual([{ date: '2026-12-05', kg: '80.40' }]);
  });

  test('lb is rounded once, to the kilograms the server keeps', () => {
    expect(parse('180', '2026-12-01', 'lb').weighIns).toEqual([{ date: '2026-12-01', kg: '81.65' }]);
  });

  test('what cannot be read is named by its line', () => {
    expect(parse('80.4\nabc').error).toEqual({ key: 'line', line: 2 });
    expect(parse('80.4', null).error).toEqual({ key: 'firstDay', line: 1 });
    expect(parse('2026-12-20 80.4', null).error).toEqual({ key: 'future', line: 1, date: '2026-12-20' });
    expect(parse('2026-12-05 80.4\n2026-12-01 80.0', null).error).toEqual({ key: 'order', line: 2, date: '2026-12-01' });
    expect(parse('0').error).toEqual({ key: 'weight', line: 1 });
    expect(parse('2026-02-30 80', null).error).toEqual({ key: 'line', line: 1 });
    expect(parse('\n\n').error).toEqual({ key: 'none' });
  });
});

describe('the built pages', () => {
  const pages = (['en', 'tr'] as const).map((language) => {
    const file = `docs/yasal/site/${web[language].path}index.html`;
    const text = read(file);
    const inline = JSON.parse(/<script id="wos-data" type="application\/json">([\s\S]*?)<\/script>/.exec(text)?.[1] ?? 'null');
    return { language, file, text, inline };
  });
  const lookUp = (tree: Record<string, unknown>, key: string) =>
    key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], tree);

  test.each(pages.map((p) => [p.language, p] as const))('%s: carries rules.json and the words as they are', (language, p) => {
    expect(p.inline.rules).toEqual(rules);
    expect(p.inline.lang).toBe(language);
    const words = web[language];
    expect(p.inline.strings).toEqual({
      form: words.form,
      errors: words.errors,
      result: words.result,
      tags: words.tags,
      docs: words.docs,
      app: Object.fromEntries(Object.entries(web.appKeys as Record<string, string>).map(([name, key]) => [name, lookUp(json(`data/copy/${language}.json`), key)])),
    });
    expect(p.text).toContain(`<html lang="${language}">`);
    expect(p.text).toContain(`<h1>${words.title}</h1>`);
  });

  test.each(pages.map((p) => [p.language, p] as const))('%s: every placeholder of the static text was filled', (_language, p) => {
    const visible = p.text.replace(/<script[\s\S]*?<\/script>/g, '');
    expect(visible.match(/\{\w+\}/g)).toBeNull();
  });

  test.each(pages.map((p) => [p.language, p] as const))('%s: no request leaves the page but its own files', (_language, p) => {
    const sources = [...p.text.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('https://leventtcaan.github.io/'));
    expect(sources.every((u) => u.startsWith('../'))).toBe(true);
    const code = ['engine.js', 'page.js'].map((f) => read(`docs/yasal/site/assets/water-or-stall/${f}`)).join('\n');
    expect(code).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|WebSocket/);
  });

  test.each(pages.map((p) => [p.language, p] as const))('%s: names its sources in words, never by our document codes', (_language, p) => {
    const visible = p.text.replace(/<script[\s\S]*?<\/script>/g, '');
    expect(visible).not.toMatch(/\((?:03|[A-Z]\d) [^)]*\)/);
    expect(read('docs/yasal/site/assets/water-or-stall/page.js')).not.toMatch(/\.anchor/);
  });

  test('every rule the page cites is in the rule map, with a tag and a document it can name', () => {
    for (const entry of Object.values(rules.rules as Record<string, { sources: Record<string, { tag: string; doc: string }[]> }>)) {
      for (const source of Object.values(entry.sources).flat()) {
        expect(Object.keys(web.en.tags)).toContain(source.tag);
        expect(Object.keys(web.en.docs)).toContain(source.doc);
        expect(Object.keys(web.tr.docs)).toContain(source.doc);
      }
    }
  });
});

describe('the page’s words (U4, U6, U7, K-523, ADR-070 #7)', () => {
  const strings = (node: unknown, at = ''): [string, string][] =>
    typeof node === 'string' ? [[at, node]] : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => (k.startsWith('_') ? [] : strings(v, at ? `${at}.${k}` : k))) : [];
  const en = strings(web.en);
  const tr = strings(web.tr);

  test('no English text contains a forbidden phrase', () => {
    const offenders = en.flatMap(([key, text]) =>
      (forbidden.rules as { id: string; pattern: string }[]).filter((r) => new RegExp(r.pattern, 'i').test(text)).map((r) => `${key}: ${r.id}`));
    expect(offenders).toEqual([]);
  });

  test('no Turkish text contains a forbidden phrase', () => {
    const offenders = tr.flatMap(([key, text]) =>
      (forbiddenTr.rules as { id: string; pattern: string }[]).filter((r) => new RegExp(r.pattern, 'iu').test(text)).map((r) => `${key}: ${r.id}`));
    expect(offenders).toEqual([]);
  });

  test('no long or middle dash', () => {
    expect([...en, ...tr].filter(([, text]) => /[‒–—―]/.test(text)).map(([key]) => key)).toEqual([]);
  });

  test('no page, script or rules file names a person', () => {
    const files = ['docs/yasal/site/assets/water-or-stall/rules.json', 'docs/yasal/site/assets/water-or-stall/engine.js',
      'docs/yasal/site/assets/water-or-stall/page.js', ...(['en', 'tr'] as const).map((l) => `docs/yasal/site/${web[l].path}index.html`)];
    const offenders = files.flatMap((file) => (read(file).match(new RegExp(forbidden.personNames.pattern, 'g')) ?? []).map((m: string) => `${file}: ${m}`));
    expect(offenders).toEqual([]);
  });
});
