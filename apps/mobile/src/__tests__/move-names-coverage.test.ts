/**
 * The catalog's coverage, measured (K-1380, ADR-180 #2): data/import/move-names-eval.json is how programs and gym sheets
 * write the moves people do, in English and Turkish, plurals and misspellings among them. Each name with a move is matched
 * to it surely by the document import with the whole catalog (data/exercises) and every language's names; a move the
 * catalog deliberately leaves out (a hold, a carry, an assisted machine, cardio, a band) is matched to nothing, so it becomes
 * the user's own move instead of a wrong one (U5).
 */
import type { components } from '@/api/schema';
import { matchDocument } from '@/import/documentDraft';
import { findMoves } from '@/train/moves';
import type { Move } from '@/train/trainData';

import evaluation from '../../../../data/import/move-names-eval.json';

type Equipment = components['schemas']['Equipment'];
const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
const path = jest.requireActual<typeof import('node:path')>('node:path');
const dir = path.join(__dirname, '../../../../data/exercises');
const catalog: Move[] = fs
  .readdirSync(dir)
  .filter((file) => file.endsWith('.yaml'))
  .map((file) => {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const field = (key: string) => new RegExp(`^${key}: (\\S+)`, 'm').exec(text)?.[1] ?? '';
    const id = field('id');
    return { id, nameKey: `exercises.${id}.name`, kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: field('equipment').toUpperCase() as Equipment, unilateral: false, setupFields: [] };
  });
const names = evaluation.names as [string, string | null][];
const matched = (name: string) => matchDocument({ days: [{ heading: null, rows: [{ kind: 'move', name, sets: 3, reps: { min: 10, max: 12 } }] }], unread: [] }, catalog)[0];

test('the measure is the size it says: common moves, most of them in the catalog', () => {
  expect(names.length).toBeGreaterThanOrEqual(200);
  expect(new Set(names.filter(([, id]) => id !== null).map(([, id]) => id)).size).toBeGreaterThanOrEqual(130);
  for (const [, id] of names) if (id !== null) expect(catalog.some((m) => m.id === id)).toBe(true);
});

test.each(names.filter(([, id]) => id !== null))('%s is %s', (name, id) => {
  expect(matched(name).sure).toBe(id);
});

test.each(names.filter(([, id]) => id === null))('%s is matched to nothing: the user makes it their own', (name) => {
  expect(matched(name).sure).toBeNull();
});

test('typed in "Add a move", a name with a move finds it among the first three', () => {
  const missed = names.filter(([name, id]) => id !== null && !findMoves(name, catalog).slice(0, 3).some((m) => m.id === id));
  expect(missed).toEqual([]);
});
