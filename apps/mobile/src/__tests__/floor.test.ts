/**
 * The floor on the phone (K-1563, ADR-284): read and kept in memory, a nod said at once and taken back when it did not arrive, a finish
 * note shared only by a call to share, someone hidden gone with everything of theirs, nothing asked while it is off, nothing left
 * after a sign-out.
 */
import type { components } from '@/api/schema';
import { type EventName } from '@/telemetry/telemetry';
import { setTelemetry } from '@/telemetry/track';
import { createFloor } from '@/wall/floor';
import { wallParams } from '@/wall/params';
import { anotherNote } from '@/wall/sentence';
import { createWall } from '@/wall/wall';

type View = components['schemas']['Floor'];
type Item = components['schemas']['FloorItem'];

const item = (id: string, more: Partial<Item> = {}): Item => ({ id, text: `Line ${id}`, daysAgo: 1, nodded: false, ...more });
const NOTES = [
  { id: 'bar_stays', text: 'Done for today. The bar stays.' },
  { id: 'door', text: 'Pushed the door. It said pull.' },
];
const floorOf = (more: Partial<View> = {}): View => ({ week: [], items: [], whole: true, own: [], notes: NOTES, ...more });

async function setUp(first: View | null, kept: Record<string, string> = {}) {
  const store = new Map(Object.entries(kept));
  const kv = {
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void store.set(key, value),
    removeItemAsync: async (key: string) => void store.delete(key),
  };
  const calls: string[] = [];
  let answer = first;
  let status = 204;
  const bodies: unknown[] = [];
  const filled = (path: string, init?: { params?: { path?: Record<string, string> } }) => path.replace(/\{(\w+)\}/, (_, key: string) => init?.params?.path?.[key] ?? '');
  const api = {
    GET: jest.fn(async (path: string) => {
      calls.push(`GET ${path}`);
      if (path === '/v1/wall') return { data: { lines: [], patterns: [], words: [] } };
      if (answer === null) throw new TypeError('Network request failed');
      return { data: answer };
    }),
    POST: jest.fn(async (path: string, init?: { body?: unknown; params?: { path?: Record<string, string> } }) => {
      calls.push(`POST ${filled(path, init)}`);
      if (init?.body !== undefined) bodies.push(init.body);
      return { data: path === '/v1/wall/note' && status < 300 ? item('new', { mine: 'NOTE', nods: 0 }) : undefined, response: new Response(null, { status }) };
    }),
    DELETE: jest.fn(async (path: string, init?: { params?: { path?: Record<string, string> } }) => {
      calls.push(`DELETE ${filled(path, init)}`);
      return { response: new Response(null, { status }) };
    }),
  };
  let time = new Date(2026, 11, 24, 18, 0, 0).getTime();
  const counted: EventName[] = [];
  setTelemetry({ track: (name: EventName) => void counted.push(name), reportError: () => undefined } as unknown as Parameters<typeof setTelemetry>[0]);
  let ids = 0;
  const newId = () => `id-${++ids}`;
  const wall = await createWall({ api: api as never, kv, now: () => new Date(time), newId });
  const floor = createFloor({ api: api as never, now: () => new Date(time), newId, wall });
  return {
    api, wall, floor, calls, bodies, counted,
    answer: (next: View | null) => void (answer = next),
    status: (next: number) => void (status = next),
    pass: (ms: number) => void (time += ms),
  };
}
/** A request whose answer comes when the test says. */
function held<T>() {
  let give: (value: T) => void = () => undefined;
  let lose: () => void = () => undefined;
  const promise = new Promise<T>((resolve, reject) => {
    give = resolve;
    lose = () => reject(new TypeError('Network request failed'));
  });
  return { promise, give, lose };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
afterEach(() => setTelemetry(null));

test('read, it is what the server said; when the next read fails it stays, and says it could not be read', async () => {
  const world = await setUp(floorOf({ items: [item('a')] }));
  expect(world.floor.current()).toBeNull();
  expect(await world.floor.read()).toBe(true);
  expect(world.floor.current()?.items).toEqual([item('a')]);
  world.answer(null);
  expect(await world.floor.read()).toBe(false);
  expect(world.floor.failed()).toBe(true);
  expect(world.floor.current()?.items).toEqual([item('a')]);
});

test('turned off, the server is asked for nothing', async () => {
  const world = await setUp(floorOf(), { 'wall.on': 'off' });
  await world.floor.freshen();
  expect(await world.floor.read()).toBe(false);
  expect(world.calls).toEqual([]);
});

test('the card on Train asks again only after a while, or when the last read failed', async () => {
  const world = await setUp(null);
  await world.floor.freshen();
  await world.floor.freshen();
  expect(world.calls).toHaveLength(2);
  world.answer(floorOf());
  await world.floor.freshen();
  await world.floor.freshen();
  expect(world.calls).toHaveLength(3);
  world.pass(wallParams.floorReadAgainAfterMinutes * 60_000);
  await world.floor.freshen();
  expect(world.calls).toHaveLength(4);
});

test('a nod is given once and said at once; in the week it is counted with the others', async () => {
  const world = await setUp(floorOf({ week: [item('w', { nods: 3 })], items: [item('a')] }));
  await world.floor.read();
  world.floor.nod('w');
  world.floor.nod('w');
  world.floor.nod('a');
  expect(world.floor.current()?.week[0]).toMatchObject({ nodded: true, nods: 4 });
  expect(world.floor.current()?.items[0]).toEqual(item('a', { nodded: true })); // no count is made up where none is told
  await settle();
  expect(world.calls.filter((call) => call.startsWith('POST'))).toEqual(['POST /v1/wall/lines/w/nod', 'POST /v1/wall/lines/a/nod']);
  expect(world.counted).toEqual(['WALL_NODDED', 'WALL_NODDED']);
});

test('a nod that did not arrive is taken back; there is none at one\'s own', async () => {
  const world = await setUp(floorOf({ week: [item('w', { nods: 3 })], items: [item('m', { mine: 'LINE', nods: 0 })] }));
  await world.floor.read();
  world.status(429);
  world.floor.nod('w');
  world.floor.nod('m');
  await settle();
  expect(world.floor.current()?.week[0]).toMatchObject({ nodded: false, nods: 3 });
  expect(world.calls).not.toContain('POST /v1/wall/lines/m/nod');
  expect(world.counted).toEqual([]);
});

// K1 (ADR-284 Ek 1): the rest of theirs stayed until the floor was read again; now nothing of the old floor shows once the hiding is done.
test('someone hidden: the floor goes at once, and comes back from a read that began after', async () => {
  const world = await setUp(floorOf({ week: [item('theirs-too')], items: [item('theirs'), item('other')] }));
  await world.floor.read();
  const before = held<{ data: View }>();
  const after = held<{ data: View }>();
  world.api.GET.mockImplementation((async (path: string) => (path === '/v1/wall' ? { data: { lines: [], patterns: [], words: [] } } : reads.shift()!.promise)) as never);
  const reads = [before, after];
  void world.floor.read(); // on its way when the person is hidden
  expect(await world.wall.hidePerson('theirs')).toBe('done');
  expect(world.floor.current()).toBeNull();
  before.give({ data: floorOf({ items: [item('theirs-too'), item('other')] }) });
  await settle();
  expect(world.floor.current()).toBeNull();
  after.give({ data: floorOf({ items: [item('other')] }) });
  await settle();
  expect(world.floor.current()?.items).toEqual([item('other')]);
});

test('someone hidden and the floor not readable: the old one is never shown again, and trying again is offered', async () => {
  const world = await setUp(floorOf({ items: [item('theirs'), item('theirs-too')] }));
  await world.floor.read();
  world.answer(null);
  expect(await world.wall.hidePerson('theirs')).toBe('done');
  await settle();
  expect(world.floor.current()).toBeNull();
  expect(world.floor.failed()).toBe(true);
  expect(await world.floor.read()).toBe(false);
  expect(world.floor.current()).toBeNull();
});

test('a nod that fails while the floor is read again is taken back, whether that read comes or not', async () => {
  for (const arrives of [true, false]) {
    const world = await setUp(floorOf({ week: [item('w', { nods: 3 })] }));
    await world.floor.read();
    const nodding = held<never>();
    world.api.POST.mockImplementation((() => nodding.promise) as never);
    world.floor.nod('w');
    if (!arrives) world.answer(null);
    await world.floor.read();
    expect(world.floor.current()?.week[0]).toMatchObject({ nodded: true, nods: 4 }); // still on its way: an answer from before it does not lose it
    nodding.lose();
    await settle();
    expect(world.floor.current()?.week[0]).toMatchObject({ nodded: false, nods: 3 });
  }
});

test('a nod the server already counts is not counted twice', async () => {
  const world = await setUp(floorOf({ week: [item('w', { nods: 3 })] }));
  await world.floor.read();
  world.floor.nod('w');
  await settle();
  world.answer(floorOf({ week: [item('w', { nods: 4, nodded: true })] }));
  await world.floor.read();
  expect(world.floor.current()?.week[0]).toMatchObject({ nodded: true, nods: 4 });
});

test("one's own that fell past the feed's end is there to take down, among those of its days, and only once", async () => {
  const line = item('l', { mine: 'LINE', nods: 0, daysAgo: 3 });
  const note = item('n', { mine: 'NOTE', nods: 1, daysAgo: 0 });
  const world = await setUp(floorOf({ items: [note, item('a', { daysAgo: 2 }), item('b', { daysAgo: 5 })], own: [note, line], whole: false }));
  await world.floor.read();
  expect(world.floor.current()?.items.map((one) => one.id)).toEqual(['n', 'a', 'l', 'b']);
  expect(await world.floor.takeDown(line)).toBe(true);
  expect(world.floor.current()?.items.map((one) => one.id)).toEqual(['n', 'a', 'b']);
});

test('a line that was gone hides nobody, and a request that failed is not said as done', async () => {
  const world = await setUp(floorOf({ items: [item('a')] }));
  await world.floor.read();
  world.status(404);
  expect(await world.wall.hidePerson('a')).toBe('gone');
  world.status(429);
  expect(await world.wall.hidePerson('a')).toBe('failed');
  expect(world.floor.current()?.items).toHaveLength(1);
});

test('a finish note is shared as the id of its sentence and nothing else, and counted once it is up', async () => {
  const world = await setUp(floorOf());
  await world.floor.read();
  expect(world.bodies).toEqual([]);
  expect(await world.floor.share('door')).toBe('door');
  expect(world.bodies).toEqual([{ id: 'id-1', note: 'door' }]);
  expect(world.counted).toEqual(['NOTE_SHARED']);
  world.status(500);
  expect(await world.floor.share('door')).toBeNull();
  expect(world.counted).toEqual(['NOTE_SHARED']);
});

test('a note whose answer was lost is the same note when tried again that day; another sentence, or another day, is another', async () => {
  const world = await setUp(floorOf());
  world.status(500);
  await world.floor.share('door');
  await world.floor.share('door');
  await world.floor.share('bar_stays');
  world.status(204);
  await world.floor.share('bar_stays');
  await world.floor.share('bar_stays'); // answered before: shared again on purpose
  world.status(500);
  await world.floor.share('door');
  world.pass(86_400_000);
  await world.floor.share('door');
  expect(world.bodies.map((body) => (body as { id: string }).id)).toEqual(['id-1', 'id-1', 'id-2', 'id-2', 'id-3', 'id-4', 'id-5']);
});

test("another phone's note that came at the same moment stands: it is the one answered, and nothing is counted as shared", async () => {
  const world = await setUp(floorOf({ items: [item('x', { mine: 'NOTE', nods: 0, daysAgo: 0, text: NOTES[0]!.text })], own: [item('x', { mine: 'NOTE', nods: 0, daysAgo: 0, text: NOTES[0]!.text })] }));
  world.status(409);
  expect(await world.floor.share('door')).toBe('bar_stays');
  expect(world.counted).toEqual([]);
  world.answer(null);
  expect(await world.floor.share('door')).toBeNull(); // what stands is not known: not said
});

test("one's own is taken down by what it is, and stays when the server could not be told", async () => {
  const note = item('n', { mine: 'NOTE', nods: 2 });
  const line = item('l', { mine: 'LINE', nods: 0 });
  const world = await setUp(floorOf({ items: [note, line] }));
  await world.floor.read();
  world.status(500);
  expect(await world.floor.takeDown(note)).toBe(false);
  expect(world.floor.current()?.items).toHaveLength(2);
  world.status(204);
  expect(await world.floor.takeDown(note)).toBe(true);
  expect(await world.floor.takeDown(line)).toBe(true);
  // K1 (ADR-284 Ek 1): by its id, so a line left since from another phone stands.
  expect(world.calls.filter((call) => call.startsWith('DELETE')).slice(-2)).toEqual(['DELETE /v1/wall/notes/n', 'DELETE /v1/wall/lines/l']);
  expect(world.floor.current()?.items).toEqual([]);
});

test('after a sign-out nothing of it is left, nor of an answer still on its way', async () => {
  const world = await setUp(floorOf({ items: [item('a')] }));
  await world.floor.read();
  const late = world.floor.read();
  world.floor.forget();
  await late;
  expect(world.floor.current()).toBeNull();
});

test('Another deals a different sentence', () => {
  expect(anotherNote(NOTES, 'door', () => 0).id).toBe('bar_stays');
  expect(anotherNote([NOTES[0]!], 'bar_stays', () => 0).id).toBe('bar_stays');
});
