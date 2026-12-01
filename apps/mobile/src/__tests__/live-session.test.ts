/**
 * The session as a Live Activity (K-1390, ADR-190): the port starts it, moves it only when something changed, takes over the one a
 * killed run left instead of starting a second, ends it, and gives every update a stale date; and a build without the native module
 * (an older development build) still starts and shows nothing (K-1026's lesson). The layout is read on first use, so each test loads
 * the port afresh.
 */
import type { SessionLiveProps } from '@/train/liveSession';
import { workoutParams } from '@/train/params';

const colors = { ground: '#F7F5F0', ink: '#24221F', muted: '#6B665E', action: '#1F6B73', progress: '#CF6647' };
const set: SessionLiveProps = {
  phase: 'set',
  move: 'Bench press',
  detail: 'Set 2 of 3',
  count: '2/3',
  then: 'Then Row',
  restWord: 'Rest',
  stale: 'Open the app to carry on',
  since: 0,
  endsAt: 0,
  canDone: true,
  canRest: false,
  doneKey: 'bench_press-1',
  interactive: true,
  doneWord: 'Set done',
  skipWord: 'Skip rest',
  moreWord: '+15 s',
  logWord: 'Log it',
  light: colors,
  dark: colors,
};
const rest: SessionLiveProps = { ...set, phase: 'rest', detail: 'Up next · Set 2 · 60 kg × 8', since: 1_000_000, endsAt: 1_120_000 };
const NOW = 1_000_000;
const MINUTES = workoutParams.liveActivityStaleMinutes * 60_000;

type Instance = { update: jest.Mock; end: jest.Mock; getId: () => string };
let ids = 0;
const instance = (): Instance => {
  const id = `activity-${++ids}`;
  return { update: jest.fn(async () => undefined), end: jest.fn(async () => undefined), getId: () => id };
};

function load(options: { missing?: boolean; left?: number } = {}) {
  const started = instance();
  const left = Array.from({ length: options.left ?? 0 }, instance);
  const start = jest.fn((_props: SessionLiveProps, _url?: string, _stale?: Date) => started);
  const getInstances = jest.fn(() => left);
  // The binary has the native half unless the test says it is missing; then the layout is not even asked for.
  jest.doMock('@/widgets/nativeWidgets', () => ({ hasNativeWidgets: () => options.missing !== true }));
  // The press, as expo-widgets 57.0.28 sends it: `source` is the activity's id (`context.activityID`), `target` the button's.
  const listeners: ((event: { source: string; target: string; timestamp: number; type: string }) => void)[] = [];
  jest.doMock('expo-widgets', () => ({ addUserInteractionListener: (listener: (typeof listeners)[number]) => (listeners.push(listener), { remove: jest.fn() }) }), { virtual: true });
  jest.doMock('@/train/liveSessionActivity', () => {
    if (options.missing === true) throw new Error("Cannot find native module 'ExpoWidgets'");
    return { sessionActivity: { start, getInstances } };
  });
  let port!: typeof import('@/train/liveSession').liveSession;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    port = (require('@/train/liveSession') as typeof import('@/train/liveSession')).liveSession;
  });
  const press = (source: string, target: string) => listeners.forEach((l) => l({ source, target, timestamp: 0, type: 'ExpoWidgetsUserInteraction' }));
  return { port, start, started, left, getInstances, press };
}

afterEach(() => jest.resetModules());

describe('liveSession', () => {
  test('the session opens one activity with what the screen says, stale a while after the set', () => {
    const { port, start } = load();
    port.show(set, NOW);
    expect(start).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith(set, undefined, new Date(NOW + MINUTES));
  });

  test('a change moves the activity under way; the same words again send nothing (the system clock counts)', () => {
    const { port, start, started } = load();
    port.show(set, NOW);
    port.show({ ...set }, NOW + 5000);
    expect(started.update).not.toHaveBeenCalled();
    port.show(rest, NOW);
    expect(start).toHaveBeenCalledTimes(1);
    expect(started.update).toHaveBeenCalledWith(rest, new Date(rest.endsAt + MINUTES));
  });

  test('outside a rest no clock is carried, and a rest moved shorter than it has run still has a range', () => {
    const { port, start, started } = load();
    port.show({ ...set, since: 5, endsAt: 9 }, NOW);
    expect(start.mock.calls[0][0]).toMatchObject({ since: 0, endsAt: 0 });
    port.show({ ...rest, endsAt: rest.since - 50_000 }, NOW);
    expect(started.update.mock.calls[0][0]).toMatchObject({ since: rest.since, endsAt: rest.since + 1000 });
  });

  test('the activity a killed run left is taken over, not doubled; any other it left goes', () => {
    const { port, start, left } = load({ left: 2 });
    port.show(set, NOW);
    expect(start).not.toHaveBeenCalled();
    expect(left[0].update).toHaveBeenCalledWith(set, new Date(NOW + MINUTES));
    expect(left[0].end).not.toHaveBeenCalled();
    expect(left[1].end).toHaveBeenCalledWith('immediate');
  });

  test('stop ends the activity at once, and what a killed run left too', () => {
    const { port, started, left, getInstances } = load();
    port.show(set, NOW);
    left.push(instance());
    port.stop();
    expect(started.end).toHaveBeenCalledWith('immediate');
    expect(left[0].end).toHaveBeenCalledWith('immediate');
    getInstances.mockClear();
    port.show(set, NOW);
    expect(getInstances).toHaveBeenCalled(); // a new session after it starts afresh
  });

  test('a phone that refuses (start throws, update rejects) is not the screen’s problem', async () => {
    const { port, start, started } = load();
    start.mockImplementationOnce(() => {
      throw new Error('Live Activities are off');
    });
    expect(() => port.show(set, NOW)).not.toThrow();
    port.show(set, NOW);
    started.update.mockRejectedValueOnce(new Error('ended by the user'));
    expect(() => port.show(rest, NOW)).not.toThrow();
    await Promise.resolve();
    expect(() => port.stop()).not.toThrow();
  });

  test('a build without the module: show and stop do nothing and never throw', () => {
    const { port, start } = load({ missing: true });
    expect(() => port.show(set, NOW)).not.toThrow();
    expect(() => port.stop()).not.toThrow();
    expect(start).not.toHaveBeenCalled();
  });

  // Codex review of K-1441: the press names the activity by its id, and "Set done" carries the set it was drawn for.
  test("a press on this session's activity reaches the screen with its set; another activity's press does not", () => {
    const { port, started, press } = load();
    port.show(set, NOW);
    const handler = jest.fn();
    const stop = port.onAction(handler);
    press(started.getId(), 'done:bench_press-1');
    press(started.getId(), 'more');
    press('someone-else', 'skip');
    press(started.getId(), 'unknown');
    expect(handler.mock.calls).toEqual([
      ['done', 'bench_press-1'],
      ['more', ''],
    ]);
    stop();
  });
});
