// constitution-audit (tools/anayasa-denetimi.sh)
/**
 * The screens taken off the surface (ADR-069 #3, K-953) are deleted (K-1277): no file is left, and no file names their route.
 * With the AI off nothing leads to the meal photo either (K-909).
 */
import * as fs from 'fs';
import * as path from 'path';

import { RETIRED } from '@/navigation/tabs';

const SRC = path.resolve(__dirname, '..');
const APP = path.join(SRC, 'app');

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const retiredScreens = new Set(RETIRED.map((name) => path.join(APP, `${name}.tsx`)));
const routeOf = new RegExp(`['"\`]/(${RETIRED.join('|')})(?=['"\`?/])`);
const relative = (file: string) => path.relative(SRC, file);

/** Files that name a retired route but are not retired screens: the parts that led there. */
const leads = files(SRC).filter((file) => !retiredScreens.has(file) && routeOf.test(fs.readFileSync(file, 'utf8')));

test('the scan sees a route named in each quote style', () => {
  for (const sample of [`'/meal-photo'`, `"/why"`, '`/projection?id=1`', `{ pathname: '/what-if', params }`]) expect(routeOf.test(sample)).toBe(true);
  expect(routeOf.test(`'/why-not'`)).toBe(false);
  expect(routeOf.test(`'/coach'`)).toBe(true); // K1 (K-1591): was false, back on the surface (ADR-092); gone with ADR-286 #4
  expect(routeOf.test(`'/weigh-in'`)).toBe(false);
});

test('every retired route is gone: no file (K-1277)', () => {
  for (const file of retiredScreens) expect(fs.existsSync(file)).toBe(false);
});

test('no file names a retired route: nothing leads to a screen that is not there', () => {
  expect(leads.map(relative)).toEqual([]);
});

describe('the onboarding steps taken off the walk (ADR-072 #8) and deleted (ADR-286 #4, K-1591)', () => {
  // The foods to avoid went for good (ADR-130): their screen with them.
  const ROUTES = ['photos', 'expectations', 'apple-health'];
  const own = new Set(ROUTES.map((name) => path.join(APP, 'onboarding', `${name}.tsx`)));
  const named = new RegExp(`['"\`]/onboarding/(${ROUTES.join('|')})(?=['"\`?/])`);

  test('each is gone: no file', () => {
    for (const file of own) expect(fs.existsSync(file)).toBe(false);
  });

  test('no other file names their routes', () => {
    expect(named.test(`router.push('/onboarding/photos')`)).toBe(true);
    expect(named.test(`'/onboarding/photos-later'`)).toBe(false);
    const leading = files(SRC).filter((file) => !own.has(file) && named.test(fs.readFileSync(file, 'utf8')));
    expect(leading.map(relative)).toEqual([]);
  });
});
