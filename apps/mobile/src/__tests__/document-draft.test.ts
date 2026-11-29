/**
 * A program read from a document, as a draft the user checks (K-1283, ADR-099 #3-#4, Ek 1): each name matched to the
 * catalog by its words, its known misspellings and the synonyms in data/import/document-rules.json; a name only alike
 * enough to one move, and clearly more than to any other, is taken as it (shown beside it, changeable); anything less is
 * offered, and a name matched to nothing stays the user's own move to make. The draft is the import's (ownProgram sends it).
 */
import type { components } from '@/api/schema';
import { documentDraft, documentNames, matchDocument } from '@/import/documentDraft';
import type { DocumentRead, ReadMove } from '@/import/documentText';
import { ownProgram } from '@/import/draft';
import { matchNames } from '@/import/match';
import type { Move } from '@/train/trainData';

type Equipment = components['schemas']['Equipment'];
const move = (id: string, equipment: Equipment): Move => ({
  id,
  nameKey: `exercises.${id}.name`,
  kind: 'COMPOUND',
  muscles: [],
  alternatives: [],
  load: 'EXTERNAL',
  equipment,
  unilateral: false,
  setupFields: [],
});
const CATALOG: Move[] = [
  move('bench_press', 'BARBELL'),
  move('machine_chest_press', 'MACHINE'),
  move('pec_deck', 'MACHINE'),
  move('cable_fly', 'CABLE'),
  move('dumbbell_curl', 'DUMBBELL'),
  move('barbell_curl', 'BARBELL'),
  move('hammer_curl', 'DUMBBELL'),
  move('leg_extension', 'MACHINE'),
  move('rear_delt_fly', 'DUMBBELL'),
  move('reverse_pec_deck', 'MACHINE'),
  move('squat', 'BARBELL'),
  move('hack_squat', 'MACHINE'),
];

const m = (name: string, sets = 3, min = 8, max = 10, extra: Partial<ReadMove> = {}): ReadMove => ({ kind: 'move', name, sets, reps: { min, max }, ...extra });

describe('matching a document\'s names', () => {
  const sure = (name: string) => matchDocument({ days: [{ heading: null, rows: [m(name)] }], unread: [] }, CATALOG)[0];

  test.each([
    ['Bench Press', 'bench_press'],
    ['Chest Fly Machine', 'pec_deck'],
    ['Plate Loaded Chest Press', 'machine_chest_press'],
    ['Dumbell Curl', 'dumbbell_curl'],
    ['Leg Extansion', 'leg_extension'],
    ['Göğüs Press Makinesi', 'machine_chest_press'],
  ])('%s is the catalog\'s %s: its words, a known misspelling or a synonym', (name, id) => {
    expect(sure(name).sure).toBe(id);
  });

  test('alike enough to one move, and clearly more than to any other: taken as it', () => {
    expect(sure('Cable Rear Delt Fly').sure).toBe('rear_delt_fly');
  });

  test('alike to two about as much: nothing taken, both offered, the closest first', () => {
    const smith = sure('Smith Machine Squat');
    expect(smith.sure).toBeNull();
    expect(smith.suggestions.slice(0, 2)).toEqual(['hack_squat', 'squat']);
    const curl = sure('Incline Curl');
    expect(curl.sure).toBeNull();
    expect(curl.suggestions).toEqual(expect.arrayContaining(['dumbbell_curl']));
  });

  test('a name like nothing: nothing taken, nothing offered', () => {
    expect(sure('Zercher Carry')).toMatchObject({ sure: null, suggestions: [] });
  });

  test("the history import's matching is as it was: only a name the catalog's exactly is taken", () => {
    expect(matchNames(new Map([['Cable Rear Delt Fly', 1]]), CATALOG)[0].sure).toBeNull();
  });

  test('each name once, counted by the rows that name it', () => {
    const read: DocumentRead = { days: [{ heading: 'A', rows: [m('Squat'), m('Bench Press')] }, { heading: 'B', rows: [m('Squat'), { kind: 'unread', text: 'x' }] }], unread: [] };
    expect([...documentNames(read)]).toEqual([
      ['Squat', 2],
      ['Bench Press', 1],
    ]);
  });
});

describe('the draft', () => {
  const read: DocumentRead = {
    days: [
      {
        heading: 'Pazartesi',
        weekday: 'MONDAY',
        rows: [
          m('Bench Press', 2, 5, 5, { effort: { rirMin: 1, rirMax: 1 } }),
          m('Hammer Curl', 2, 10, 12, { superset: 1 }),
          m('Zercher Carry', 3, 6, 8),
          { kind: 'unread', text: 'Pull Up 3x' },
          m('bench press', 3, 8, 10),
        ],
      },
      { heading: null, rows: [m('Squat', 5, 5, 5)] },
      { heading: 'Gün 3', rows: [m('Leg Press', 3, 10, 12), { kind: 'unread', text: 'Rest 2 min' }] },
    ],
    unread: ['*footnote'],
  };
  const choices = new Map<string, string | null>([
    ['Bench Press', 'bench_press'],
    ['bench press', 'bench_press'],
    ['Hammer Curl', 'hammer_curl'],
    ['Squat', 'squat'],
    ['Zercher Carry', null],
  ]);

  test('each day with its heading or its place for a name, its weekday, its moves as chosen and its lines not read', () => {
    const draft = documentDraft(read, choices, new Set(['Leg Press']));
    expect(draft.kind).toBe('draft');
    if (draft.kind !== 'draft') return;
    expect(draft.days.map((d) => [d.name, d.weekday])).toEqual([
      ['Pazartesi', 'MONDAY'],
      ['Day 2', undefined],
    ]);
    const [monday] = draft.days;
    expect(monday.moves).toEqual([
      { exerciseId: 'bench_press', sets: 2, reps: { min: 5, max: 5 }, read: 'Bench Press', effort: { rirMin: 1, rirMax: 1 } },
      { exerciseId: 'hammer_curl', sets: 2, reps: { min: 10, max: 12 }, read: 'Hammer Curl', superset: 1 },
      { ownName: 'Zercher Carry', sets: 3, reps: { min: 6, max: 8 }, read: 'Zercher Carry' },
    ]);
    // A move the day has already is not put in twice: its line is shown, not lost.
    expect(monday.unread).toEqual(['Pull Up 3x', 'bench press 3x8-10']);
    // A day left with no move (all of it left out) is no day; its lines join the document's.
    expect(draft.unread).toEqual(['*footnote', 'Rest 2 min']);
  });

  test('what the user confirms is the import\'s program: sets and reps as read, own moves by the ids made for them', () => {
    const draft = documentDraft(read, choices, new Set(['Leg Press']));
    if (draft.kind !== 'draft') throw new Error('no draft');
    expect(ownProgram(draft.days, new Map([['Zercher Carry', 'own-1']]))).toEqual({
      days: [
        {
          name: 'Pazartesi',
          weekday: 'MONDAY',
          exercises: [
            { exerciseId: 'bench_press', sets: 2, reps: { min: 5, max: 5 } },
            { exerciseId: 'hammer_curl', sets: 2, reps: { min: 10, max: 12 } },
            { exerciseId: 'own-1', sets: 3, reps: { min: 6, max: 8 } },
          ],
        },
        { name: 'Day 2', exercises: [{ exerciseId: 'squat', sets: 5, reps: { min: 5, max: 5 } }] },
      ],
    });
  });

  test('no move left in any day: nothing to draft', () => {
    expect(documentDraft(read, choices, new Set(['Bench Press', 'bench press', 'Hammer Curl', 'Zercher Carry', 'Squat', 'Leg Press'])).kind).toBe('nothing');
    expect(documentDraft({ days: [], unread: [] }, new Map(), new Set()).kind).toBe('nothing');
  });
});
