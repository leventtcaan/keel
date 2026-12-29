// constitution-audit (tools/anayasa-denetimi.sh)
/**
 * The site's front page (docs/yasal/site/index.html, tr/index.html, built by tools/landing/build.py) says only what the
 * repository already says: the App Store description's opening, features and subscription text, the app's own
 * decision texts, the prices ADR-101 set, the legal pages' contact address. It runs no script, sends nothing anywhere and
 * keeps the app's visual language (ADR-094) and phrase rules (U4, U6, K-523, ADR-070 #7).
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file: string) => JSON.parse(read(file));

const web = json('data/copy/web/landing.json');
const tool = json('data/copy/web/water-or-stall.json');
const forbidden = json('data/copy/forbidden-phrases.json');
const forbiddenTr = json('data/copy/forbidden-phrases.tr.json');
const LANGUAGES = ['en', 'tr'] as const;

/** As Python's html.escape(text, quote=True), which the builder uses. */
const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

const pages = LANGUAGES.map((language) => ({ language, words: web[language], html: read(`docs/yasal/site/${web[language].path}index.html`) }));

function storeSections(language: string) {
  const blocks: string[] = json(`data/copy/store.${language}.json`).description.split('\n\n');
  const sections: Record<string, string[]> = {};
  for (const block of blocks) {
    const [head, ...rest] = block.split('\n');
    if (rest.length > 0 && head === head.toUpperCase()) sections[head] = rest;
  }
  return { blocks, sections };
}

describe.each(pages.map((p) => [p.language, p] as const))('%s front page', (language, p) => {
  const { blocks, sections } = storeSections(language);
  const s = p.words.storeSections;

  test('opens with the App Store description’s own words', () => {
    const [first, second] = blocks[0].split(/(?<=\.) /);
    expect(p.html).toContain(`<h1>${esc(first)}</h1>`);
    expect(p.html).toContain(`<p class="nc-lede">${esc(second)}</p>`);
  });

  test('every section and closing paragraph of the store listing, as it is', () => {
    for (const head of s.features) {
      expect(sections[head]?.length).toBeGreaterThan(0);
      for (const line of sections[head]) expect(p.html).toContain(`<li>${esc(line.replace(/^• /, ''))}</li>`);
    }
    for (const head of s.subscription) {
      expect(sections[head]?.length).toBeGreaterThan(0);
      for (const line of sections[head]) expect(p.html).toContain(`<p>${esc(line)}</p>`);
    }
    // No section of the listing is left out of the page, and neither is a paragraph after them but the legal links.
    expect([...s.features, ...s.subscription]).toEqual(Object.keys(sections));
    const closing = blocks.slice(1).filter((block) => !Object.keys(sections).some((head) => block.startsWith(`${head}\n`)));
    expect(closing).toHaveLength(3);
    for (const line of closing.slice(0, 2)) expect(p.html).toContain(`<p>${esc(line)}</p>`);
    expect(closing[2]).toContain(json(`data/copy/store.${language}.json`).termsUrl);
  });

  test('the three calls are the app’s own texts, word for word', () => {
    const decision = json(`data/copy/${language}.json`).decision;
    expect(web.calls).toHaveLength(3);
    for (const call of web.calls as { action: string; rule: string }[]) {
      const group = decision[call.action];
      expect(p.html).toContain(`<p class="nc-call-label">${esc(group.label)}</p>`);
      expect(p.html).toContain(`<p class="nc-call-title">${esc(group[call.rule].title)}</p>`);
      expect(p.html).toContain(`<p>${esc(group[call.rule].body)}</p>`);
      expect(p.html).toContain(esc(decision.rule[call.rule]));
    }
  });

  test('links the App Store page, the weigh-in reader, the legal pages and the contact address', () => {
    const appId = json('apps/mobile/eas.json').submit.production.ios.ascAppId;
    expect(p.html).toContain(`href="https://apps.apple.com/app/id${appId}"`);
    const up = '../'.repeat(p.words.path.split('/').length - 1);
    expect(p.html).toContain(`href="${up}${tool[language].path}"`);
    for (const legal of ['privacy/', 'terms/', 'health/']) expect(p.html).toContain(`href="${up}${legal}"`);
    const email = /^contact_email:\s*"([^"]+)"/m.exec(read('docs/yasal/site/_config.yml'))?.[1];
    expect(p.html).toContain(`mailto:${email}`);
  });

  test('runs no script and loads only its own files', () => {
    expect(p.html).not.toMatch(/<script/i);
    const loaded = [...p.html.matchAll(/<(?:link|img)[^>]+(?:href|src)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith('https://leventtcaan.github.io/'));
    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded.filter((u) => /^(https?:)?\/\//.test(u))).toEqual([]);
  });

  test('every screenshot is there, sized as the page says, with its alt text', () => {
    for (const name of web.screenshots.files as string[]) {
      const file = `docs/yasal/site/assets/landing/${language}/${name}`;
      expect(jpegSize(fs.readFileSync(path.join(ROOT, file)))).toEqual({ width: 660, height: 1434 });
      expect(p.html).toContain(`alt="${esc(p.words.screens.alt[name])}"`);
    }
  });

  test('says the prices ADR-101 set', () => {
    const adr = read('plan/kararlar/ADR-101-abonelik-fiyat-ve-gorunurluk.md');
    for (const region of ['us', 'uk', 'tr']) {
      for (const period of ['month', 'year']) {
        const price: string = web.prices[region][period];
        expect([region, period, adr.includes(price)]).toEqual([region, period, true]);
        expect(p.html).toContain(esc(price));
      }
    }
    const store = json(`data/copy/store.${language}.json`).description;
    expect(store).toMatch(new RegExp(`\\b${web.prices.trialWeeks}[- ]`)); // the store listing's trial is the same length
  });
});

test('the colour roles are the water-or-stall page’s, which are ADR-094’s', () => {
  const roles = (file: string) => {
    const css = read(file);
    return [/:root \{[\s\S]*?\n\}/.exec(css)?.[0], /@media \(prefers-color-scheme: dark\) \{\n  :root \{[\s\S]*?\n  \}\n\}/.exec(css)?.[0]];
  };
  const landing = roles('docs/yasal/site/assets/landing/style.css');
  expect(landing.every(Boolean)).toBe(true);
  expect(landing).toEqual(roles('docs/yasal/site/assets/water-or-stall/style.css'));
});

describe('the front page’s words (U4, U6, U7, K-523, ADR-070 #7)', () => {
  const strings = (node: unknown, at = ''): [string, string][] =>
    typeof node === 'string' ? [[at, node]] : node && typeof node === 'object'
      ? Object.entries(node).flatMap(([k, v]) => (k.startsWith('_') ? [] : strings(v, at ? `${at}.${k}` : k))) : [];

  test('no English text contains a forbidden phrase', () => {
    const offenders = strings(web.en).flatMap(([key, text]) =>
      (forbidden.rules as { id: string; pattern: string }[]).filter((r) => new RegExp(r.pattern, 'i').test(text)).map((r) => `${key}: ${r.id}`));
    expect(offenders).toEqual([]);
  });

  test('no Turkish text contains a forbidden phrase', () => {
    const offenders = strings(web.tr).flatMap(([key, text]) =>
      (forbiddenTr.rules as { id: string; pattern: string }[]).filter((r) => new RegExp(r.pattern, 'iu').test(text)).map((r) => `${key}: ${r.id}`));
    expect(offenders).toEqual([]);
  });

  test('no long or middle dash, no capitals-only heading', () => {
    const all = [...strings(web.en), ...strings(web.tr)];
    expect(all.filter(([, text]) => /[‒–—―]/.test(text)).map(([key]) => key)).toEqual([]);
    for (const p of pages) {
      const headings = [...p.html.matchAll(/<h[1-3][^>]*>([^<]+)<\/h[1-3]>/g)].map((m) => m[1]);
      expect(headings.filter((h) => h.length > 3 && h === h.toUpperCase())).toEqual([]);
    }
  });

  test('no page names a person', () => {
    const offenders = pages.flatMap((p) => (p.html.match(new RegExp(forbidden.personNames.pattern, 'g')) ?? []).map((m) => `${p.language}: ${m}`));
    expect(offenders).toEqual([]);
  });
});

/** Width and height from a JPEG's start-of-frame marker. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let at = 2;
  while (at < bytes.length) {
    const marker = bytes[at + 1];
    const length = bytes.readUInt16BE(at + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  throw new Error('No frame in this JPEG');
}
