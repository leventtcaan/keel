/**
 * The wall on the phone (K-1551, K-1552, ADR-282): a rest shows one line another member left, each line once, a handful a workout;
 * nothing without lines, offline or turned off; a nod once; one's own line and what it got.
 */
import type { components } from '@/api/schema';
import { type EventName } from '@/telemetry/telemetry';
import { setTelemetry } from '@/telemetry/track';
import { wallParams } from '@/wall/params';
import { another, sentence, withPattern } from '@/wall/sentence';
import { createWall } from '@/wall/wall';

type Wall = components['schemas']['Wall'];
const DAY = 86_400_000;
const PATTERNS = [
  { id: 'score', text: 'Me: 0. {Word}: 1.', takesWord: true },
  { id: 'it_was', text: 'It was {word}.', takesWord: true },
  { id: 'alone', text: "Came alone. Turns out I'm not.", takesWord: false },
];
const WORDS = [
  { id: 'monday', text: 'Monday' },
  { id: 'pigeon', text: 'the pigeon' },
];
const line = (id: string, nodded = false) => ({ id, text: `Line ${id}`, daysAgo: 2, nodded });
const OWN = { id: 'mine', text: 'It was Monday.', pattern: 'it_was', word: 'monday', nods: 4, newNods: 0 };

function setUp({ answer, kept = {} }: { answer?: Partial<Wall> | null; kept?: Record<string, string> } = {}) {
  const store = new Map(Object.entries(kept));
  const kv = {
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void store.set(key, value),
    removeItemAsync: async (key: string) => void store.delete(key),
  };
  const calls: string[] = [];
  let body: Partial<Wall> | null = answer === undefined ? {} : answer;
  let refuse = false;
  const api = {
    GET: jest.fn(async (path: string) => {
      calls.push(`GET ${path}`);
      if (body === null) throw new TypeError('Network request failed');
      return { data: { lines: [], patterns: PATTERNS, words: WORDS, ...body } };
    }),
    POST: jest.fn(async (path: string, init?: { body?: { pattern: string; word?: string }; params?: { path: { lineId: string } } }) => {
      calls.push(`POST ${path.replace('{lineId}', init?.params?.path.lineId ?? '')}`);
      if (refuse) return { data: undefined, response: new Response(null, { status: 429 }) };
      return { data: path === '/v1/wall/line' ? { ...OWN, pattern: init?.body?.pattern, word: init?.body?.word, nods: 0 } : undefined, response: new Response(null, { status: 204 }) };
    }),
    DELETE: jest.fn(async (path: string, init?: { params?: { path: { lineId: string } } }) => {
      calls.push(`DELETE ${path.replace('{lineId}', init?.params?.path.lineId ?? '')}`);
      return { response: new Response(null, { status: 204 }) };
    }),
  };
  let time = new Date(2026, 11, 24, 18, 0, 0).getTime();
  const counted: EventName[] = [];
  setTelemetry({ track: (name: EventName) => void counted.push(name), reportError: () => undefined } as unknown as Parameters<typeof setTelemetry>[0]);
  const make = () => createWall({ api: api as never, kv, now: () => new Date(time), newId: () => 'new-id' });
  return {
    make, store, calls, counted, api,
    set: (next: Partial<Wall> | null) => void (body = next),
    refuse: () => void (refuse = true),
    pass: (ms: number) => void (time += ms),
  };
}
afterEach(() => setTelemetry(null));

test('each rest shows another line, once, and it goes with the rest', async () => {
  const world = setUp({ answer: { lines: [line('a'), line('b')] } });
  const wall = await world.make();
  await wall.open();
  expect(wall.current()).toBeNull();
  wall.rest(1000);
  expect(wall.current()).toEqual({ kind: 'line', ...line('a') });
  wall.rest(1000); // drawn again: the same rest, the same line
  expect(wall.current()).toMatchObject({ id: 'a' });
  wall.rest(null);
  expect(wall.current()).toBeNull();
  wall.rest(2000);
  expect(wall.current()).toMatchObject({ id: 'b' });
  wall.rest(3000);
  expect(wall.current()).toBeNull(); // none left: the rest as it was
  expect(world.counted).toEqual(['WALL_LINE_SHOWN']); // a workout, not a line
});

test('the lines are asked for once a workout, never by a rest', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  wall.rest(2);
  expect(world.calls).toEqual(['GET /v1/wall']);
});

test('a workout shows a handful at most; the next workout goes on with the others', async () => {
  const many = Array.from({ length: wallParams.linesPerWorkout + 1 }, (_, i) => line(`l${i}`));
  const world = setUp({ answer: { lines: many } });
  const wall = await world.make();
  await wall.open();
  for (let rest = 1; rest <= wallParams.linesPerWorkout; rest++) {
    wall.rest(rest);
    expect(wall.current()).not.toBeNull();
  }
  wall.rest(100);
  expect(wall.current()).toBeNull();
  await wall.open();
  wall.rest(200);
  expect(wall.current()).toMatchObject({ id: `l${wallParams.linesPerWorkout}` });
});

test('a line shown is not shown again for two weeks, over a restart too', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const first = await world.make();
  await first.open();
  first.rest(1);
  world.pass((wallParams.againAfterDays - 1) * DAY);
  const again = await world.make();
  await again.open();
  again.rest(2);
  expect(again.current()).toBeNull();
  world.pass(2 * DAY);
  again.rest(3);
  expect(again.current()).toMatchObject({ id: 'a' });
});

test('a line already nodded at is not shown', async () => {
  const wall = await setUp({ answer: { lines: [line('a', true)] } }).make();
  await wall.open();
  wall.rest(1);
  expect(wall.current()).toBeNull();
});

test('offline the rest is the rest it was; lines that arrive during it are shown in it', async () => {
  const world = setUp({ answer: null });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  expect(wall.current()).toBeNull();
  world.set({ lines: [line('a')] });
  await wall.open();
  expect(wall.current()).toMatchObject({ id: 'a' });
});

test('a nod is given once and said to the server', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  wall.nod('a');
  wall.nod('a');
  await Promise.resolve();
  expect(wall.current()).toMatchObject({ id: 'a', nodded: true });
  expect(world.calls).toEqual(['GET /v1/wall', 'POST /v1/wall/lines/a/nod']);
  expect(world.counted).toEqual(['WALL_LINE_SHOWN', 'WALL_NODDED']);
});

test('a nod that never reached the server is taken back and not counted', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  world.refuse();
  wall.nod('a');
  expect(wall.current()).toMatchObject({ nodded: true });
  await new Promise(process.nextTick);
  expect(wall.current()).toMatchObject({ id: 'a', nodded: false });
  expect(world.counted).toEqual(['WALL_LINE_SHOWN']);
});

test('lines read for an earlier workout are not shown when this one is offline: one may be gone from the wall', async () => {
  const world = setUp({ answer: { lines: [line('a'), line('b')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  world.set(null);
  await wall.open();
  wall.rest(2);
  expect(wall.current()).toBeNull();
});

test("a line left as the account signed out is not the next person's", async () => {
  const world = setUp();
  const wall = await world.make();
  await wall.load();
  const leaving = wall.leave('it_was', 'monday');
  await wall.forget();
  expect(await leaving).toBe(false);
  await wall.load();
  expect(wall.own()).toBeNull();
});

// K1 (ADR-284 #6): what is hidden is the person who left the line, so it goes once the server did it, and the lines are read again.
test('someone hidden: their line goes, and no line read before is shown until they are read again without theirs', async () => {
  const world = setUp({ answer: { lines: [line('a'), line('theirs-too')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  world.set({ lines: [line('other')] });
  const hiding = wall.hidePerson('a');
  await expect(hiding).resolves.toBe('done');
  expect(wall.current()).toBeNull();
  expect(world.calls).toEqual(['GET /v1/wall', 'POST /v1/wall/lines/a/hide-person', 'GET /v1/wall']);
  await new Promise((resolve) => setImmediate(resolve));
  wall.rest(2);
  expect(wall.current()).toMatchObject({ id: 'other' });
});

test('someone hidden and the lines not readable again: the rests go on without one', async () => {
  const world = setUp({ answer: { lines: [line('a'), line('theirs-too')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  world.set(null);
  await wall.hidePerson('a');
  await new Promise((resolve) => setImmediate(resolve));
  wall.rest(2);
  expect(wall.current()).toBeNull();
});

test("the nods one's line got are said once, on the first rest", async () => {
  const world = setUp({ answer: { lines: [line('a')], own: { ...OWN, newNods: 3 } } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  expect(wall.current()).toEqual({ kind: 'nods', count: 3, text: 'It was Monday.' });
  expect(world.calls).toContain('POST /v1/wall/line/nods-seen');
  wall.rest(2);
  expect(wall.current()).toMatchObject({ kind: 'line', id: 'a' });
});

test('an empty wall asks for its first line once in two weeks, and never of someone who left one', async () => {
  const world = setUp({ answer: { lines: [] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  expect(wall.current()).toEqual({ kind: 'first' });
  wall.rest(2);
  expect(wall.current()).toBeNull();
  await wall.open();
  wall.rest(3);
  expect(wall.current()).toBeNull();
  const owner = await setUp({ answer: { lines: [], own: OWN } }).make();
  await owner.open();
  owner.rest(1);
  expect(owner.current()).toBeNull();
});

test("one's line is left by its ids; refused, nothing changed", async () => {
  const world = setUp();
  const wall = await world.make();
  await wall.load();
  expect(await wall.leave('it_was', 'pigeon')).toBe(true);
  expect(world.api.POST).toHaveBeenCalledWith('/v1/wall/line', { body: { id: 'new-id', pattern: 'it_was', word: 'pigeon' } });
  expect(wall.own()).toMatchObject({ pattern: 'it_was', word: 'pigeon' });
  expect(world.counted).toEqual(['WALL_LINE_LEFT']);
  expect(await wall.takeDown()).toBe(true);
  expect(wall.own()).toBeNull();
  world.refuse();
  expect(await wall.leave('alone', undefined)).toBe(false);
  expect(wall.own()).toBeNull();
});

test('left during a rest, the rest shows it is up; the next rest shows another line again', async () => {
  const world = setUp({ answer: { lines: [line('a'), line('b')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  await wall.leave('it_was', 'monday');
  expect(wall.current()).toEqual({ kind: 'left', text: 'It was Monday.' });
  wall.rest(2);
  expect(wall.current()).toMatchObject({ kind: 'line', id: 'b' });
});

test('turned off, no line is read or shown, and it stays off', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  await wall.set(false);
  expect(wall.current()).toBeNull();
  const next = await world.make();
  expect(next.isOn()).toBe(false);
  world.calls.length = 0;
  await next.open();
  next.rest(2);
  expect(next.current()).toBeNull();
  expect(world.calls).toEqual([]);
});

test('sign-out forgets the switch, the lines shown and the lines read', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  await wall.set(false);
  await wall.forget();
  expect(world.store.size).toBe(0);
  expect(wall.isOn()).toBe(true);
  expect(wall.choices()).toBeNull();
});

// K-1556: Settings offers to take a line down while the wall is off, when nothing may be read: the phone keeps that one is up.
describe('whether a line of ours is up is kept on the phone', () => {
  test('read or left it is known, over a restart and with the wall off; taken down it is not', async () => {
    const world = setUp({ answer: { own: OWN } });
    const wall = await world.make();
    expect(wall.lineUp()).toBe(false);
    await wall.open();
    expect(wall.lineUp()).toBe(true);
    await wall.set(false);
    const next = await world.make();
    expect(next.lineUp()).toBe(true);
    world.calls.length = 0;
    expect(await next.takeDown()).toBe(true);
    expect(world.calls).toEqual(['DELETE /v1/wall/line']); // off, nothing is read
    expect(next.lineUp()).toBe(false);
    expect((await world.make()).lineUp()).toBe(false);
    await next.leave('it_was', 'monday');
    expect((await world.make()).lineUp()).toBe(true);
  });
  test('a read without one forgets it (taken down on another phone); offline and refused change nothing', async () => {
    const world = setUp({ answer: null, kept: { 'wall.own': 'up' } });
    const wall = await world.make();
    await wall.open();
    expect(wall.lineUp()).toBe(true);
    world.set({});
    await wall.open();
    expect(wall.lineUp()).toBe(false);
    world.refuse();
    expect(await wall.leave('it_was', 'monday')).toBe(false);
    expect(wall.lineUp()).toBe(false);
  });
  test('sign-out forgets it', async () => {
    const world = setUp({ kept: { 'wall.own': 'up' } });
    const wall = await world.make();
    await wall.forget();
    expect(wall.lineUp()).toBe(false);
    expect(world.store.has('wall.own')).toBe(false);
  });
});

test('a broken record of what was shown is an empty one', async () => {
  const wall = await setUp({ answer: { lines: [line('a')] }, kept: { 'wall.shown': '{oops' } }).make();
  await wall.open();
  wall.rest(1);
  expect(wall.current()).toMatchObject({ id: 'a' });
});

describe("one's own sentence", () => {
  const choices = { patterns: PATTERNS, words: WORDS };
  test('the word stands in its place, with a capital where the sentence starts with it', () => {
    expect(sentence(PATTERNS[0]!, WORDS[1])).toBe('Me: 0. The pigeon: 1.');
    expect(sentence(PATTERNS[1]!, WORDS[1])).toBe('It was the pigeon.');
    expect(sentence(PATTERNS[1]!, undefined)).toBe('It was …');
    expect(sentence(PATTERNS[2]!, undefined)).toBe("Came alone. Turns out I'm not.");
  });
  test('a sentence picked keeps the word chosen, or is dealt one: never half made', () => {
    expect(withPattern(choices, { pattern: 'score', word: 'pigeon' }, 'it_was')).toEqual({ pattern: 'it_was', word: 'pigeon' });
    expect(withPattern(choices, { pattern: 'alone', word: undefined }, 'it_was', () => 0)).toEqual({ pattern: 'it_was', word: 'monday' });
    expect(withPattern(choices, { pattern: 'score', word: 'pigeon' }, 'alone')).toEqual({ pattern: 'alone', word: undefined });
  });
  test('another is whole and never the sentence showing', () => {
    for (let i = 0; i < 20; i++) {
      const next = another(choices, { pattern: 'score', word: 'monday' }, () => i / 20)!;
      expect(next.pattern).not.toBe('score');
      expect(next.word !== undefined).toBe(next.pattern === 'it_was');
      if (next.word !== undefined) expect(next.word).toBe('pigeon');
    }
  });
});

// ADR-284 Ek 1 (K-1566).
test("one's line is taken down by its id, and one left since from another phone is known after", async () => {
  const world = setUp({ answer: { own: OWN } });
  const wall = await world.make();
  await wall.load();
  world.set({ own: { ...OWN, id: 'since' } });
  expect(await wall.takeDown()).toBe(true);
  expect(world.calls).toContain('DELETE /v1/wall/lines/mine');
  await new Promise((resolve) => setImmediate(resolve));
  expect(wall.own()?.id).toBe('since');
  expect(wall.lineUp()).toBe(true);
});

test('turned off, whichever line is up is taken down', async () => {
  const world = setUp({ answer: { own: OWN } });
  const wall = await world.make();
  await wall.load();
  await wall.set(false);
  expect(await wall.takeDown()).toBe(true);
  expect(world.calls).toContain('DELETE /v1/wall/line');
});

test('a line whose answer was lost is the same line when tried again', async () => {
  const world = setUp();
  let ids = 0;
  const wall = await createWall({ api: world.api as never, kv: { getItemAsync: async () => null, setItemAsync: async () => undefined, removeItemAsync: async () => undefined }, now: () => new Date(), newId: () => `id-${++ids}` });
  world.api.POST.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await wall.leave('it_was', 'monday')).toBe(false);
  expect(await wall.leave('it_was', 'monday')).toBe(true);
  expect(await wall.leave('it_was', 'monday')).toBe(true);
  const sent = world.api.POST.mock.calls.map(([, init]) => (init?.body as unknown as { id: string }).id);
  expect(sent).toEqual(['id-1', 'id-1', 'id-2']);
});

test('an answer on its way when someone is hidden does not bring theirs back', async () => {
  const world = setUp({ answer: { lines: [line('a')] } });
  const wall = await world.make();
  await wall.open();
  wall.rest(1);
  let give: (value: unknown) => void = () => undefined;
  world.api.GET.mockImplementationOnce((() => new Promise((resolve) => (give = resolve))) as never);
  void wall.load();
  world.set(null);
  await wall.hidePerson('a');
  give({ data: { lines: [line('theirs-too')], patterns: PATTERNS, words: WORDS } });
  await new Promise((resolve) => setImmediate(resolve));
  wall.rest(2);
  expect(wall.current()).toBeNull();
});
