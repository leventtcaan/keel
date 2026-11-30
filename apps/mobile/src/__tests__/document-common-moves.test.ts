/**
 * Programs as people bring them, read and matched end to end (K-1380, ADR-180 #2): the document reader (readDocument) and the
 * matching (matchDocument) with the whole catalog (data/exercises). The case that started it: a coach's two workouts that each
 * end with "Cable crunch", which the 40-move catalog did not have, so the import asked the owner questions about it. Made up
 * programs, no real person's (ADR-099 #6).
 */
import type { components } from '@/api/schema';
import { matchDocument } from '@/import/documentDraft';
import { readDocument } from '@/import/documentRead';
import type { DocumentText } from '@/import/documentText';
import type { Move } from '@/train/trainData';

import { line } from './support/documentWords';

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

const lines = (...texts: string[]): DocumentText => ({
  pages: [{ width: 600, height: 900, words: texts.flatMap((text, i) => line(text, 40, 60 + i * 24, 17.6)) }],
});

/** Every move row's name with the move it was surely matched to (null: none). */
function sureMoves(doc: DocumentText): [string, string | null][] {
  const read = readDocument(doc);
  const sure = new Map(matchDocument(read, catalog).map((m) => [m.name, m.sure]));
  return read.days.flatMap((day) => day.rows.flatMap((row) => (row.kind === 'move' ? [[row.name, sure.get(row.name) ?? null] as [string, string | null]] : [])));
}

test('a coach\'s two days, each ending with cable crunch: every move is the catalog\'s, the crunch too', () => {
  const doc = lines(
    'Workout A',
    'Bench Press 3x6-8',
    'Lat Pulldown 3x8-10',
    'Dumbbell Shoulder Press 3x8-10',
    'Seated Cable Row 3x10-12',
    'Tricep Pushdown 3x10-12',
    'Cable Crunch 3x12-15',
    'Workout B',
    'Squat 3x5',
    'Romanian Deadlift 3x8',
    'Leg Press 3x10-12',
    'Lying Leg Curl 3x10-12',
    'Standing Calf Raises 4x12',
    'Cable Crunches 3x15',
  );
  expect(sureMoves(doc)).toEqual([
    ['Bench Press', 'bench_press'],
    ['Lat Pulldown', 'lat_pulldown'],
    ['Dumbbell Shoulder Press', 'dumbbell_shoulder_press'],
    ['Seated Cable Row', 'seated_row'],
    ['Tricep Pushdown', 'triceps_pushdown'],
    ['Cable Crunch', 'cable_crunch'],
    ['Squat', 'squat'],
    ['Romanian Deadlift', 'romanian_deadlift'],
    ['Leg Press', 'leg_press'],
    ['Lying Leg Curl', 'lying_leg_curl'],
    ['Standing Calf Raises', 'standing_calf_raise'],
    ['Cable Crunches', 'cable_crunch'],
  ]);
});

test('a Turkish gym sheet: Turkish move names are the catalog\'s moves', () => {
  const doc = lines(
    'Pazartesi - Göğüs Arka Kol',
    'Eğik Bench Press 4x8-10',
    'Dambıl Açış 3x12',
    'Dar Tutuş Bench Press 3x8',
    'Kablo Crunch 3x15',
    'Çarşamba - Sırt Pazu',
    'Barfiks 4x6-8',
    'Kürek Çekiş 3x10',
    'Scott Curl 3x10-12',
    'Mekik 3x20',
  );
  expect(sureMoves(doc)).toEqual([
    ['Eğik Bench Press', 'incline_bench_press'],
    ['Dambıl Açış', 'dumbbell_fly'],
    ['Dar Tutuş Bench Press', 'close_grip_bench_press'],
    ['Kablo Crunch', 'cable_crunch'],
    ['Barfiks', 'pull_up'],
    ['Kürek Çekiş', 'seated_row'],
    ['Scott Curl', 'preacher_curl'],
    ['Mekik', 'crunch'],
  ]);
});

test('a push pull legs week with the moves a catalog of 40 lacked: deadlift, shrugs, skull crushers, hip adduction, hanging leg raises', () => {
  const doc = lines(
    'Day 1 - Pull',
    'Deadlift 1x5',
    'Chin-Ups 3x8',
    'Barbell Shrugs 3x12',
    'EZ Bar Curl 3x10',
    'Day 2 - Push',
    'Arnold Press 3x10',
    'Skull Crushers 3x10',
    'Cable Lateral Raises 3x15',
    'Day 3 - Legs',
    'Front Squat 3x6',
    'Walking Lunges 3x12',
    'Hip Adduction 3x15',
    'Hanging Leg Raises 3x12',
  );
  expect(sureMoves(doc).map(([, id]) => id)).toEqual([
    'deadlift',
    'chin_up',
    'barbell_shrug',
    'ez_bar_curl',
    'arnold_press',
    'skull_crusher',
    'cable_lateral_raise',
    'front_squat',
    'walking_lunge',
    'hip_adduction',
    'hanging_leg_raise',
  ]);
});

test('a move the catalog lacks is not made a move it is not: matched to nothing, left for the user', () => {
  const read = readDocument(lines('Day 1 - Core', 'Cable Crunch 3x15', 'Landmine Twist 3x12'));
  const matched = new Map(matchDocument(read, catalog).map((m) => [m.name, m.sure]));
  expect(matched.get('Cable Crunch')).toBe('cable_crunch');
  expect(matched.get('Landmine Twist')).toBeNull();
});
