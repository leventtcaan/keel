/**
 * A pushed screen over a sheet (K-1557): the rule, and the list of sheets held to the root layout's own. navigation.test.tsx has the real stack.
 */
import * as fs from 'fs';
import * as path from 'path';

import { SHEETS, isOverSheet, overSheetHeader } from '@/navigation/overSheet';

const routes = (...names: string[]) => ({ routes: names.map((name, i) => ({ key: `${i}`, name })) });

test('the sheets are the ones the root layout presents so', () => {
  const layout = fs.readFileSync(path.join(__dirname, '../app/_layout.tsx'), 'utf8');
  const signedIn = layout.slice(0, layout.indexOf("onboarding === 'needed'"));
  const presented = [...signedIn.matchAll(/<Stack\.Screen name="([^"]+)" options=\{\{ presentation:/g)].map((found) => found[1]);
  expect(presented.length).toBeGreaterThan(0);
  expect([...SHEETS].sort()).toEqual(presented.sort());
});

test('over a sheet: any sheet under it in the stack, not only the one right before', () => {
  expect(isOverSheet(routes('(tabs)', 'call', 'coach', 'call'), '3')).toBe(true);
  expect(isOverSheet(routes('(tabs)', 'coach', 'call', 'ledger'), '3')).toBe(true);
  expect(isOverSheet(routes('(tabs)', 'call', 'coach'), '1')).toBe(false);
  expect(isOverSheet(routes('(tabs)', 'call', 'ledger'), '2')).toBe(false);
  expect(isOverSheet(routes('(tabs)', 'coach'), 'gone')).toBe(false);
});

test('nothing is added where the system back button is', () => {
  expect(overSheetHeader(routes('(tabs)', 'call'), '1')).toEqual({});
});
