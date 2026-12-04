/**
 * The program and the exercise catalog for the Train tab and the session (K-405): read from the server, and kept on the
 * phone so a workout starts and runs offline. A kept copy says it is one; the server's "none" (404) forgets it.
 */
import { createApiClient } from '@/api/client';
import { createTrainingCache } from '@/train/trainData';
import type { KeyValue } from '@/units/preference';

const BASE = 'https://api.example.test';
const PROGRAM = { id: 'p1', source: 'GENERATED', days: [] };
const EXERCISES = [{ id: 'bench_press' }];

function memoryKv(): KeyValue & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItemAsync: async (key) => map.get(key) ?? null,
    setItemAsync: async (key, value) => void map.set(key, value),
    removeItemAsync: async (key) => map.delete(key),
  };
}

function api(answer: (path: string) => Response | 'offline') {
  return createApiClient({
    baseUrl: BASE,
    accessToken: async () => 'tok',
    fetch: async (request: Request) => {
      const found = answer(new URL(request.url).pathname);
      if (found === 'offline') throw new TypeError('Network request failed');
      return found;
    },
  });
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const online = api((path) => (path === '/v1/program' ? json(PROGRAM) : json(EXERCISES)));
const readTraining = (client: ReturnType<typeof api>, kv: KeyValue) => createTrainingCache(kv).read(client);

test('read online: the server answer, and a copy kept', async () => {
  const kv = memoryKv();
  const read = await readTraining(online, kv);
  expect(read).toEqual({ program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: EXERCISES }, kept: false });
  expect(kv.map.size).toBe(2);
});

test('the kept program alone, without the server (This week reads it when the program cannot be read)', async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  expect(await cache.keptProgram()).toBeNull();
  await cache.read(online);
  expect(await cache.keptProgram()).toEqual(PROGRAM);
  await kv.setItemAsync('train.program', 'not json');
  expect(await cache.keptProgram()).toBeNull();
  await cache.read(online);
  await cache.forget();
  expect(await cache.keptProgram()).toBeNull();
});

test('offline: the kept copy, saying it is one', async () => {
  const kv = memoryKv();
  await readTraining(online, kv);
  const read = await readTraining(
    api(() => 'offline'),
    kv,
  );
  expect(read).toEqual({ program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: EXERCISES }, kept: true });
});

test('one part from the kept copy (the server erred on it) marks the whole read as kept', async () => {
  const kv = memoryKv();
  await readTraining(online, kv);
  const read = await readTraining(
    api((path) => (path === '/v1/program' ? json({ code: 'X' }, 500) : json(EXERCISES))),
    kv,
  );
  expect(read).toEqual({ program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: EXERCISES }, kept: true });
});

test('a read started after a sign-out keeps its copy: the guard is per read, not for good', async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  await cache.forget();
  await cache.read(online);
  expect((await cache.read(api(() => 'offline'))).kept).toBe(true);
});

test('offline with nothing kept: failed, no connection', async () => {
  const read = await readTraining(
    api(() => 'offline'),
    memoryKv(),
  );
  expect(read.program).toEqual({ state: 'failed', problem: 'NoConnection' });
  expect(read.kept).toBe(false);
});

test('no program on the server (404) forgets the kept one', async () => {
  const kv = memoryKv();
  await readTraining(online, kv);
  const read = await readTraining(
    api((path) => (path === '/v1/program' ? json({ code: 'NOT_FOUND' }, 404) : json(EXERCISES))),
    kv,
  );
  expect(read.program).toEqual({ state: 'none' });
  expect(
    (
      await readTraining(
        api(() => 'offline'),
        kv,
      )
    ).program,
  ).toEqual({ state: 'failed', problem: 'NoConnection' });
});

test('signing out forgets both', async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  await cache.read(online);
  await cache.forget();
  expect(kv.map.size).toBe(0);
});

test("a read still on its way when the user signs out keeps nothing: the program was the last account's", async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  let answer: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  const slow = createApiClient({
    baseUrl: BASE,
    accessToken: async () => 'tok',
    fetch: async (request: Request) => {
      await gate;
      return new URL(request.url).pathname === '/v1/program' ? json(PROGRAM) : json(EXERCISES);
    },
  });
  const reading = cache.read(slow);
  await cache.forget();
  answer();
  await reading;
  expect(kv.map.size).toBe(0);
});

test('a kept copy that cannot be read is no copy', async () => {
  const kv = memoryKv();
  kv.map.set('train.program', '{not json');
  const read = await readTraining(
    api(() => 'offline'),
    kv,
  );
  expect(read.program).toEqual({ state: 'failed', problem: 'NoConnection' });
});

describe('the gym in use (K-417): its weights kept on the phone, for the warm-ups and the plates offline', () => {
  const GYMS = [
    { id: 'g1', name: 'Home', current: false, platesKg: [10], dumbbellsKg: [], machines: [] },
    {
      id: 'g2',
      name: 'Club',
      current: true,
      barKg: 20,
      platesKg: [20, 10, 5],
      dumbbellsKg: [10, 12],
      stackStepKg: 5,
      machines: [{ exerciseId: 'leg_extension', stepKg: 7 }],
    },
  ];
  const withGyms = (gyms: unknown) => api((path) => (path === '/v1/program' ? json(PROGRAM) : path === '/v1/gyms' ? json(gyms) : json(EXERCISES)));
  const WEIGHTS = { barKg: 20, platesKg: [20, 10, 5], dumbbellsKg: [10, 12], stackStepKg: 5, machineStepsKg: { leg_extension: 7 } };

  test("online: the current gym's weights, machines by move; kept", async () => {
    const kv = memoryKv();
    expect((await readTraining(withGyms(GYMS), kv)).gym).toEqual(WEIGHTS);
    expect(
      (
        await readTraining(
          api(() => 'offline'),
          kv,
        )
      ).gym,
    ).toEqual(WEIGHTS);
  });

  test('a gym without a bar or a stack step has none', async () => {
    const read = await readTraining(withGyms([{ ...GYMS[0], current: true }]), memoryKv());
    expect(read.gym).toEqual({ barKg: null, platesKg: [10], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} });
  });

  test('no gym in use: none, and the kept one is forgotten', async () => {
    const kv = memoryKv();
    await readTraining(withGyms(GYMS), kv);
    expect((await readTraining(withGyms([GYMS[0]]), kv)).gym).toBeUndefined();
    expect(
      (
        await readTraining(
          api(() => 'offline'),
          kv,
        )
      ).gym,
    ).toBeUndefined();
  });

  test('the gyms unread and nothing kept: no gym, and the program is not marked as a kept copy for it', async () => {
    const read = await readTraining(
      api((path) => (path === '/v1/gyms' ? json({ code: 'X' }, 500) : path === '/v1/program' ? json(PROGRAM) : json(EXERCISES))),
      memoryKv(),
    );
    expect(read.gym).toBeUndefined();
    expect(read.kept).toBe(false);
  });

  test('the gym from its kept copy with the program fresh: the gym is there, and the read is not a kept copy', async () => {
    const kv = memoryKv();
    await readTraining(withGyms(GYMS), kv);
    const read = await readTraining(
      api((path) => (path === '/v1/gyms' ? json({ code: 'X' }, 500) : path === '/v1/program' ? json(PROGRAM) : json(EXERCISES))),
      kv,
    );
    expect(read.gym).toEqual(WEIGHTS);
    expect(read.kept).toBe(false);
  });

  test('signing out forgets the gym too', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.read(withGyms(GYMS));
    await cache.forget();
    expect(kv.map.size).toBe(0);
  });
});

describe("a move's history (K-1266, K-1259): the server's pages without a time limit, the first kept on the phone", () => {
  const PAGE = {
    sessions: [{ id: 'srv-1', clientId: 'w1', startedAt: '2026-09-21T17:00:00Z', sets: [] }],
    next: 'srv-1',
    records: [{ kind: 'MOST_REPS', reps: 12, on: '2025-01-06T17:00:00Z' }],
  };
  let asked: URL[] = [];
  const watching = createApiClient({
    baseUrl: BASE,
    accessToken: async () => 'tok',
    fetch: async (request: Request) => {
      asked.push(new URL(request.url));
      return json(PAGE);
    },
  });
  beforeEach(() => (asked = []));

  test("read online: the move's first page, kept; offline that move's copy, and not another's", async () => {
    const kv = memoryKv();
    expect(await createTrainingCache(kv).moveHistory(watching, 'bench_press')).toEqual({ read: { state: 'ready', value: PAGE }, kept: false });
    expect(asked[0].pathname).toBe('/v1/exercises/bench_press/history');
    expect(asked[0].searchParams.has('before')).toBe(false);
    expect(asked[0].searchParams.has('from')).toBe(false);
    const offline = api(() => 'offline');
    expect(await createTrainingCache(kv).moveHistory(offline, 'bench_press')).toEqual({ read: { state: 'ready', value: PAGE }, kept: true });
    expect((await createTrainingCache(kv).moveHistory(offline, 'squat')).read.state).toBe('failed');
  });

  test('an older page is asked by its cursor and not kept', async () => {
    const kv = memoryKv();
    await createTrainingCache(kv).moveHistory(watching, 'bench_press', 'srv-1');
    expect(asked[0].searchParams.get('before')).toBe('srv-1');
    expect(kv.map.size).toBe(0);
  });

  test('signing out forgets it', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.moveHistory(watching, 'bench_press');
    await cache.forget();
    expect(kv.map.size).toBe(0);
  });
});

test("a history read still on its way when the user signs out keeps nothing: the workouts were the last account's", async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  let answer: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  const slow = createApiClient({
    baseUrl: BASE,
    accessToken: async () => 'tok',
    fetch: async () => {
      await gate;
      return json({ sessions: [{ id: 'srv-1', clientId: 'w1', startedAt: '2026-09-21T17:00:00Z', sets: [] }], records: [] });
    },
  });
  const reading = cache.moveHistory(slow, 'bench_press');
  await cache.forget();
  answer();
  await reading;
  expect(kv.map.size).toBe(0);
});

describe("the user's own moves (K-416, ADR-035)", () => {
  const OWN = [{ id: 'custom:1', clientId: 'c1', name: 'Landmine press', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: true }];
  const AS_MOVE = {
    id: 'custom:1',
    nameKey: '',
    name: 'Landmine press',
    kind: 'COMPOUND',
    muscles: [],
    alternatives: [],
    load: 'EXTERNAL',
    equipment: 'BARBELL',
    unilateral: true,
    setupFields: [],
  };
  const owning = api((path) => (path === '/v1/custom-exercises' ? json(OWN) : json(EXERCISES)));

  test('read as moves like the catalog’s, with their own names; kept for offline', async () => {
    const kv = memoryKv();
    expect(await createTrainingCache(kv).own(owning)).toEqual([AS_MOVE]);
    expect(
      await createTrainingCache(kv).own(
        api(() => 'offline'),
      ),
    ).toEqual([AS_MOVE]);
  });

  test('the kept copy alone, without the server (the plan names own moves with it when the server cannot, K-967)', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    expect(await cache.keptOwn()).toBeNull();
    await cache.saved(OWN[0] as never);
    expect(await cache.keptOwn()).toEqual([AS_MOVE]);
    await kv.setItemAsync('train.own', 'not json');
    expect(await cache.keptOwn()).toBeNull();
  });

  test('a move just saved is kept at once: the next read offline has it, though the read after saving failed', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.own(api(() => json([])));
    await cache.saved(OWN[0] as never);
    await cache.saved(OWN[0] as never); // twice is once
    expect(await cache.own(api(() => 'offline'))).toEqual([AS_MOVE]);
  });

  test('unread and nothing kept: none', async () => {
    expect(await createTrainingCache(memoryKv()).own(api(() => 'offline'))).toEqual([]);
  });

  test('signing out forgets them', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.own(owning);
    await cache.forget();
    expect(kv.map.size).toBe(0);
  });
});

test("an own-moves read still on its way when the user signs out keeps nothing: the names were the last account's", async () => {
  const kv = memoryKv();
  const cache = createTrainingCache(kv);
  let answer: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (answer = resolve));
  const slow = createApiClient({
    baseUrl: BASE,
    accessToken: async () => 'tok',
    fetch: async () => {
      await gate;
      return json([{ id: 'custom:1', clientId: 'c1', name: 'Landmine press', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false }]);
    },
  });
  const reading = cache.own(slow);
  await cache.forget();
  answer();
  await reading;
  expect(kv.map.size).toBe(0);
});

describe('the setup kept on the phone (K-418, ADR-017)', () => {
  test('saved by move, read back; another move has none; signing out forgets it', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.saveSetup('leg_press', { seat_height: '4', foot_position: 'high' });
    await cache.saveSetup('bench_press', { grip_width: 'rings' });
    expect(await cache.setup('leg_press')).toEqual({ seat_height: '4', foot_position: 'high' });
    expect(await createTrainingCache(kv).setup('bench_press')).toEqual({ grip_width: 'rings' });
    expect(await cache.setup('squat')).toEqual({});
    await cache.forget();
    expect(kv.map.size).toBe(0);
  });

  test('a field left empty is not kept', async () => {
    const cache = createTrainingCache(memoryKv());
    await cache.saveSetup('leg_press', { seat_height: '  ', foot_position: ' high ' });
    expect(await cache.setup('leg_press')).toEqual({ foot_position: 'high' });
  });
});

describe('the setup kept on the phone: the edges (K-418 review)', () => {
  test('nothing saved yet: none, not a failure', async () => {
    expect(await createTrainingCache(memoryKv()).setup('leg_press')).toEqual({});
  });

  test('saved again, a field emptied is gone: the save replaces the move\'s setup', async () => {
    const cache = createTrainingCache(memoryKv());
    await cache.saveSetup('leg_press', { seat_height: '4', foot_position: 'high' });
    await cache.saveSetup('leg_press', { seat_height: '4', foot_position: '' });
    expect(await cache.setup('leg_press')).toEqual({ seat_height: '4' });
  });

  test('a kept setup that cannot be read is none, and a save writes over it', async () => {
    const kv = memoryKv();
    kv.map.set('train.setup', '{not json');
    const cache = createTrainingCache(kv);
    expect(await cache.setup('leg_press')).toEqual({});
    await cache.saveSetup('leg_press', { seat_height: '4' });
    expect(await cache.setup('leg_press')).toEqual({ seat_height: '4' });
  });

  test("a save still on its way when the user signs out keeps nothing: the setup was the last account's", async () => {
    const kv = memoryKv();
    let answer: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (answer = resolve));
    const slow = { ...kv, getItemAsync: async (key: string) => (await gate, kv.getItemAsync(key)) };
    const cache = createTrainingCache(slow);
    const saving = cache.saveSetup('leg_press', { seat_height: '4' });
    await cache.forget();
    answer();
    await saving;
    expect(kv.map.size).toBe(0);
  });
});

describe('the program handed on, for the reminders (ADR-037 › 51b)', () => {
  test('read: the program; none on the server: null; offline (a kept copy): nothing new to say', async () => {
    const heard: unknown[] = [];
    const cache = createTrainingCache(memoryKv(), (program) => void heard.push(program));
    const resting = { ...PROGRAM, restUntil: '2026-10-05' };
    await cache.read(api((path) => (path === '/v1/program' ? json(resting) : json(EXERCISES))));
    await cache.read(api((path) => (path === '/v1/program' ? json({ code: 'NOT_FOUND' }, 404) : json(EXERCISES))));
    await cache.read(api(() => 'offline'));
    expect(heard).toEqual([resting, null]);
  });

  test('a read that started for the account that left says nothing', async () => {
    const heard: unknown[] = [];
    const cache = createTrainingCache(memoryKv(), (program) => void heard.push(program));
    const reading = cache.read(online);
    await cache.forget();
    await reading;
    expect(heard).toEqual([]);
  });
});

describe('the sessions of this week and the last (K-1488): the server list, kept on the phone for offline', () => {
  const WORKOUTS = [{ id: 'w1', clientId: 'c1', startedAt: '2026-09-29T07:00:00Z', endedAt: '2026-09-29T08:00:00Z', pausedSeconds: 0, sets: [] }];
  const listing = api((path) => (path === '/v1/workouts' ? json(WORKOUTS) : json({ code: 'X' }, 500)));

  test('asked for the range, the answer kept; offline the copy, saying so', async () => {
    const asked: string[] = [];
    const withQuery = createApiClient({
      baseUrl: BASE,
      accessToken: async () => 'tok',
      fetch: async (request: Request) => {
        asked.push(new URL(request.url).search);
        return json(WORKOUTS);
      },
    });
    const cache = createTrainingCache(memoryKv());
    expect(await cache.recent(withQuery, '2026-09-21', '2026-10-01')).toEqual({ read: { state: 'ready', value: WORKOUTS }, kept: false });
    expect(asked).toEqual(['?from=2026-09-21&to=2026-10-01']);
    expect(await cache.recent(api(() => 'offline'), '2026-09-21', '2026-10-01')).toEqual({ read: { state: 'ready', value: WORKOUTS }, kept: true });
  });

  test('signing out forgets them', async () => {
    const kv = memoryKv();
    const cache = createTrainingCache(kv);
    await cache.recent(listing, '2026-09-21', '2026-10-01');
    await cache.forget();
    expect(kv.map.size).toBe(0);
    expect((await cache.recent(api(() => 'offline'), '2026-09-21', '2026-10-01')).read.state).toBe('failed');
  });
});
