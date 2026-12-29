/**
 * What each part of Progress says and does (K-979, K-1589): the weigh-ins toward the trend and the average after them, the lifts and a
 * lift's own page, the past updates, the photos. Each part opens when its own data comes and no chart is drawn empty. Every number is the
 * server's. The parts and their order: progress-tab.test.tsx.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import ProgressScreen from '@/app/(tabs)/progress';
import StrengthScreen from '@/app/strength';
import { progressParams } from '@/progress/params';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';

import { budget, consistency, decision, decisionPage, lift, liftWeeks, muscle, program, starting, summary, trendPoints, training, weeks } from './support/progressFixtures';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockFocusEffects = new Set<() => void>();
const mockFocus = () => mockFocusEffects.forEach((effect) => effect());
let mockParams: { exercise?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { push: (to: unknown) => mockPush(to), navigate: (to: unknown) => mockNavigate(to) },
  useRouter: () => ({ push: (to: unknown) => mockPush(to) }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockFocusEffects.add(effect);
      effect();
      return () => void mockFocusEffects.delete(effect);
    }, [effect]);
  },
}));

/** What each endpoint answers: data, or a status with an error code. */
type Answer = { data: unknown } | { status: number; code?: string } | 'offline';
let answers: Record<string, Answer>;
const mockApiCalls: string[] = [];
const mockCallsAtDrain: number[] = [];
/** The query each path was last asked with. */
const mockQueries: Record<string, unknown> = {};
const mockApi = new Proxy(
  {},
  {
    get: (_target, method: string) => async (path: string, options?: { params?: { path?: { day?: string }; query?: unknown } }) => {
      mockQueries[path] = options?.params?.query;
      mockApiCalls.push(`${method} ${path}${options?.params?.path?.day === undefined ? '' : ` ${options.params.path.day}`}`);
      const answer = answers[path] ?? { status: 404, code: 'NOT_FOUND' };
      if (answer === 'offline') throw new TypeError('Network request failed');
      if ('data' in answer) return { data: answer.data, response: new Response(null, { status: 200 }) };
      return { error: { code: answer.code ?? 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: answer.status }) };
    },
  },
);
const mockSyncHealth = jest.fn(async () => ({ weighIns: 0, stepsToday: 3240 as number | null }));
let mockPhotoChecks: { takenOn: string; photos: { front?: string } }[] = [];
/** The catalog the training service reads: empty unless a test needs a move's load model. */
let mockExercises: unknown[] = [];
const mockRemindersOff = { enabled: false, cue: '' }; // one object: useSyncExternalStore reads it again
const mockServices = {
  paidAccess: async () => 'locked' as const, // K-1260: a longer range asks; this account has no subscription
  api: mockApi,
  photos: { checks: jest.fn(async () => mockPhotoChecks), forget: jest.fn(async () => {}) },
  // The photo gap and the photo morning's day (ADR-220): the default gap, nothing kept.
  reminders: { current: () => mockRemindersOff, subscribe: () => () => {}, keepPhotoLast: jest.fn(async () => {}) },
  training: {
    read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: mockExercises }, kept: false }),
    own: async () => [],
  },
  syncHealth: () => mockSyncHealth(),
  bodyFigure: async () => 'female',
  // What waits on the phone is sent before the server is asked (K-1051): how many calls were made when it was sent.
  queue: { drain: jest.fn(async () => void mockCallsAtDrain.push(mockApiCalls.length)) },
  report: jest.fn(),
};
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 15, 12, 0),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

const ok = (data: unknown): Answer => ({ data });
/** The first days: no first call yet, 3 weigh-ins, nothing trained, the plan's starting numbers. */
const firstDay = (): Record<string, Answer> => ({
  '/v1/training-progress': ok(training(0, 0, [muscle('quads', 10, 0), muscle('chest', 8, 0)])),
  '/v1/weigh-ins/summary': ok(summary(3)),
  '/v1/days/{day}/budget': ok(budget()),
  '/v1/program': ok(program({})),
  '/v1/targets/starting': ok(starting()),
});
/** The 12th week: the first call long made, a record, the 12 weeks, a weight change, the trend ready. */
const weekTwelve = (): Record<string, Answer> => ({
  '/v1/training-progress': ok(training(4, 5, [muscle('quads', 10, 6)])),
  '/v1/consistency': ok(
    consistency({
      weeks: weeks(['ON_TRACK', 'ON_TRACK', 'ON_TRACK', 'SPARE', 'ON_TRACK', 'ON_TRACK', 'ON_TRACK', 'ON_TRACK', 'MISSED', 'PAUSED', 'ON_TRACK', 'ON_TRACK']),
      weightChange: { kg: -3.8, direction: 'DOWN', since: '2026-07-20' },
    }),
  ),
  '/v1/weigh-ins/summary': ok(summary(80, true)),
  '/v1/days/{day}/budget': ok(budget()),
  '/v1/program': ok(program({ doneThisWeek: 1 })),
  '/v1/weight-trend': ok(trendPoints([84.1, 83.6, 83.1, 82.5, 81.9, 81.2, 80.2])),
  '/v1/decisions': ok(decisionPage([decision('c2', '2026-10-12'), decision('c1', '2026-10-05', { application: { state: 'DECLINED' } })])),
});

beforeEach(() => {
  jest.clearAllMocks();
  mockUnits = 'METRIC';
  mockParams = {};
  mockApiCalls.length = 0;
  mockPhotoChecks = [];
  mockExercises = [];
  mockSyncHealth.mockResolvedValue({ weighIns: 0, stepsToday: 3240 });
  answers = firstDay();
});

async function show(scheme: 'light' | 'dark' = 'light') {
  await render(
    <ThemeProvider scheme={scheme}>
      <ProgressScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
/** A lift's own page, as its row on Progress opens it. */
async function showLift(exercise: string, scheme: 'light' | 'dark' = 'light') {
  mockParams = { exercise };
  await render(
    <ThemeProvider scheme={scheme}>
      <StrengthScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
type Node = ReturnType<typeof screen.getByTestId>;
/** A chart line's corners, in order, as drawn (the polyline's path): each week or day joined, dot or none (ADR-094 Ek 3 #3). */
const vertices = (id: string): { x: number; y: number }[] => {
  const numbers = (String(screen.getByTestId(id).props.d).match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  return Array.from({ length: numbers.length / 2 }, (_, i) => ({ x: numbers[2 * i], y: numbers[2 * i + 1] }));
};

// K-1051: a meal logged from this tab's "+" waits in the queue; the read sends it first, so the day it reads counts it.
test('what waits on the phone is sent before the server is asked', async () => {
  mockCallsAtDrain.length = 0;
  await show();
  expect(mockCallsAtDrain).toEqual([0]);
  expect(mockApiCalls.length).toBeGreaterThan(0);
});

describe('the first days (ADR-078 #1)', () => {

  test('strength is locked until the first workout, and there is no chart', async () => {
    await show();
    expect(within(screen.getByTestId('section-strength')).getByText('After your first workout')).toBeOnTheScreen();
    expect(screen.queryAllByTestId(/^lift-row-/)).toHaveLength(0);
    expect(screen.queryByTestId('strength-chart')).toBeNull();
  });

  test('weight: 3 of 7 weigh-ins and when the trend shows; no chart', async () => {
    await show();
    expect(screen.getByText('3 of 7')).toBeOnTheScreen();
    expect(screen.getByText('Shows after 7 weigh-ins.')).toBeOnTheScreen();
    expect(screen.getAllByTestId(/^weight-dot-/)).toHaveLength(7);
    expect(screen.getAllByTestId('weight-dot-filled')).toHaveLength(3);
    expect(screen.getByTestId('weight-dots').props.accessibilityLabel).toBe(t('progress.weight.spoken', { count: 3, min: 7 }));
  });

  test('no result sentence, no 12 weeks, no spare week: nothing to show yet', async () => {
    await show();
    expect(screen.queryByTestId('consistency-grid')).toBeNull();
    expect(screen.queryByText(/Stronger on/)).toBeNull();
    expect(screen.queryByText(t('progress.consistency.title'))).toBeNull();
  });

  test("today's numbers are This week's: the day's budget, the starting targets and the cardio count are not asked here (ADR-160 #1)", async () => {
    await show();
    expect(mockApiCalls.some((call) => call.startsWith('GET /v1/days/{day}/budget'))).toBe(false);
    expect(mockApiCalls.some((call) => call.startsWith('GET /v1/targets/starting'))).toBe(false);
    expect(mockApiCalls.some((call) => call.startsWith('GET /v1/program'))).toBe(false);
  });
});

describe('after the first workout (ADR-078 Ek 2: strength opens by itself)', () => {
  beforeEach(() => {
    answers['/v1/training-progress'] = ok(training(0, 3, [muscle('quads', 10, 4)]));
  });

  test("each lift with its best set in the user's unit", async () => {
    await show();
    expect(within(screen.getByTestId('lift-row-squat')).getByText('100 kg × 8')).toBeOnTheScreen();
  });

  test('in pounds', async () => {
    mockUnits = 'IMPERIAL';
    await show();
    expect(within(screen.getByTestId('lift-row-squat')).getByText('220 lb × 8')).toBeOnTheScreen();
  });

  describe('a bodyweight move (K-1028, B4)', () => {
    const pullUp = { id: 'pull_up', nameKey: 'exercises.pull_up.name', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'BODYWEIGHT', equipment: 'BODYWEIGHT', unilateral: false, setupFields: [] };
    const weighted = { ...pullUp, id: 'dip', nameKey: 'exercises.dip.name', load: 'BODYWEIGHT_PLUS_EXTERNAL' };
    const set = { loadKg: 0, reps: 6, day: '2026-10-05' };

    test('the baseline says "Bodyweight x 6", not "0 kg x 6"', async () => {
      mockExercises = [pullUp];
      answers['/v1/training-progress'] = ok({ ...training(0, 2), lifts: [lift('pull_up', false, { baseline: set, best: set }), lift('squat', false)] });
      await show();
      const row = screen.getByTestId('lift-row-pull_up');
      expect(within(row).getByText(t('workout.bodyweight', { reps: 6 }))).toBeOnTheScreen();
      expect(within(row).queryByText(/0 kg/)).toBeNull();
      expect(row.props.accessibilityLabel).toBe([t('exercises.pull_up.name'), t('workout.bodyweight', { reps: 6 }), t('progress.strength.record', { date: 'Oct 5' })].join(', '));
      expect(row.props.accessibilityLabel).not.toMatch(/0 kg/);
      // An outside-load lift beside it keeps its load.
      expect(within(screen.getByTestId('lift-row-squat')).getByText('100 kg × 8')).toBeOnTheScreen();
    });

    test('a weighted move with nothing added reads as bodyweight, with a load as "+ load"', async () => {
      mockExercises = [weighted];
      const added = { loadKg: 10, reps: 6, day: '2026-10-05' };
      answers['/v1/training-progress'] = ok({ ...training(0, 1), lifts: [lift('dip', false, { baseline: set, best: set })] });
      await show();
      expect(within(screen.getByTestId('lift-row-dip')).getByText(t('workout.bodyweight', { reps: 6 }))).toBeOnTheScreen();
      answers['/v1/training-progress'] = ok({ ...training(0, 1), lifts: [lift('dip', false, { baseline: added, best: added })] });
      await act(async () => mockFocus());
      expect(within(screen.getByTestId('lift-row-dip')).getByText('+10 kg × 6')).toBeOnTheScreen();
    });

    test('the chart card says it the same way (best set and where it started)', async () => {
      mockExercises = [pullUp];
      const start = { loadKg: 0, reps: 5, day: '2026-09-07' };
      answers = weekTwelve();
      answers['/v1/training-progress'] = ok({ ...training(1, 1), lifts: [lift('pull_up', true, { baseline: start, best: set, weeks: liftWeeks([0, 0]) })] });
      await showLift('pull_up');
      expect(screen.getByTestId('strength-best')).toHaveTextContent(t('workout.bodyweight', { reps: 6 }));
      expect(screen.getByText(t('progress.strength.started', { set: t('workout.bodyweight', { reps: 5 }) }))).toBeOnTheScreen();
    });
  });

  test('partial data: a first workout and only 3 of 7 weigh-ins shows the baseline and the dots, no chart of either', async () => {
    await show();
    expect(screen.getByText('3 of 7')).toBeOnTheScreen();
    expect(screen.queryByTestId('strength-chart')).toBeNull();
    expect(screen.queryByTestId('weight-chart')).toBeNull();
  });

});

describe('the 12th week (ADR-078 #2)', () => {
  beforeEach(() => {
    answers = weekTwelve();
  });

  test('the starting targets are not asked once there is a first call', async () => {
    await show();
    expect(mockApiCalls.some((c) => c.includes('/v1/targets/starting'))).toBe(false);
  });

  test('the trend not ready yet: the weigh-ins toward it stay after the first call too', async () => {
    answers['/v1/weigh-ins/summary'] = ok(summary(3));
    await show();
    expect(screen.getByText('3 of 7')).toBeOnTheScreen();
    expect(screen.getByText('Shows after 7 weigh-ins.')).toBeOnTheScreen();
  });

  test('the trend ready: the 3 of 7 card is gone', async () => {
    await show();
    expect(screen.queryByText('Shows after 7 weigh-ins.')).toBeNull();
    expect(screen.queryByTestId('weight-dots')).toBeNull();
  });

});

describe('without the health data consent', () => {
  beforeEach(() => {
    answers = {
      '/v1/training-progress': ok(training(0, 0, [muscle('quads', 10, 0)])),
      '/v1/consistency': { status: 403, code: 'CONSENT_REQUIRED' },
      '/v1/weigh-ins/summary': { status: 403, code: 'CONSENT_REQUIRED' },
      '/v1/days/{day}/budget': { status: 403, code: 'CONSENT_REQUIRED' },
      '/v1/targets/starting': { status: 403, code: 'CONSENT_REQUIRED' },
      '/v1/program': ok(program({})),
    };
  });

  test('a lock line with Allow in its place; no food, steps or weight cards', async () => {
    await show();
    expect(screen.getByTestId('progress-locked')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('thisWeek.food.allowLabel') }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'consent' } });
    expect(screen.queryAllByTestId(/^target-/)).toHaveLength(0);
    expect(screen.queryByText(t('progress.weight.title'))).toBeNull();
    expect(screen.queryByText('Shows after 7 weigh-ins.')).toBeNull();
  });

});

describe('a part that did not load', () => {
  test('the consistency offline: no lock is shown to someone who gave the consent, and it says so with a retry', async () => {
    answers['/v1/consistency'] = 'offline';
    await show();
    expect(screen.queryByTestId('progress-locked')).toBeNull(); // not read is not refused
    expect(screen.getByText(t('progress.failed'))).toBeOnTheScreen();
    answers['/v1/consistency'] = { status: 404 };
    await fireEvent.press(screen.getByRole('button', { name: t('progress.retry') }));
    await act(async () => {});
    expect(screen.queryByText(t('progress.failed'))).toBeNull();
  });

  test('the training progress failing leaves no strength claim, the rest stays', async () => {
    answers['/v1/training-progress'] = { status: 500, code: 'INTERNAL' };
    await show();
    expect(screen.queryByTestId('section-strength')).toBeNull();
    expect(screen.getByTestId('section-weight')).toBeOnTheScreen();
    expect(screen.getByText(t('progress.failed'))).toBeOnTheScreen();
  });

  test('Health failing to read does not keep the screen from showing (reported by name)', async () => {
    mockSyncHealth.mockRejectedValue(new TypeError('x'));
    await show();
    expect(mockServices.report).toHaveBeenCalledWith({ name: 'TypeError' });
    expect(screen.getByTestId('section-weight')).toBeOnTheScreen();
  });

  test('read again whenever the tab comes into view: the first update just made shows at once', async () => {
    await show();
    expect(screen.queryByTestId('section-updates')).toBeNull();
    answers = weekTwelve();
    await act(async () => mockFocus());
    expect(screen.getByTestId('update-row-c2')).toBeOnTheScreen();
  });
});

describe.each(['light', 'dark'] as const)('in the %s theme', (scheme) => {
  const flat = (el: Node) => Object.assign({}, ...[el.props.style].flat(2).filter(Boolean)) as { backgroundColor?: string };

  test("the cards are the theme's surface", async () => {
    await show(scheme);
    expect(flat(screen.getByTestId('section-weight')).backgroundColor).toBe(palettes[scheme].surface);
  });

  test("the charts draw on the theme (ADR-094 §3, Ek 3 #3): the line in petrol, the latest point in coral (you are here), the held ring in petrol", async () => {
    withLifts();
    await showLift('squat', scheme);
    // react-native-svg keeps a colour as its processed value: opaque ARGB of the hex.
    const colour = (hex: string) => ({ payload: 0xff000000 + parseInt(hex.slice(1), 16), type: 0 });
    const props = (id: string) => screen.getByTestId(id).props as { fill?: unknown; stroke?: unknown };
    expect(props('strength-point-2026-09-21').fill).toEqual(colour(palettes[scheme].progress));
    expect(props('strength-held-2026-09-14').stroke).toEqual(colour(palettes[scheme].accent));
    expect(props('strength-line').stroke).toEqual(colour(palettes[scheme].accent));
    await screen.unmount();
    await show(scheme);
    expect(props('weight-line').stroke).toEqual(colour(palettes[scheme].accent));
    expect(props('weight-point-2026-10-15').fill).toEqual(colour(palettes[scheme].progress));
  });

});

describe('the tab keeps its other ways in', () => {
  // K1 (K-1274, ADR-098 #2): "the '+' is still there" -> it is gone.
  test('there is no "+" here', async () => {
    await show();
    expect(screen.queryByTestId('plus')).toBeNull();
  });

  test('the projection and the coach are off the tab (ADR-069 #3)', async () => {
    await show();
    expect(screen.queryByRole('button', { name: t('projection.view.title') })).toBeNull();
    expect(screen.queryByRole('button', { name: /coach/i })).toBeNull();
  });
});

/** The 12th week with two lifts to draw: squat has three weeks (one held, an effort line), bench has one. */
const withLifts = () => {
  answers = weekTwelve();
  const squat = lift('squat', true, {
    best: { loadKg: 105, reps: 8, rir: 1, day: '2026-09-21' },
    baseline: { loadKg: 100, reps: 8, rir: 1, day: '2026-09-07' },
    weeks: liftWeeks([100, 102.5, 105], [1]),
    effort: { kind: 'STUCK', loadKg: 105, sessions: 3, held: true },
  });
  const bench = lift('bench_press', false, {
    best: { loadKg: 60, reps: 10, rir: 2, day: '2026-09-07' },
    baseline: { loadKg: 60, reps: 10, rir: 2, day: '2026-09-07' },
    weeks: liftWeeks([60]),
  });
  answers['/v1/training-progress'] = ok({ ...training(1, 2, [muscle('quads', 10, 6)]), lifts: [squat, bench] });
};
const chart = () => screen.getByTestId('strength-chart');
const svgText = (el: Node): string => el.children.map((child) => (typeof child === 'string' ? child : ((child.props.content as string | undefined) ?? svgText(child)))).join('');

describe('strength: the lifts, the best set, the effort (ADR-078 #2, Ek 3)', () => {
  beforeEach(withLifts);

  test('the real best set large, where it started (nothing worked out), and no estimated max', async () => {
    await showLift('squat');
    expect(screen.getByTestId('strength-best')).toHaveTextContent('105 kg × 8');
    expect(screen.getByText('Started at 100 kg × 8')).toBeOnTheScreen();
    expect(screen.queryByText(/estimated|1RM/i)).toBeNull();
  });

  test('the chart: the line joins each week in order, only the latest is a dot; labelled with the lowest and highest week', async () => {
    await showLift('squat');
    const xs = vertices('strength-line').map((v) => v.x);
    expect(xs).toHaveLength(3);
    expect(xs[0]).toBeLessThan(xs[1]);
    expect(xs[1]).toBeLessThan(xs[2]);
    expect(within(chart()).getAllByTestId(/^strength-point-/).map((p) => p.props.testID)).toEqual(['strength-point-2026-09-21']);
    expect(within(chart()).getAllByTestId('strength-tick').map(svgText)).toEqual(['100 kg', '105 kg']);
  });

  test('the weeks the call held the load are ringed, and said', async () => {
    await showLift('squat');
    expect(within(chart()).getAllByTestId(/^strength-held-/).map((r) => r.props.testID)).toEqual(['strength-held-2026-09-14']);
    expect(screen.getByText(t('progress.strength.legendHeld'))).toBeOnTheScreen();
    expect(chart().props.accessibilityLabel).toContain(t('progress.strength.spokenHeld', { weeks: 'Sep 14' }));
  });

  test('VoiceOver gets the chart as one image, with its first and last week and its extremes', async () => {
    await showLift('squat');
    expect(chart().props.accessibilityRole).toBe('image');
    expect(chart().props.accessibilityLabel).toContain(
      t('progress.strength.spoken', { move: t('exercises.squat.name'), first: '100 kg', firstDate: 'Sep 7', last: '105 kg', lastDate: 'Sep 21', low: '100 kg', high: '105 kg' }),
    );
  });

  test("the effort line, from the server's facts", async () => {
    await showLift('squat');
    expect(screen.getByTestId('strength-effort')).toHaveTextContent('Stuck at 105 kg for 3 sessions. Held this week.');
  });

  test("a lift with no effort has no line (the prototype's extra sentences are not here)", async () => {
    await showLift('bench_press');
    expect(screen.queryByTestId('strength-effort')).toBeNull();
  });

  test('a lift with one week is not drawn as a chart (a point is not a line)', async () => {
    await showLift('bench_press');
    expect(screen.queryByTestId('strength-chart')).toBeNull();
    expect(screen.getByTestId('strength-best')).toBeOnTheScreen();
  });

  test('in pounds', async () => {
    mockUnits = 'IMPERIAL';
    await showLift('squat');
    expect(screen.getByTestId('strength-best')).toHaveTextContent('230 lb × 8');
    expect(within(chart()).getAllByTestId('strength-tick').map(svgText)).toEqual(['220 lb', '230 lb']);
  });

  test('25 lifts: the first three on Progress (K-1454, ADR-253), every one on the list, and the chart is still there (K-1028, B1)', async () => {
    const lifts = Array.from({ length: 25 }, (_, n) => lift(`lift_${n}`, n === 0, { weeks: liftWeeks([100, 102.5, 105]) }));
    answers['/v1/training-progress'] = ok({ ...training(1, 25), lifts });
    await show();
    expect(screen.getAllByTestId(/^lift-row-/)).toHaveLength(progressParams.strengthLiftsShown);
    await screen.unmount();
    await showLift('');
    expect(screen.getAllByTestId(/^lift-row-/)).toHaveLength(25);
    await screen.unmount();
    await showLift('lift_24');
    expect(chart()).toBeOnTheScreen();
  });

  test('a lift gone from the next read: the list in its place, no crash', async () => {
    await showLift('bench_press');
    expect(screen.getByTestId('strength-best')).toBeOnTheScreen();
    answers['/v1/training-progress'] = ok({ ...training(1, 1), lifts: [lift('squat', true, { weeks: liftWeeks([100, 105]) })] });
    await act(async () => mockFocus());
    expect(screen.queryByTestId('strength-best')).toBeNull();
    expect(screen.getAllByTestId(/^lift-row-/).map((row) => row.props.testID)).toEqual(['lift-row-squat']);
  });

});

test("a lift's page runs to the phone's edge, not cut above an empty strip, and its last row still clears it", async () => {
  mockParams = { exercise: 'bench_press' };
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 59, bottom: 34, left: 0, right: 0 }}>
      <ThemeProvider scheme="light">
        <StrengthScreen />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await act(async () => {});
  expect(StyleSheet.flatten(screen.getByTestId('strength-scroll').props.contentContainerStyle).paddingBottom).toBe(tokens.space.lg + 34);
});

describe('weight: the 7-day average (ADR-078 #2, Ek 3)', () => {
  beforeEach(() => {
    answers = weekTwelve();
  });

  test('the average of the days the server has: the latest large, a chart, nothing of the dots', async () => {
    await show();
    expect(screen.getByText(t('progress.weight.chartTitle'))).toBeOnTheScreen();
    expect(screen.getByText(t('progress.weight.average'))).toBeOnTheScreen();
    expect(screen.getByTestId('weight-latest')).toHaveTextContent('80.2 kg');
    expect(vertices('weight-line')).toHaveLength(7);
    expect(within(screen.getByTestId('weight-chart')).getAllByTestId(/^weight-point-/)).toHaveLength(1);
    expect(screen.queryByTestId('weight-dots')).toBeNull();
  });

  test('labels are the lowest and highest day, and VoiceOver gets the chart as one image', async () => {
    await show();
    const weightChart = screen.getByTestId('weight-chart');
    expect(within(weightChart).getAllByTestId('weight-tick').map(svgText)).toEqual(['80.2 kg', '84.1 kg']);
    expect(weightChart.props.accessibilityRole).toBe('image');
    expect(weightChart.props.accessibilityLabel).toBe(
      t('progress.weight.chartSpoken', { first: '84.1 kg', firstDate: 'Oct 9', last: '80.2 kg', lastDate: 'Oct 15', low: '80.2 kg', high: '84.1 kg' }),
    );
  });

  test('asked for the twelve weeks ending today, and only once the trend is ready', async () => {
    await show();
    expect(mockQueries['/v1/weight-trend']).toEqual({ from: '2026-07-24', to: '2026-10-15' });
    answers = firstDay();
    mockApiCalls.length = 0;
    await act(async () => mockFocus());
    expect(mockApiCalls.some((c) => c.includes('weight-trend'))).toBe(false);
  });

  test('in pounds', async () => {
    mockUnits = 'IMPERIAL';
    await show();
    expect(screen.getByTestId('weight-latest')).toHaveTextContent('176.8 lb');
  });

  describe("the change over the window the chart shows (U1: the server's trend points only, U7: no judgement)", () => {
    test('metric: a fall is a plain minus, one decimal, since the first day drawn', async () => {
      await show();
      expect(screen.getByTestId('weight-change')).toHaveTextContent('-3.9 kg since Oct 9');
    });

    test('imperial: the difference of the numbers shown, in pounds', async () => {
      mockUnits = 'IMPERIAL';
      await show();
      expect(screen.getByTestId('weight-change')).toHaveTextContent('-8.6 lb since Oct 9');
    });

    test('a rise is a plus', async () => {
      answers['/v1/weight-trend'] = ok(trendPoints([80.2, 80.9, 81.4]));
      await show();
      expect(screen.getByTestId('weight-change')).toHaveTextContent('+1.2 kg since Oct 13');
    });

    test('a change that rounds to nothing is steady', async () => {
      answers['/v1/weight-trend'] = ok(trendPoints([80.2, 80.4, 80.22]));
      await show();
      expect(screen.getByTestId('weight-change')).toHaveTextContent('Steady since Oct 13');
    });

    test('one point: no line', async () => {
      answers['/v1/weight-trend'] = ok(trendPoints([80.2]));
      await show();
      expect(screen.queryByTestId('weight-change')).toBeNull();
    });

    test('the line is in the text colour, never a red or a green', async () => {
      await show();
      expect(StyleSheet.flatten(screen.getByTestId('weight-change').props.style).color).toBe(palettes.light.text);
    });
  });

  test('one point: the value, no chart', async () => {
    answers['/v1/weight-trend'] = ok(trendPoints([80.2]));
    await show();
    expect(screen.getByTestId('weight-latest')).toHaveTextContent('80.2 kg');
    expect(screen.queryByTestId('weight-chart')).toBeNull();
  });

  test('ready but no day in the window: the dots stay, with the line that says what brings the average back', async () => {
    answers['/v1/weight-trend'] = ok([]);
    await show();
    expect(screen.getByTestId('weight-dots')).toBeOnTheScreen();
    expect(screen.getByText(t('progress.weight.stale'))).toBeOnTheScreen();
    expect(screen.queryByText('Shows after 7 weigh-ins.')).toBeNull();
    expect(screen.queryByTestId('weight-chart')).toBeNull();
  });

  test('the trend failing to read: the dots stay, no chart, no line that blames the user, and a retry', async () => {
    answers['/v1/weight-trend'] = 'offline';
    await show();
    expect(screen.getByTestId('weight-dots')).toBeOnTheScreen();
    expect(screen.queryByTestId('weight-chart')).toBeNull();
    expect(screen.queryByText(t('progress.weight.stale'))).toBeNull();
    expect(screen.queryByText('Shows after 7 weigh-ins.')).toBeNull();
    expect(screen.getByText(t('progress.failed'))).toBeOnTheScreen();
    answers['/v1/weight-trend'] = ok(trendPoints([81, 80.5, 80]));
    await fireEvent.press(screen.getByRole('button', { name: t('progress.retry') }));
    await act(async () => {});
    expect(screen.getByTestId('weight-chart')).toBeOnTheScreen();
  });

  test('a trend with nothing to read for this account (not found): the dots, no stale line', async () => {
    answers['/v1/weight-trend'] = { status: 404 };
    await show();
    expect(screen.getByTestId('weight-dots')).toBeOnTheScreen();
    expect(screen.queryByText(t('progress.weight.stale'))).toBeNull();
  });

  test('a range narrower than one shown step is a flat line at half height with one label: noise is not a trend', async () => {
    answers['/v1/weight-trend'] = ok(trendPoints([80.21, 80.24, 80.22, 80.26, 80.23]));
    await show();
    const weightChart = screen.getByTestId('weight-chart');
    expect(within(weightChart).getAllByTestId('weight-tick')).toHaveLength(1);
    const ys = vertices('weight-line').map((v) => v.y);
    expect(ys).toHaveLength(5);
    expect(new Set(ys).size).toBe(1);
    expect(ys[0]).toBe(66); // half way between the chart's top (14) and bottom (118)
  });

  test('a range of a step or more is drawn as it is', async () => {
    answers['/v1/weight-trend'] = ok(trendPoints([80.2, 80.3, 80.5]));
    await show();
    const ys = vertices('weight-line').map((v) => v.y);
    expect(new Set(ys).size).toBe(3);
    expect(within(screen.getByTestId('weight-chart')).getAllByTestId('weight-tick')).toHaveLength(2);
  });

  test('one point: its day, as the server gave it', async () => {
    answers['/v1/weight-trend'] = ok(trendPoints([80.2]));
    await show();
    expect(screen.getByTestId('weight-latest-day')).toHaveTextContent('Oct 15');
  });

  test('a chart has no extra day line (its last date is under the chart)', async () => {
    await show();
    expect(screen.queryByTestId('weight-latest-day')).toBeNull();
  });
});

describe('past updates (ADR-078 #2, Ek 3; ADR-286)', () => {
  beforeEach(() => {
    answers = weekTwelve();
  });

  test('a row never carries the update\'s sentence; one that moved nothing is its date and "Same plan"', async () => {
    answers['/v1/decisions'] = ok(decisionPage(['2026-10-19', '2026-10-12', '2026-10-05'].map((day, i) => decision(`c${3 - i}`, day, { application: { state: 'NOT_NEEDED' } }))));
    await show();
    expect(screen.queryByText(t('decision.continue.toward_goal.title'))).toBeNull();
    expect(screen.getAllByText(t('progress.updates.same'))).toHaveLength(3);
  });

  test('the latest 3, then "and N more" opens the rest in the same card (ADR-094 Ek 3 #7)', async () => {
    answers['/v1/decisions'] = ok(
      decisionPage(['2026-10-12', '2026-10-05', '2026-09-28', '2026-09-21', '2026-09-14'].map((day, i) => decision(`c${5 - i}`, day))),
    );
    await show();
    expect(screen.getAllByTestId(/^update-row-c/).map((r) => r.props.testID)).toEqual(['update-row-c5', 'update-row-c4', 'update-row-c3']);
    const more = screen.getByRole('button', { name: t('progress.calls.more', { count: 2 }) });
    expect(within(screen.getByTestId('section-updates')).getByText(t('progress.calls.more', { count: 2 }))).toBeOnTheScreen();
    await fireEvent.press(more);
    expect(screen.getAllByTestId(/^update-row-c/)).toHaveLength(5);
    expect(screen.queryByText(t('progress.calls.more', { count: 2 }))).toBeNull();
  });

  test('three updates or fewer: all of them, no "more"', async () => {
    answers['/v1/decisions'] = ok(decisionPage([decision('c3', '2026-10-19'), decision('c2', '2026-10-12'), decision('c1', '2026-10-05')]));
    await show();
    expect(screen.getAllByTestId(/^update-row-c/)).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /more/ })).toBeNull();
  });

  test('asked for as many as progress.json shows', async () => {
    await show();
    expect(mockQueries['/v1/decisions']).toEqual({ limit: 12 });
  });

  test('44 pt to touch', async () => {
    await show();
    const flat = Object.assign({}, ...[screen.getByTestId('update-row-c2').props.style].flat(2).filter(Boolean)) as { minHeight?: number };
    expect(flat.minHeight).toBeGreaterThanOrEqual(tokens.size.touch);
  });

  test('no update yet: no card', async () => {
    answers['/v1/decisions'] = ok(decisionPage([]));
    await show();
    expect(screen.queryByText(t('progress.updates.title'))).toBeNull();
  });

  test('before the first update there are none to list', async () => {
    answers = firstDay();
    await show();
    expect(screen.queryByText(t('progress.updates.title'))).toBeNull();
  });
});

describe('privacy (V1): nothing written, nothing about a photo, leaves the phone from this tab', () => {
  const KNOWN = [
    'GET /v1/training-progress',
    'GET /v1/consistency',
    'GET /v1/weigh-ins/summary',
    'GET /v1/workouts',
    'GET /v1/days',
    'GET /v1/targets/daily',
    'GET /v1/decisions',
    'GET /v1/weight-trend',
  ];

  test.each([
    ['the first days', firstDay],
    ['the 12th week', weekTwelve],
  ])('%s: only reads, only from the known list, with photos on the phone', async (_, scenario) => {
    answers = scenario();
    mockPhotoChecks = [{ takenOn: '2026-09-20', photos: { front: 'file:///docs/2026-09-20-front.jpg' } }];
    await show();
    await act(async () => mockFocus());
    expect(mockApiCalls.length).toBeGreaterThan(0);
    expect(mockApiCalls.filter((call) => !call.startsWith('GET '))).toEqual([]);
    expect(mockApiCalls.filter((call) => !KNOWN.includes(call))).toEqual([]);
  });

  test('pressing every button of the tab sends nothing either', async () => {
    jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    mockPhotoChecks = [{ takenOn: '2026-09-20', photos: { front: 'file:///docs/2026-09-20-front.jpg' } }];
    await show();
    mockApiCalls.length = 0;
    for (const button of screen.getAllByRole('button')) await fireEvent.press(button);
    expect(mockApiCalls.filter((call) => !call.startsWith('GET '))).toEqual([]);
  });
});

describe('photos (K-614) stay on the tab', () => {
  // ADR-220 #1: the starting photo is offered from the first day; the first weeks are not asked for it (no consent and offline alike).
  test('the photos card offers the starting photo on the first day, and the first weeks are not read for it', async () => {
    await show();
    expect(screen.getByTestId('photo-card')).toBeOnTheScreen();
    expect(screen.getByText(t('photos.start'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
    expect(mockApiCalls.filter((call) => call.includes('/v1/first-weeks'))).toEqual([]);
  });

  test('with photos, the window counts from the last one to today', async () => {
    mockPhotoChecks = [{ takenOn: '2026-08-01', photos: { front: 'file:///docs/2026-08-01-front.jpg' } }];
    await show();
    expect(screen.getByText(`${t('photos.open', { date: 'Aug 29' })} ${t('photos.guide')}`)).toBeOnTheScreen();
  });

  test('nothing about a photo is asked of the server', async () => {
    mockPhotoChecks = [{ takenOn: '2026-09-20', photos: { front: 'file:///docs/2026-09-20-front.jpg' } }];
    await show();
    expect(mockApiCalls.filter((c) => /photo/i.test(c))).toEqual([]);
  });
});

describe("the weight card's own way on", () => {
  beforeEach(() => {
    answers = weekTwelve();
  });

  // ADR-160 #4: "Your weigh-ins" stood alone between the cards; it is the weight card's own action, before the trend and after it.
  test.each([
    ['before the trend (the weigh-ins toward it)', () => firstDay()],
    ['with the chart', () => weekTwelve()],
  ])('Your weigh-ins is inside the weight card %s, and opens the list', async (_, read) => {
    answers = read();
    await show();
    const card = screen.getByTestId('section-weight');
    const link = within(card).getByRole('button', { name: t('weighIns.title') });
    await fireEvent.press(link);
    expect(mockPush).toHaveBeenLastCalledWith('/weigh-ins');
    expect(screen.getAllByRole('button', { name: t('weighIns.title') })).toHaveLength(1);
  });
});

describe('on the system (K-1045, T-8, ADR-070 Ek 2 #7, #8)', () => {
  const flatten = (node: Node) => (StyleSheet.flatten(node.props.style as never) ?? {}) as { backgroundColor?: string; fontSize?: number; fontWeight?: string; fontFamily?: string; color?: string };

  beforeEach(() => {
    answers = weekTwelve();
    mockPhotoChecks = [{ takenOn: '2026-09-20', photos: { front: 'file:///docs/2026-09-20-front.jpg' } }];
  });

  test('the sections are surface cards, as the target boxes above them (ADR-070 Ek 4, K-1054): strength, weight, updates (photos have their own ground, ADR-094 Ek 3 #2)', async () => {
    await show();
    for (const id of ['section-strength', 'section-weight', 'section-updates']) {
      expect(flatten(screen.getByTestId(id)).backgroundColor).toBe(palettes.light.surface);
    }
  });

  test('Delete all photos is a destructive text button after the primary, not beside it', async () => {
    // The window open (ADR-160 #3: Take photos comes with it).
    mockPhotoChecks = [{ takenOn: '2026-08-20', photos: { front: 'file:///docs/2026-08-20-front.jpg' } }];
    await show();
    const names = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string);
    const take = names.indexOf(t('photos.take'));
    const remove = names.indexOf(t('photos.delete'));
    expect(take).toBeGreaterThanOrEqual(0);
    expect(remove).toBeGreaterThan(take);
    const button = screen.getByRole('button', { name: t('photos.delete') });
    expect(flatten(button).backgroundColor).toBeUndefined();
    expect(flatten(within(button).getByText(t('photos.delete'))).color).toBe(palettes.light.warn);
    // Compare (when there is one) is between them; the primary keeps the cta.
    expect(flatten(screen.getByRole('button', { name: t('photos.take') })).backgroundColor).toBe(palettes.light.cta);
  });

});
