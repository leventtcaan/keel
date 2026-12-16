/**
 * The phone's first-party counting (ADR-230 #10): the queue's bounds, what is sent and when, what is kept and what is deleted
 * by the server's answer, the switch, sign-out, and a fatal error written to its file before the app dies. Real SQL
 * (node:sqlite) and a fake server: nothing touches a network.
 */
import { createApiClient } from '@/api/client';
import { telemetryParams } from '@/telemetry/params';
import { openTelemetryQueue } from '@/telemetry/queue';
import { type EventName, type FatalFile, createTelemetry } from '@/telemetry/telemetry';
import { type RejectionTrackerHost, installGlobalErrorHandler, installRejectionTracker, resetErrorHandlerForTests } from '@/telemetry/errorHandler';
import { appBuild, deviceModel } from '@/telemetry/deviceBuild';

import { nodeSqlite } from './support/nodeSqlite';

const BASE = 'https://api.example.test';
const DAY = 24 * 60 * 60 * 1000;

function memoryKv() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
}

function memoryFile(): FatalFile & { text: string | null } {
  const file = {
    text: null as string | null,
    write: (text: string) => void (file.text = text),
    read: () => file.text,
    clear: () => void (file.text = null),
  };
  return file;
}

/** Answers each POST with the next status in `statuses` (the last repeats); `throws` makes it a network error. */
function fakeServer(statuses: number[] = [204]) {
  const posts: { path: string; body: { appVersion: string; osVersion: string; events?: { name: string }[]; errors?: { name: string; fatal: boolean }[] } }[] = [];
  let calls = 0;
  let offline = false;
  const fetch = async (request: Request) => {
    if (offline) throw new TypeError('Network request failed');
    posts.push({ path: new URL(request.url).pathname, body: JSON.parse(await request.text()) });
    const status = statuses[Math.min(calls++, statuses.length - 1)];
    return new Response(status === 204 ? null : JSON.stringify({ code: 'X' }), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { fetch, posts, goOffline: () => (offline = true), goOnline: () => (offline = false) };
}

async function setup({ signedIn = true, statuses, build = { appVersion: '1.0.2', osVersion: '26.1' } as { appVersion: string; osVersion: string } | null, kv = memoryKv(), file = memoryFile() }: { signedIn?: boolean; statuses?: number[]; build?: { appVersion: string; osVersion: string } | null; kv?: ReturnType<typeof memoryKv>; file?: ReturnType<typeof memoryFile> } = {}) {
  const server = fakeServer(statuses);
  const api = createApiClient({ baseUrl: BASE, accessToken: async () => 'token', fetch: server.fetch });
  const state = { signedIn, now: new Date('2026-12-01T10:00:00Z'), screen: '/(tabs)/food' as string | null };
  const report = jest.fn();
  const db = nodeSqlite();
  const telemetry = await createTelemetry({ db, kv, api, signedIn: async () => state.signedIn, build: () => build, fatalFile: file, screen: () => state.screen, report, now: () => state.now });
  /** Lets the fire-and-forget writes and flushes the service starts finish. */
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { telemetry, server, state, report, kv, file, db, settle };
}

describe('the queue', () => {
  test('keeps at most the limit, the oldest dropped first', async () => {
    const queue = await openTelemetryQueue(nodeSqlite(), { maxRows: 500, maxAgeDays: 30 });
    for (let i = 0; i < 510; i++) await queue.add('event', { n: i });
    expect(await queue.count()).toBe(500);
    const first = await queue.take('event', 1);
    expect(first[0].body).toEqual({ n: 10 });
  });

  test('a row older than the age is deleted unsent', async () => {
    let now = new Date('2026-12-01T10:00:00Z');
    const queue = await openTelemetryQueue(nodeSqlite(), { maxRows: 500, maxAgeDays: 30, now: () => now });
    await queue.add('event', { n: 1 });
    now = new Date(now.getTime() + 29 * DAY);
    await queue.add('event', { n: 2 });
    expect(await queue.count()).toBe(2);
    now = new Date(now.getTime() + 2 * DAY); // the first is now 31 days old
    expect((await queue.take('event', 10)).map((row) => row.body)).toEqual([{ n: 2 }]);
    expect(await queue.count()).toBe(1);
  });

  test('events and errors are taken apart, in the order they came', async () => {
    const queue = await openTelemetryQueue(nodeSqlite(), { maxRows: 500, maxAgeDays: 30 });
    await queue.add('event', { n: 1 });
    await queue.add('error', { e: 1 });
    await queue.add('event', { n: 2 });
    expect((await queue.take('event', 10)).map((row) => row.body)).toEqual([{ n: 1 }, { n: 2 }]);
    expect((await queue.take('error', 10)).map((row) => row.body)).toEqual([{ e: 1 }]);
  });

  test('its limits are the parameter file\'s', () => {
    expect(telemetryParams).toMatchObject({ maxRows: 500, maxAgeDays: 30, flushThreshold: 20, eventsPerPost: 100, errorsPerPost: 20, maxFrames: 10 });
  });
});

describe('sending', () => {
  test('a flush sends the events with the app and iOS version, then deletes them on a 204', async () => {
    const { telemetry, server, settle } = await setup();
    telemetry.track('APP_OPENED');
    telemetry.track('PAYWALL_VIEWED', { source: 'SETTINGS' });
    await settle();
    expect(server.posts).toHaveLength(0); // fewer than 20: waits for a trigger
    await telemetry.flush();
    expect(server.posts).toHaveLength(1);
    expect(server.posts[0].path).toBe('/v1/telemetry/events');
    expect(server.posts[0].body).toMatchObject({ appVersion: '1.0.2', osVersion: '26.1' });
    expect(server.posts[0].body.events).toEqual([expect.objectContaining({ name: 'APP_OPENED' }), expect.objectContaining({ name: 'PAYWALL_VIEWED', source: 'SETTINGS' })]);
    expect(await telemetry.queued()).toBe(0);
  });

  test('twenty rows waiting start a flush by themselves', async () => {
    const { telemetry, server, settle } = await setup();
    for (let i = 0; i < 20; i++) telemetry.track('WEIGH_IN_LOGGED');
    await settle();
    expect(server.posts.length).toBeGreaterThanOrEqual(1);
    expect(await telemetry.queued()).toBe(0);
  });

  test('batches: 100 events and 20 errors a POST', async () => {
    const { telemetry, server, state, settle } = await setup({ signedIn: false });
    for (let i = 0; i < 230; i++) telemetry.track('MEAL_LOGGED', { source: 'SEARCH' });
    for (let i = 0; i < 45; i++) telemetry.reportError(new Error(`bad ${i}`));
    await settle();
    expect(server.posts).toHaveLength(0);
    state.signedIn = true;
    await telemetry.flush();
    expect(server.posts.map((post) => [post.path, (post.body.events ?? post.body.errors ?? []).length])).toEqual([
      ['/v1/telemetry/events', 100],
      ['/v1/telemetry/events', 100],
      ['/v1/telemetry/events', 30],
      ['/v1/telemetry/errors', 20],
      ['/v1/telemetry/errors', 20],
      ['/v1/telemetry/errors', 5],
    ]);
    expect(await telemetry.queued()).toBe(0);
  });

  test('events counted before sign-in stay queued and go after it', async () => {
    const { telemetry, server, state, settle } = await setup({ signedIn: false });
    telemetry.track('ONBOARDING_STEP', { step: 'WELCOME' });
    await settle();
    await telemetry.flush();
    expect(server.posts).toHaveLength(0);
    expect(await telemetry.queued()).toBe(1);
    state.signedIn = true;
    await telemetry.flush();
    expect(server.posts[0].body.events).toEqual([expect.objectContaining({ name: 'ONBOARDING_STEP', step: 'WELCOME' })]);
    expect(await telemetry.queued()).toBe(0);
  });

  test.each([[204], [200], [400]])('a %i answer deletes the rows (a 400 can never be accepted)', async (status) => {
    const { telemetry, server, settle } = await setup({ statuses: [status] });
    telemetry.track('APP_OPENED');
    await settle();
    await telemetry.flush();
    expect(server.posts).toHaveLength(1);
    expect(await telemetry.queued()).toBe(0);
  });

  test.each([[429], [500], [503], [401]])('a %i answer keeps the rows for later', async (status) => {
    const { telemetry, server, settle } = await setup({ statuses: [status, 204] });
    telemetry.track('APP_OPENED');
    await settle();
    await telemetry.flush();
    expect(await telemetry.queued()).toBe(1);
    await telemetry.flush(); // the next answer is 204
    expect(server.posts).toHaveLength(2);
    expect(await telemetry.queued()).toBe(0);
  });

  test('no connection keeps the rows, and nothing is thrown', async () => {
    const { telemetry, server, settle } = await setup();
    telemetry.track('APP_OPENED');
    await settle();
    server.goOffline();
    await expect(telemetry.flush()).resolves.toBeUndefined();
    expect(await telemetry.queued()).toBe(1);
    server.goOnline();
    await telemetry.flush();
    expect(await telemetry.queued()).toBe(0);
  });

  test('a build the contract cannot take sends nothing and keeps the rows', async () => {
    const { telemetry, server, settle } = await setup({ build: null });
    telemetry.track('APP_OPENED');
    await settle();
    await telemetry.flush();
    expect(server.posts).toHaveLength(0);
    expect(await telemetry.queued()).toBe(1);
  });

  test('two flushes at once send the rows once', async () => {
    const { telemetry, server, settle } = await setup();
    telemetry.track('APP_OPENED');
    await settle();
    await Promise.all([telemetry.flush(), telemetry.flush()]);
    expect(server.posts).toHaveLength(1);
  });
});

describe('the switch', () => {
  test('on by default; off clears the queue and blocks everything after, and it is remembered', async () => {
    const kv = memoryKv();
    const { telemetry, server, settle } = await setup({ kv, signedIn: false });
    expect(telemetry.sharing.current()).toBe(true);
    telemetry.track('APP_OPENED');
    telemetry.reportError(new Error('x'));
    await settle();
    expect(await telemetry.queued()).toBe(2);
    await telemetry.sharing.set(false);
    expect(await telemetry.queued()).toBe(0);
    telemetry.track('APP_OPENED');
    telemetry.reportError(new Error('x'), { fatal: true });
    await settle();
    expect(await telemetry.queued()).toBe(0);
    await telemetry.flush();
    expect(server.posts).toHaveLength(0);
    // remembered by the next start
    const again = await setup({ kv });
    expect(again.telemetry.sharing.current()).toBe(false);
  });

  test('turned on again, it counts again; listeners hear each change', async () => {
    const { telemetry, settle } = await setup({ signedIn: false });
    const heard = jest.fn();
    telemetry.sharing.subscribe(heard);
    await telemetry.sharing.set(false);
    await telemetry.sharing.set(true);
    expect(heard).toHaveBeenCalledTimes(2);
    telemetry.track('APP_OPENED');
    await settle();
    expect(await telemetry.queued()).toBe(1);
  });

  test('off, a fatal error left in the file is not sent either', async () => {
    const { telemetry, file } = await setup();
    file.write('{"at":"2026-12-01T10:00:00.000Z","fatal":true,"name":"X","message":"","frames":[]}');
    await telemetry.sharing.set(false);
    expect(file.text).toBeNull();
  });
});

describe('sign-out', () => {
  test('forgets what waited: the account that left owned it', async () => {
    const { telemetry, settle, file } = await setup({ signedIn: false });
    telemetry.track('APP_OPENED');
    telemetry.reportError(new Error('x'), { fatal: true });
    await settle();
    await telemetry.forget();
    expect(await telemetry.queued()).toBe(0);
    expect(file.text).toBeNull();
  });

  test('and the choice goes with it: the next person starts on the default, on', async () => {
    const { telemetry, kv } = await setup();
    await telemetry.sharing.set(false);
    await telemetry.forget();
    expect(telemetry.sharing.current()).toBe(true);
    expect(kv.items.has('telemetry.share')).toBe(false);
  });
});

describe('errors', () => {
  test('are cleaned on the phone, with the screen they happened on', async () => {
    const { telemetry, server, settle } = await setup();
    telemetry.reportError(new Error('Could not find "oat milk" at 3 am'));
    await settle();
    await telemetry.flush();
    expect(server.posts[0].path).toBe('/v1/telemetry/errors');
    expect(server.posts[0].body.errors?.[0]).toMatchObject({ fatal: false, name: 'Error', message: 'Could not … at # …', screen: '/(tabs)/food' });
  });

  test('a fatal error is written to its file at once, before anything asynchronous', async () => {
    const { telemetry, file } = await setup();
    telemetry.reportError(new Error('boom 9'), { fatal: true });
    // no await: the app may be gone now
    expect(JSON.parse(file.text ?? 'null')).toMatchObject({ fatal: true, message: '… #' });
  });

  test('a fatal error whose queue write finished leaves no file behind', async () => {
    const { telemetry, file, settle } = await setup({ signedIn: false });
    telemetry.reportError(new Error('boom'), { fatal: true });
    await settle();
    expect(file.text).toBeNull();
    expect(await telemetry.queued()).toBe(1);
  });

  test('at the next start the file is read into the queue and removed', async () => {
    const file = memoryFile();
    file.write(JSON.stringify({ at: '2026-12-01T09:00:00.000Z', fatal: true, name: 'TypeError', message: 'x is #', frames: ['at a (main.jsbundle:1:2)'], screen: '/workout' }));
    const { telemetry, server, settle } = await setup({ file });
    await telemetry.recoverFatal();
    expect(file.text).toBeNull();
    expect(await telemetry.queued()).toBe(1);
    await settle();
    await telemetry.flush();
    expect(server.posts[0].body.errors).toEqual([expect.objectContaining({ fatal: true, name: 'TypeError', screen: '/workout' })]);
  });

  test('a file that is not a report is removed and costs nothing', async () => {
    const file = memoryFile();
    file.write('not json');
    const { telemetry, report } = await setup({ file });
    await telemetry.recoverFatal();
    expect(file.text).toBeNull();
    expect(await telemetry.queued()).toBe(0);
    expect(report).toHaveBeenCalled();
  });
});

describe('the global handler', () => {
  afterEach(() => resetErrorHandlerForTests());

  test('reports, then calls the handler that was there; installed once', () => {
    let handler: (error: unknown, fatal?: boolean) => void = () => {};
    const previous = jest.fn();
    const utils = { getGlobalHandler: () => handler, setGlobalHandler: (next: typeof handler) => void (handler = next) };
    handler = previous;
    const report = jest.fn();
    expect(installGlobalErrorHandler(utils, report)).toBe(true);
    expect(installGlobalErrorHandler(utils, report)).toBe(false);
    const error = new Error('x');
    handler(error, true);
    expect(report).toHaveBeenCalledWith(error, true);
    expect(previous).toHaveBeenCalledWith(error, true);
    handler(error);
    expect(report).toHaveBeenLastCalledWith(error, false);
  });

  test('a failing report never hides the error from the old handler', () => {
    const previous = jest.fn();
    let handler: (error: unknown, fatal?: boolean) => void = previous;
    installGlobalErrorHandler({ getGlobalHandler: () => handler, setGlobalHandler: (next) => void (handler = next) }, () => {
      throw new Error('report broke');
    });
    handler(new Error('x'), true);
    expect(previous).toHaveBeenCalledTimes(1);
  });

  test('a promise nobody caught is reported in a release build, once installed, and a failing report throws nothing', () => {
    let options: Parameters<NonNullable<RejectionTrackerHost['enablePromiseRejectionTracker']>>[0] | undefined;
    const host: RejectionTrackerHost = { enablePromiseRejectionTracker: (given) => void (options = given) };
    const report = jest.fn();
    expect(installRejectionTracker(host, false, report)).toBe(true);
    expect(installRejectionTracker(host, false, report)).toBe(false);
    expect(options?.allRejections).toBe(true);
    const error = new TypeError('x');
    options?.onUnhandled(1, error);
    expect(report).toHaveBeenCalledWith(error);
    resetErrorHandlerForTests();
    installRejectionTracker(host, false, () => {
      throw new Error('report broke');
    });
    expect(() => options?.onUnhandled(2, error)).not.toThrow();
  });

  test("development keeps React Native's own tracker, and without Hermes nothing is installed", () => {
    const enable = jest.fn();
    expect(installRejectionTracker({ enablePromiseRejectionTracker: enable }, true, jest.fn())).toBe(false);
    expect(installRejectionTracker(undefined, false, jest.fn())).toBe(false);
    expect(installRejectionTracker({}, false, jest.fn())).toBe(false);
    expect(enable).not.toHaveBeenCalled();
  });
});

describe('what counts is only what the contract allows', () => {
  test('an event name outside the closed list is a type error', () => {
    // @ts-expect-error the contract's ProductEventName is a closed list
    const name: EventName = 'MEAL_NAMED';
    expect(name).toBe('MEAL_NAMED');
  });

  test('a field outside the contract, or a free-text value, does not get through', async () => {
    const { telemetry, server, settle } = await setup();
    // @ts-expect-error free text is not a source: the contract's EventSource is a closed list
    telemetry.track('MEAL_LOGGED', { source: 'oat milk latte' });
    // @ts-expect-error a field the contract does not have cannot be passed
    telemetry.track('FOOD_SEARCHED', { query: 'oat milk', outcome: 'SUCCESS' });
    // @ts-expect-error a weight is no event field
    telemetry.track('WEIGH_IN_LOGGED', { kg: 82.4 });
    telemetry.track('FOOD_SEARCHED', { outcome: 'SUCCESS', durationMs: 12.5 });
    telemetry.track('FOOD_SEARCHED', { outcome: 'SUCCESS', durationMs: 99_999_999 });
    await settle();
    await telemetry.flush();
    const events = server.posts[0].body.events as Record<string, unknown>[];
    expect(events.map((event) => Object.keys(event).sort())).toEqual([['at', 'name'], ['at', 'name', 'outcome'], ['at', 'name'], ['at', 'name', 'outcome'], ['at', 'name', 'outcome']]);
    expect(JSON.stringify(events)).not.toMatch(/oat|latte|82\.4|query/);
  });
});

describe('the build the contract takes', () => {
  test('an app version of two or three numbers, an iOS version cut to its leading numbers', () => {
    expect(appBuild('1.0.2', '26.1')).toEqual({ appVersion: '1.0.2', osVersion: '26.1' });
    expect(appBuild('1.1', 26)).toEqual({ appVersion: '1.1', osVersion: '26' });
    expect(appBuild('1.0.2', '26.1.1 (beta 2)')).toEqual({ appVersion: '1.0.2', osVersion: '26.1.1' });
  });
  test('anything else is null: nothing is sent', () => {
    expect(appBuild('1', '26.1')).toBeNull();
    expect(appBuild('1.0.2-beta', '26.1')).toBeNull();
    expect(appBuild(undefined, '26.1')).toBeNull();
    expect(appBuild('1.0.2', 'unknown')).toBeNull();
    expect(appBuild('1.0.2', null)).toBeNull();
  });
  test('the model is iOS\'s name, or "iPhone", at most 60 characters', () => {
    expect(deviceModel('iPhone 16 Pro')).toBe('iPhone 16 Pro');
    expect(deviceModel(null)).toBe('iPhone');
    expect(deviceModel('  ')).toBe('iPhone');
    expect(deviceModel('x'.repeat(80))).toHaveLength(60);
  });
});

describe('the steps before sign-in (ADR-280 #3)', () => {
  test('go at once to the open route, with the app version only, signed in or not', async () => {
    const { telemetry, server, settle } = await setup({ signedIn: false });
    telemetry.step('WELCOME_VIEWED');
    telemetry.step('SIGN_IN_FINISHED', 'RATE_LIMITED');
    await settle();
    expect(server.posts.map((post) => post.path)).toEqual(['/v1/auth/steps', '/v1/auth/steps']);
    // Each goes on its own, in whichever order it is sent.
    expect(server.posts.map((post) => post.body)).toEqual(
      expect.arrayContaining([
        { appVersion: '1.0.2', events: [{ name: 'WELCOME_VIEWED' }] },
        { appVersion: '1.0.2', events: [{ name: 'SIGN_IN_FINISHED', outcome: 'RATE_LIMITED' }] },
      ]),
    );
  });

  test('the welcome and the first tap once per install; each sign-in end every time', async () => {
    const { telemetry, server, settle } = await setup({ signedIn: false });
    for (let i = 0; i < 3; i++) {
      telemetry.step('WELCOME_VIEWED');
      telemetry.step('DEMO_CALL_VIEWED');
      telemetry.step('SIGN_IN_STARTED');
      telemetry.step('SIGN_IN_FINISHED', 'CANCELLED');
      await settle();
    }
    const names = server.posts.map((post) => post.body.events?.[0].name);
    expect(names.filter((name) => name === 'WELCOME_VIEWED')).toHaveLength(1);
    expect(names.filter((name) => name === 'DEMO_CALL_VIEWED')).toHaveLength(1);
    expect(names.filter((name) => name === 'SIGN_IN_STARTED')).toHaveLength(1);
    expect(names.filter((name) => name === 'SIGN_IN_FINISHED')).toHaveLength(3);
  });

  test('nothing with the switch off, a failed send is dropped, and nothing is queued', async () => {
    const off = await setup({ signedIn: false });
    await off.telemetry.sharing.set(false);
    off.telemetry.step('WELCOME_VIEWED');
    await off.settle();
    expect(off.server.posts).toHaveLength(0);

    const offline = await setup({ signedIn: false });
    offline.server.goOffline();
    offline.telemetry.step('SIGN_IN_FINISHED', 'OFFLINE');
    await offline.settle();
    expect(await offline.telemetry.queued()).toBe(0);
    expect(offline.report).not.toHaveBeenCalled();
  });

  test('sign-out forgets which were counted', async () => {
    const { telemetry, server, settle } = await setup({ signedIn: false });
    telemetry.step('WELCOME_VIEWED');
    await settle();
    await telemetry.forget();
    telemetry.step('WELCOME_VIEWED');
    await settle();
    expect(server.posts).toHaveLength(2);
  });
});

describe('how they heard of the app (ADR-280 #1)', () => {
  test('an answer is counted with its channel and kept for the store; a new answer replaces it', async () => {
    const { telemetry, server, settle } = await setup();
    expect(await telemetry.source.current()).toBeNull();
    await telemetry.source.answer('TIKTOK');
    await telemetry.source.answer('REDDIT');
    await settle();
    await telemetry.flush();
    expect(server.posts[0].body.events).toEqual([
      { name: 'SOURCE_ANSWERED', at: '2026-12-01T10:00:00.000Z', channel: 'TIKTOK' },
      { name: 'SOURCE_ANSWERED', at: '2026-12-01T10:00:00.000Z', channel: 'REDDIT' },
    ]);
    expect(await telemetry.source.current()).toBe('REDDIT');
  });

  test('not asked with the switch off, and gone at sign-out', async () => {
    const { telemetry } = await setup();
    expect(telemetry.source.due()).toBe(true);
    await telemetry.source.answer('FRIEND');
    await telemetry.forget();
    expect(await telemetry.source.current()).toBeNull();
    await telemetry.sharing.set(false);
    expect(telemetry.source.due()).toBe(false);
    await telemetry.source.answer('X');
    expect(await telemetry.source.current()).toBeNull();
  });

  test('a share card and the recap carry their closed fields', async () => {
    const { telemetry, server, settle } = await setup();
    telemetry.track('STICKER_SHARED', { kind: 'PR' });
    telemetry.track('RECAP_ANSWERED');
    await settle();
    await telemetry.flush();
    expect(server.posts[0].body.events).toEqual([
      { name: 'STICKER_SHARED', at: '2026-12-01T10:00:00.000Z', kind: 'PR' },
      { name: 'RECAP_ANSWERED', at: '2026-12-01T10:00:00.000Z' },
    ]);
  });
});
