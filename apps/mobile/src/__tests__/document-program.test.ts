/**
 * The program read from a document, as the one screen holds it (K-1283, ADR-099 Ek 2): days as the document has them; each
 * row a whole move whose fields are read, inferred or missing; a line that is no move kept where it was as a note; a name
 * the catalog lacks the user's own move, from its name; a change to a name made for every row that names it; saving waits
 * only on what is missing and on what the server would refuse.
 */
import type { components } from '@/api/schema';
import {
  type DocumentProgram,
  addDay,
  addMove,
  blockers,
  buildProgram,
  chooseMove,
  moveRow,
  nameRow,
  removeRow,
  setOwnField,
  setDayName,
  setReps,
  setSets,
  setWeekday,
  summary,
  toSave,
  unusedToMove,
} from '@/import/documentProgram';
import type { DocumentRead, ReadMove } from '@/import/documentText';
import { workoutParams } from '@/train/params';
import type { Move } from '@/train/trainData';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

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
const CATALOG = [move('bench_press', 'BARBELL'), move('squat', 'BARBELL'), move('rear_delt_fly', 'DUMBBELL'), move('cable_fly', 'CABLE'), move('reverse_pec_deck', 'MACHINE'), move('romanian_deadlift', 'BARBELL')];
const m = (name: string, sets = 3, min = 8, max = 10, extra: Partial<ReadMove> = {}): ReadMove => ({ kind: 'move', name, sets, reps: { min, max }, ...extra });
let next = 0;
const newId = () => `id-${++next}`;

const READ: DocumentRead = {
  days: [
    {
      heading: 'Pazartesi',
      weekday: 'MONDAY',
      rows: [
        m('Bench Press', 2, 5, 5, { effort: { rirMin: 1, rirMax: 1 }, notes: ['100kg'] }),
        m('Cable Rear Delt Fly', 3, 10, 12),
        m('Cable Curl', 2, 6, 8),
        { kind: 'unread', text: 'Romanian deadlift 3x', partial: { name: 'Romanian deadlift' } },
        { kind: 'unread', text: 'Rest 2 min between sets' },
      ],
    },
    { heading: 'Push A', inferred: true, rows: [m('Cable Curl', 3, 10, 12), m('Incline Dumbbell Press', 3, 6, 10, { inferred: ['reps'], notes: ['10/8/6'] })] },
    { heading: null, rows: [{ kind: 'unread', text: '2x8-10', partial: { sets: 2, reps: { min: 8, max: 10 } } }, m('Squat', 5, 5, 5)] },
  ],
  unread: ['*after two sessions'],
};
const build = (): DocumentProgram => {
  next = 0;
  return buildProgram(READ, CATALOG, newId);
};
const rowsOf = (p: DocumentProgram, day: number) => p.days[day].rows;
const moveOf = (p: DocumentProgram, day: number, index: number) => {
  const row = rowsOf(p, day)[index];
  if (row.kind !== 'move') throw new Error('not a move');
  return { row, choice: p.moves[row.key] };
};

describe('the program as read', () => {
  test('days as the document has them; a heading without a day word or no heading at all is an inferred name', () => {
    const p = build();
    expect(p.days.map((d) => [d.name, d.weekday])).toEqual([
      [{ value: 'Pazartesi', state: 'read' }, 'MONDAY'],
      [{ value: 'Push A', state: 'inferred' }, undefined],
      [{ value: 'Day 3', state: 'inferred' }, undefined],
    ]);
    expect(p.unused).toEqual(['*after two sessions']);
  });

  test('a catalog name is read; a name alike enough is inferred; a name like nothing is the user\'s own, from its name', () => {
    const p = build();
    expect(moveOf(p, 0, 0).choice).toEqual({ value: { kind: 'catalog', exerciseId: 'bench_press' }, state: 'read' });
    expect(moveOf(p, 0, 1).choice).toEqual({ value: { kind: 'catalog', exerciseId: 'rear_delt_fly' }, state: 'inferred' });
    const own = moveOf(p, 0, 2).choice;
    expect(own.state).toBe('inferred');
    expect(own.value).toMatchObject({ kind: 'own', own: { name: 'Cable Curl', equipment: { value: 'CABLE', state: 'inferred' }, kind: { value: 'ISOLATION', state: 'inferred' } } });
  });

  test('sets and reps as read; a pyramid\'s range inferred; effort and notes shown with the row', () => {
    const p = build();
    expect(moveOf(p, 0, 0).row).toMatchObject({ read: 'Bench Press', sets: { value: 2, state: 'read' }, reps: { value: { min: 5, max: 5 }, state: 'read' }, effort: { rirMin: 1, rirMax: 1 }, notes: ['100kg'] });
    expect(moveOf(p, 1, 1).row).toMatchObject({ reps: { value: { min: 6, max: 10 }, state: 'inferred' } });
  });

  test('a broken move line is a row with its missing part; a line that is no move is a note where it stood', () => {
    const p = build();
    expect(moveOf(p, 0, 3).row).toMatchObject({ read: 'Romanian deadlift', sets: { value: undefined, state: 'missing' }, reps: { value: undefined, state: 'missing' } });
    expect(rowsOf(p, 0)[4]).toMatchObject({ kind: 'unused', text: 'Rest 2 min between sets' });
    const nameless = moveOf(p, 2, 0);
    expect(nameless.row).toMatchObject({ sets: { value: 2, state: 'read' }, reps: { value: { min: 8, max: 10 }, state: 'read' } });
    expect(nameless.choice).toEqual({ value: undefined, state: 'missing' });
  });

  test('one name is one move: both days\' Cable Curl rows share it', () => {
    const p = build();
    expect(moveOf(p, 0, 2).row.key).toBe(moveOf(p, 1, 0).row.key);
  });

  test('the strip: moves read, inferred to look at, missing to fill', () => {
    // Inferred: the fuzzy fly, the own Cable Curl (two rows), the own incline press with its pyramid's reps; Push A and Day 3 names. Missing: the deadlift's sets
    // and reps (one row), the nameless row's name.
    expect(summary(build())).toMatchObject({ moves: 8, check: 6, missing: 2 });
  });
});

describe('changing it', () => {
  test('a move chosen for a name is chosen for every row that names it, and is read from then on', () => {
    const before = build();
    const p = chooseMove(before, moveOf(before, 0, 2).row.key, { kind: 'catalog', exerciseId: 'cable_fly' });
    expect(moveOf(p, 0, 2).choice).toEqual({ value: { kind: 'catalog', exerciseId: 'cable_fly' }, state: 'read' });
    expect(moveOf(p, 1, 0).choice).toBe(moveOf(p, 0, 2).choice);
  });

  test("an own move's answer set by the user is read", () => {
    const before = build();
    const key = moveOf(before, 0, 2).row.key;
    const p = setOwnField(before, key, 'unilateral', true);
    expect(p.moves[key].value).toMatchObject({ own: { unilateral: { value: true, state: 'read' } } });
  });

  test('sets and reps set by the user are read; within what a program takes', () => {
    const before = build();
    const { row } = moveOf(before, 0, 3);
    const p = setReps(setSets(before, row.id, 3), row.id, { min: 6, max: 8 });
    expect(moveOf(p, 0, 3).row).toMatchObject({ sets: { value: 3, state: 'read' }, reps: { value: { min: 6, max: 8 }, state: 'read' } });
    expect(setSets(before, row.id, 0)).toBe(before);
    expect(setReps(before, row.id, { min: 9, max: 8 })).toBe(before);
  });

  test('a row moved within its day and to another day, at the place given', () => {
    const before = build();
    const bench = moveOf(before, 0, 0).row.id;
    const within = moveRow(before, bench, before.days[0].id, 2);
    expect(rowsOf(within, 0).map((r) => (r.kind === 'move' ? r.read : r.text))[2]).toBe('Bench Press');
    const across = moveRow(before, bench, before.days[2].id, 0);
    expect(rowsOf(across, 0)).toHaveLength(4);
    expect(moveOf(across, 2, 0).row.read).toBe('Bench Press');
  });

  test('a nameless row named: the move chosen with it; a note made a move: its text the name to choose, sets and reps to fill', () => {
    const before = build();
    const named = nameRow(before, moveOf(before, 2, 0).row.id, 'Leg press', { kind: 'catalog', exerciseId: 'squat' });
    expect(moveOf(named, 2, 0)).toMatchObject({ row: { read: 'Leg press' }, choice: { value: { kind: 'catalog', exerciseId: 'squat' }, state: 'read' } });
    const made = unusedToMove(before, rowsOf(before, 0)[4].id);
    expect(moveOf(made, 0, 4)).toMatchObject({ row: { read: 'Rest 2 min between sets', sets: { state: 'missing' } }, choice: { state: 'missing' } });
  });

  test('a move added at the end of a day starts from the program defaults; a row removed is gone', () => {
    const before = build();
    const added = addMove(before, before.days[1].id, 'Squat', { kind: 'catalog', exerciseId: 'squat' });
    expect(rowsOf(added, 1)).toHaveLength(3);
    expect(moveOf(added, 1, 2).row.sets.state).toBe('read');
    expect(rowsOf(removeRow(before, rowsOf(before, 0)[0].id), 0)).toHaveLength(4);
  });
});

describe('days', () => {
  test('a day added after the last, by the name given, with no move yet; none past the most a program has', () => {
    const before = build();
    const added = addDay(before, 'day-new', 'Legs');
    expect(added.days.map((d) => d.name.value)).toEqual(['Pazartesi', 'Push A', 'Day 3', 'Legs']);
    expect(added.days[3]).toMatchObject({ id: 'day-new', name: { state: 'read' }, rows: [] });
    let full = before;
    for (let i = 0; i < 10; i++) full = addDay(full, `d${i}`, `D${i}`);
    expect(full.days).toHaveLength(7);
  });
});

describe('own moves', () => {
  test("an own move's client id is a UUID the server takes, not a row's id", () => {
    const choice = moveOf(build(), 0, 2).choice.value;
    expect(choice?.kind === 'own' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(choice.clientId)).toBe(true);
  });
});

describe('saving', () => {
  test('waits on what is missing and on what the server would refuse, nothing else', () => {
    const before = build();
    expect(blockers(before).map((b) => b.kind).sort()).toEqual(['missing', 'missing']);
    const ready = removeRow(removeRow(before, moveOf(before, 0, 3).row.id), moveOf(before, 2, 0).row.id);
    expect(blockers(ready)).toEqual([]);
    const twice = setWeekday(ready, ready.days[1].id, 'MONDAY');
    expect(blockers(twice)).toEqual([{ kind: 'weekdayTwice', weekday: 'MONDAY' }]);
    const empty = removeRow(ready, moveOf(ready, 2, 0).row.id);
    expect(blockers(empty)).toEqual([{ kind: 'emptyDay', dayId: empty.days[2].id }]);
  });

  test('a day without a name waits; a day with more moves than a program takes waits', () => {
    const before = build();
    const ready = removeRow(removeRow(before, moveOf(before, 0, 3).row.id), moveOf(before, 2, 0).row.id);
    const nameless = setDayName(ready, ready.days[1].id, '  ');
    expect(blockers(nameless)).toEqual([{ kind: 'noName', dayId: ready.days[1].id }]);
    let full = ready;
    for (let i = 0; i < workoutParams.programDayMovesMax; i++) full = addMove(full, full.days[2].id, `Move ${i}`, { kind: 'catalog', exerciseId: 'squat' }, `x${i}`);
    expect(blockers(full)).toEqual([{ kind: 'dayFull', dayId: full.days[2].id }]);
  });

  // K-1383 (ADR-180 #4): the two plain questions, not three technical ones; answered, the rest is worked out and it goes.
  test("an own move's question no word answered is missing until set; both answered, nothing waits", () => {
    next = 0;
    const p = buildProgram({ days: [{ heading: 'Day 1', rows: [m('Zercher Carry')] }], unread: [] }, CATALOG, newId);
    expect(blockers(p)).toEqual([
      { kind: 'ownMissing', key: expect.any(String), field: 'region' },
      { kind: 'ownMissing', key: expect.any(String), field: 'moveWith' },
    ]);
    const key = moveOf(p, 0, 0).row.key;
    const answered = setOwnField(setOwnField(p, key, 'region', 'core'), key, 'moveWith', 'body');
    expect(blockers(answered)).toEqual([]);
    expect(answered.moves[key].value).toMatchObject({ own: { equipment: { value: 'BODYWEIGHT' }, load: { value: 'BODYWEIGHT_PLUS_EXTERNAL' }, muscles: ['abs', 'obliques'] } });
  });

  test('the program to send: each own move once, in the order first named, then the days naming it by the id made for it', () => {
    const before = build();
    const ready = removeRow(removeRow(before, moveOf(before, 0, 3).row.id), moveOf(before, 2, 0).row.id);
    const save = toSave(ready);
    if (save === null) throw new Error('not saveable');
    expect(save.own).toEqual([
      { clientId: expect.any(String), name: 'Cable Curl', kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'CABLE', unilateral: false, muscles: ['biceps', 'forearms'] },
      { clientId: expect.any(String), name: 'Incline Dumbbell Press', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'DUMBBELL', unilateral: false, muscles: ['chest', 'front_delts', 'triceps'] },
    ]);
    expect(save.build(['custom:curl', 'custom:incline'])).toEqual({
      days: [
        {
          name: 'Pazartesi',
          weekday: 'MONDAY',
          exercises: [
            { exerciseId: 'bench_press', sets: 2, reps: { min: 5, max: 5 } },
            { exerciseId: 'rear_delt_fly', sets: 3, reps: { min: 10, max: 12 } },
            { exerciseId: 'custom:curl', sets: 2, reps: { min: 6, max: 8 } },
          ],
        },
        {
          name: 'Push A',
          exercises: [
            { exerciseId: 'custom:curl', sets: 3, reps: { min: 10, max: 12 } },
            { exerciseId: 'custom:incline', sets: 3, reps: { min: 6, max: 10 } },
          ],
        },
        { name: 'Day 3', exercises: [{ exerciseId: 'squat', sets: 5, reps: { min: 5, max: 5 } }] },
      ],
    });
  });

  test('nothing to send while anything blocks', () => {
    expect(toSave(build())).toBeNull();
  });
});
