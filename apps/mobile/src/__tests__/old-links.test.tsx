/**
 * An old keel:// link opens what took its place (K-1591, ADR-286): a widget drawn by an earlier version keeps its link until the app is
 * opened again, and a link may be kept anywhere. Turned where the link comes in, so a screen the app itself opens is not touched.
 */
import * as fs from 'fs';
import * as path from 'path';

import { redirectSystemPath } from '@/app/+native-intent';
import { OLD_LINKS } from '@/navigation/oldLinks';
import { WIDGET_LINKS } from '@/widgets/snapshot';

const turned = (link: string, initial = true) => redirectSystemPath({ path: link, initial });

test.each([
  ['/call', '/weekly-update'],
  ['/check-in', '/weekly-update'],
  ['/ledger', '/progress'],
])('%s opens %s, however the link is written', (from, to) => {
  for (const link of [from, `keel://${from}`, `keel:/${from}`, `${from}/`]) {
    expect(turned(link)).toBe(to);
    expect(turned(link, false)).toBe(to);
  }
});

test('what the link asked for goes along: which update to show', () => {
  expect(turned('keel:///call?id=d1')).toBe('/weekly-update?id=d1');
});

test('any other link is left as it came', () => {
  for (const link of ['keel:///', 'keel:///weigh-in', 'keel:///meal?scan=1', '/check-in-day', '/callsign', '/settings/call', 'https://example.com/call', '']) {
    expect(turned(link)).toBe(link);
  }
});

test('every place an old link is turned to is a screen', () => {
  const app = path.resolve(__dirname, '../app');
  for (const to of Object.values(OLD_LINKS)) {
    const name = to.slice(1);
    expect([`${name}.tsx`, `(tabs)/${name}.tsx`].some((file) => fs.existsSync(path.join(app, file)))).toBe(true);
  }
});

test('the widget opens the weekly update, and no link of its own is an old one', () => {
  expect(WIDGET_LINKS.call).toBe('keel:///weekly-update');
  for (const link of Object.values(WIDGET_LINKS)) expect(turned(link)).toBe(link);
});
