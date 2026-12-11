import type { components } from '@/api/schema';
import { t } from '@/copy';
import { sessionDigest } from '@/train/sessionDigest';

type Schemas = components['schemas'];

const move = (id: string, load: Schemas['Exercise']['load'] = 'EXTERNAL'): Schemas['Exercise'] =>
  ({ id, nameKey: `exercises.${id}.name`, kind: 'COMPOUND', muscles: [], alternatives: [], load, equipment: 'BARBELL', unilateral: false, setupFields: [] }) as Schemas['Exercise'];
const KNOWN = new Map([
  ['bench_press', move('bench_press')],
  ['push_up', move('push_up', 'BODYWEIGHT')],
]);
const set = (id: string, exerciseId: string, setType: 'WARM_UP' | 'WORKING', loadKg: number, reps: number): Schemas['NewSet'] =>
  ({ clientId: id, exerciseId, setType, loadKg, reps, side: 'BOTH' }) as Schemas['NewSet'];

test('minutes, work sets (warm-ups left out) and moves, one row per move in the order done', () => {
  const digest = sessionDigest(
    {
      minutes: 50,
      moves: ['bench_press', 'push_up'],
      sets: [set('a', 'bench_press', 'WARM_UP', 40, 8), set('b', 'bench_press', 'WORKING', 80, 6), set('c', 'push_up', 'WORKING', 0, 15)],
    },
    KNOWN,
    'METRIC',
  );
  expect(digest.minutes).toBe(50);
  expect(digest.workSets).toBe(2);
  expect(digest.moves.map((m) => m.id)).toEqual(['bench_press', 'push_up']);
  expect(digest.moves[0]).toMatchObject({ id: 'bench_press', name: t('exercises.bench_press.name'), sets: 1, best: t('workout.set', { load: '80 kg', reps: 6 }) });
  expect(digest.moves[1]?.best).toBe(t('workout.bodyweight', { reps: 15 }));
});

test('the best set is the heaviest work set; a tie goes to the most reps; a warm-up is never the best', () => {
  const digest = sessionDigest(
    {
      minutes: 30,
      moves: ['bench_press'],
      sets: [set('a', 'bench_press', 'WARM_UP', 100, 5), set('b', 'bench_press', 'WORKING', 75, 9), set('c', 'bench_press', 'WORKING', 75, 10), set('d', 'bench_press', 'WORKING', 70, 12)],
    },
    KNOWN,
    'METRIC',
  );
  expect(digest.moves[0]).toMatchObject({ sets: 3, best: t('workout.set', { load: '75 kg', reps: 10 }) });
});

test('body-only moves: the most reps is the best', () => {
  const digest = sessionDigest({ minutes: 5, moves: ['push_up'], sets: [set('a', 'push_up', 'WORKING', 0, 12), set('b', 'push_up', 'WORKING', 0, 15)] }, KNOWN, 'METRIC');
  expect(digest.moves[0]?.best).toBe(t('workout.bodyweight', { reps: 15 }));
});

test('a move of warm-ups only has no best and counts its sets; an unknown move is read as a plain load by its id', () => {
  const digest = sessionDigest({ minutes: 5, moves: ['bench_press', 'gone'], sets: [set('a', 'bench_press', 'WARM_UP', 40, 8), set('b', 'gone', 'WORKING', 20, 10)] }, KNOWN, 'METRIC');
  expect(digest.workSets).toBe(1);
  expect(digest.moves[0]).toMatchObject({ sets: 1, best: null });
  expect(digest.moves[1]).toMatchObject({ name: 'gone', best: t('workout.set', { load: '20 kg', reps: 10 }) });
});
