/**
 * Adding a move, thought for the user (K-1382, ADR-180 #4): the numbers start from the program's own pattern, with the reason;
 * the move goes at the end or after a move picked; a move the catalog lacks is made from two plain answers, the rest worked
 * out from its name.
 */
import { placed, steppedReps, suggestion } from '@/train/addMove';
import { moveWithOf, regionOf, regionsOf, workedOut } from '@/train/ownAnswers';
import { workoutParams as P } from '@/train/params';
import type { Move } from '@/train/trainData';

const move = (id: string, kind: Move['kind']): Move => ({ id, nameKey: `exercises.${id}.name`, kind, muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'CABLE', unilateral: false, setupFields: [] });
const byId = new Map(
  [
    move('bench_press', 'COMPOUND'),
    move('lat_pulldown', 'COMPOUND'),
    move('seated_row', 'COMPOUND'),
    move('triceps_pushdown', 'ISOLATION'),
    move('lateral_raise', 'ISOLATION'),
    move('leg_extension', 'ISOLATION'),
    move('cable_crunch', 'ISOLATION'),
  ].map((m) => [m.id, m]),
);
const upperA = [
  { exerciseId: 'bench_press', sets: 3, reps: { min: 6, max: 8 } },
  { exerciseId: 'lat_pulldown', sets: 3, reps: { min: 8, max: 10 } },
  { exerciseId: 'seated_row', sets: 3, reps: { min: 10, max: 12 } },
  { exerciseId: 'triceps_pushdown', sets: 3, reps: { min: 12, max: 15 } },
  { exerciseId: 'lateral_raise', sets: 4, reps: { min: 12, max: 15 } },
];

describe('the numbers a move starts with', () => {
  test('like the day\'s other moves of its kind: cable crunch takes the day\'s one-joint 12-15', () => {
    const s = suggestion('ISOLATION', upperA, upperA, byId);
    expect(s).toEqual({ sets: 3, reps: { min: 12, max: 15 }, basis: 'day' });
  });

  test('a day with none of its kind: the program\'s', () => {
    const lower = [{ exerciseId: 'leg_extension', sets: 2, reps: { min: 15, max: 20 } }];
    expect(suggestion('ISOLATION', [upperA[0]], [...upperA.slice(0, 1), ...lower], byId)).toEqual({ sets: 2, reps: { min: 15, max: 20 }, basis: 'program' });
  });

  test('a program with none of its kind: where the engine starts that kind', () => {
    expect(suggestion('ISOLATION', [], [], byId)).toEqual({ sets: P.programNewMoveSets, reps: P.programNewMoveReps.ISOLATION, basis: 'start' });
  });

  test('a tie is the first of them in the day', () => {
    const tie = [
      { exerciseId: 'triceps_pushdown', sets: 2, reps: { min: 10, max: 12 } },
      { exerciseId: 'lateral_raise', sets: 4, reps: { min: 15, max: 20 } },
    ];
    expect(suggestion('ISOLATION', tie, tie, byId)).toMatchObject({ sets: 2, reps: { min: 10, max: 12 } });
  });
});

describe('where it goes', () => {
  const crunch = { exerciseId: 'cable_crunch', sets: 3, reps: { min: 12, max: 15 } };
  test('at the end, or after the move picked', () => {
    expect(placed(upperA, crunch, { after: null }).map((m) => m.exerciseId).at(-1)).toBe('cable_crunch');
    expect(placed(upperA, crunch, { after: 'seated_row' }).map((m) => m.exerciseId)).toEqual([
      'bench_press',
      'lat_pulldown',
      'seated_row',
      'cable_crunch',
      'triceps_pushdown',
      'lateral_raise',
    ]);
  });

  test('a move the day has is not added twice; a move to follow the day lacks is the end', () => {
    expect(placed(upperA, upperA[1], { after: null })).toBe(upperA);
    expect(placed(upperA, crunch, { after: 'squat' }).at(-1)).toBe(crunch);
  });

  test('the rep range steps whole, never under one or past the most', () => {
    expect(steppedReps({ min: 12, max: 15 }, 1, 30)).toEqual({ min: 13, max: 16 });
    expect(steppedReps({ min: 1, max: 3 }, -1, 30)).toEqual({ min: 1, max: 3 });
    expect(steppedReps({ min: 25, max: 30 }, 1, 30)).toEqual({ min: 25, max: 30 });
  });
});

describe('a move the catalog lacks: two plain questions', () => {
  test('the name answers what it can, the longer words first', () => {
    expect(regionOf('Landmine twist')).toBe('core');
    expect(regionOf('Single leg curl machine')).toBe('hamstrings');
    expect(regionOf('Spider curl')).toBe('biceps');
    expect(regionOf('Zercher carry')).toBeUndefined();
    expect(moveWithOf('Cable Y raise')).toBe('machine');
    expect(moveWithOf('Landmine twist')).toBe('free');
    expect(moveWithOf('Copenhagen plank')).toBe('body');
    expect(moveWithOf('Zercher carry')).toBeUndefined();
  });

  test('both answered: the move is worked out, counted for the region\'s muscles', () => {
    expect(workedOut({ name: ' Landmine twist ', region: 'core', moveWith: 'free' })).toEqual({
      body: { name: 'Landmine twist', kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, muscles: ['abs', 'obliques'] },
      muscles: ['abs', 'obliques'],
    });
  });

  test('a cable inside "a machine or cable"; a dumbbell when free weights name no bar; your body may carry an added load', () => {
    expect(workedOut({ name: 'Cable Y raise', region: 'shoulders', moveWith: 'machine' })?.body).toMatchObject({ equipment: 'CABLE', kind: 'ISOLATION' });
    expect(workedOut({ name: 'Zottman curl', region: 'biceps', moveWith: 'free' })?.body).toMatchObject({ equipment: 'DUMBBELL', kind: 'ISOLATION' });
    expect(workedOut({ name: 'Copenhagen plank', region: 'core', moveWith: 'body' })?.body).toMatchObject({ equipment: 'BODYWEIGHT', load: 'BODYWEIGHT_PLUS_EXTERNAL' });
  });

  test('a word for one or several joints wins over the region\'s usual kind; one side at a time from the name', () => {
    expect(workedOut({ name: 'Meadows row', region: 'back', moveWith: 'free' })?.body.kind).toBe('COMPOUND');
    expect(workedOut({ name: 'Single arm cable press', region: 'chest', moveWith: 'machine' })?.body).toMatchObject({ kind: 'COMPOUND', unilateral: true });
  });

  test('nothing until both are answered and the name is one the server takes', () => {
    expect(workedOut({ name: 'Twist', region: null, moveWith: 'free' })).toBeNull();
    expect(workedOut({ name: 'Twist', region: 'core', moveWith: null })).toBeNull();
    expect(workedOut({ name: '  ', region: 'core', moveWith: 'free' })).toBeNull();
  });

  test('every region names catalog muscles, main first', () => {
    const vocabulary = Object.keys(P.muscleMapAreas);
    for (const region of regionsOf()) for (const muscle of P.ownMoveRegions[region].muscles) expect(vocabulary).toContain(muscle);
    expect(regionsOf()).toHaveLength(10);
  });
});
