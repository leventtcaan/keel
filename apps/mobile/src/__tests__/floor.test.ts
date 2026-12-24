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
  const wall = await createWall({ api: api as never, kv, now: () => new Date(time), newId: () => 'new-id' });
  const floor = createFloor({ api: api as never, now: () => new Date(time), newId: () => 'new-id', wall });
  return {
    wall, floor, calls, bodies, counted,
    answer: (next: View | null) => void (answer = next),
    status: (next: number) => void (status = next),
    pass: (ms: number) => void (time += ms),
  };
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

test('someone hidden is gone with everything of theirs, which only the server can tell', async () => {
  const world = await setUp(floorOf({ week: [item('theirs-too')], items: [item('theirs'), item('other')] }));
  await world.floor.read();
  world.answer(floorOf({ items: [item('other')] }));
  expect(await world.wall.hidePerson('theirs')).toBe('done');
  expect(world.calls).toContain('POST /v1/wall/lines/theirs/hide-person');
  expect(world.floor.current()).toEqual(floorOf({ items: [item('other')] }));
});

test('someone hidden and the floor not readable: nothing is shown rather than something of theirs', async () => {
  const world = await setUp(floorOf({ items: [item('theirs'), item('theirs-too')] }));
  await world.floor.read();
  world.answer(null);
  expect(await world.wall.hidePerson('theirs')).toBe('done');
  expect(world.floor.current()).toBeNull();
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
  expect(await world.floor.share('door')).toBe(true);
  expect(world.bodies).toEqual([{ id: 'new-id', note: 'door' }]);
  expect(world.counted).toEqual(['NOTE_SHARED']);
  world.status(500);
  expect(await world.floor.share('door')).toBe(false);
  expect(world.counted).toEqual(['NOTE_SHARED']);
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
  expect(world.calls.slice(-2)).toEqual(['DELETE /v1/wall/notes/n', 'DELETE /v1/wall/line']);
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
