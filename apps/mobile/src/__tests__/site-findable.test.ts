/**
 * The site can be found and shared (K-1561): every page says what it is to a search engine, a link preview and Safari, in both
 * languages, and claims nothing it cannot stand behind (no rating, no count of users). Built by tools/site_head.py and
 * tools/site_index.py. No page loads anything from another host: the front page says the site has no trackers.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../../../..');
const SITE = path.join(ROOT, 'docs/yasal/site');
const read = (file: string) => fs.readFileSync(path.join(SITE, file), 'utf8');
const address = /^url:\s*(\S+)/m.exec(read('_config.yml'))![1] + /^baseurl:\s*(\S+)/m.exec(read('_config.yml'))![1];
const appId = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/mobile/eas.json'), 'utf8')).submit.production.ios.ascAppId;

const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(SITE, dir), { withFileTypes: true }).flatMap((entry) => {
    const at = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith('_') ? [] : walk(at);
    return entry.name.endsWith('.html') ? [at] : [];
  });
const plain = (text: string) => text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const pages = walk('').map((file) => ({ file, html: read(file), url: `${address}/${file.replace(/index\.html$/, '')}` }));
const only = (html: string, pattern: RegExp) => {
  const found = [...html.matchAll(new RegExp(pattern, 'g'))].map((m) => plain(m[1]));
  expect(found).toHaveLength(1);
  return found[0];
};
const languages = (html: string) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));

test('there are pages to read, and no two have the same title or description', () => {
  expect(pages.length).toBeGreaterThanOrEqual(4);
  for (const pattern of [/<title>([^<]+)<\/title>/, /<meta name="description" content="([^"]+)">/]) {
    const said = pages.map((p) => only(p.html, pattern));
    expect(new Set(said).size).toBe(said.length);
  }
});

describe.each(pages.map((p) => [p.file, p] as const))('%s', (_file, { html, url }) => {
  test('says what it is, short enough to be shown whole', () => {
    const title = only(html, /<title>([^<]+)<\/title>/);
    const description = only(html, /<meta name="description" content="([^"]+)">/);
    expect(title.length).toBeLessThanOrEqual(60);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(only(html, /<meta property="og:title" content="([^"]+)">/)).toBe(title);
    expect(only(html, /<meta property="og:description" content="([^"]+)">/)).toBe(description);
  });

  test('has one address, and its twin in the other language names it back', () => {
    expect(only(html, /<link rel="canonical" href="([^"]+)">/)).toBe(url);
    expect(only(html, /<meta property="og:url" content="([^"]+)">/)).toBe(url);
    const own = languages(html);
    expect(Object.keys(own).sort()).toEqual(['en', 'tr', 'x-default']);
    expect(own[/<html lang="(\w+)">/.exec(html)![1]]).toBe(url);
    expect(own['x-default']).toBe(own.en);
    for (const twin of [own.en, own.tr]) expect(languages(pages.find((p) => p.url === twin)!.html)).toEqual(own);
  });

  test('has a share image that is there, and the app’s own banner in Safari', () => {
    const image = only(html, /<meta property="og:image" content="([^"]+)">/);
    expect(image.startsWith(`${address}/`)).toBe(true);
    expect(fs.existsSync(path.join(SITE, image.slice(address.length)))).toBe(true);
    expect(only(html, /<meta property="og:image:alt" content="([^"]+)">/).length).toBeGreaterThan(20);
    expect(only(html, /<meta name="apple-itunes-app" content="([^"]+)">/)).toBe(`app-id=${appId}`);
  });

  test('its facts are the ones we can stand behind: no rating, no review, no count of anybody', () => {
    expect(html).toMatch(/itemtype="https:\/\/schema\.org\/(MobileApplication|WebApplication)"/);
    expect(html).not.toMatch(/aggregateRating|ratingValue|reviewCount|ratingCount|"review"|interactionStatistic|userInteractionCount/i);
  });

  test('leads to the store, and to the other pages of its language', () => {
    expect(html).toContain(`href="https://apps.apple.com/app/id${appId}"`);
    const links = [...html.matchAll(/<a [^>]*href="([^"#]*)"/g)].map((m) => new URL(m[1], url).href);
    const language = /<html lang="(\w+)">/.exec(html)![1];
    const front = pages.find((p) => p.file === (language === 'en' ? 'index.html' : `${language}/index.html`))!;
    expect(links).toContain(front.url);
  });
});

test('no page loads a script, a style or a picture from another host, the legal pages’ frame included', () => {
  const frame = read('_layouts/default.html');
  for (const text of [frame, ...pages.map((p) => p.html)]) {
    const loaded = [...text.matchAll(/<(?:script|img|iframe|source|video|audio)\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
    const linked = [...text.matchAll(/<link\b[^>]*>/g)].filter((m) => !/rel="(canonical|alternate)"/.test(m[0])).map((m) => /href="([^"]+)"/.exec(m[0])![1]);
    expect([...loaded, ...linked].filter((u) => /^(https?:)?\/\//.test(u))).toEqual([]);
  }
  expect(frame).not.toMatch(/<script/);
});

test('the sitemap holds every page and nothing else, and robots.txt names it', () => {
  const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const legal = fs.readdirSync(SITE).filter((f) => f.endsWith('.md')).map((f) => address + /^permalink:\s*(\S+)/m.exec(read(f))![1]);
  expect([...listed].sort()).toEqual([...pages.map((p) => p.url), ...legal].sort());
  expect(read('robots.txt')).toContain(`Sitemap: ${address}/sitemap.xml`);
  expect(read('robots.txt')).not.toMatch(/^Disallow: \S/m);
});
