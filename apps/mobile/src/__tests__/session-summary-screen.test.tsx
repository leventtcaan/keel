/**
 * A finished session, opened from the Train tab (K-1488; Levent, real use: "after End workout I can't see how long the session took
 * or what I logged"). Its day, when it started and ended, its active time with the pause left out and said, every move with its sets
 * as done (load × reps, a warm-up marked, the reps in reserve), and Edit into the existing correction once the server has it.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import SessionSummaryScreen from '@/app/session-summary';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { formatTime } from '@/copy/format';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import { weekdayDate } from '@/today/today';
import { setLeftText } from '@/train/session';

type Schemas = components['schemas'];

const move = (id: string, load: Schemas['Exercise']['load'] = 'EXTERNAL'): Schemas['Exercise'] => ({
  id,
  nameKey: `exercises.${id}.name`,
  kind: 'COMPOUND',
  muscles: [],
  alternatives: [],
  load,
  equipment: 'BARBELL',
  unilateral: false,
  setupFields: [],
});
const CATALOG = [move('bench_press'), move('push_up', 'BODYWEIGHT')];
const PROGRAM = {
  id: 'p1',
  source: 'GENERATED',
  days: [{ id: 'a', nameKey: 'programDays.upper_a.name', weekday: 'TUESDAY', exercises: [] }],
} as unknown as Schemas['Program'];

const STARTED = new Date(2026, 8, 29, 7, 0);
const ENDED = new Date(2026, 8, 29, 8, 0);
const WORKOUT: Schemas['Workout'] = {
  id: 'srv-w1',
  clientId: 'w1',
  startedAt: STARTED.toISOString(),
  endedAt: ENDED.toISOString(),
  pausedSeconds: 600,
  programDayId: 'a',
  note: 'Felt strong',
  sets: [
    { id: 'x1', clientId: 's1', exerciseId: 'bench_press', setType: 'WARM_UP', loadKg: 40, reps: 8, side: 'BOTH' },
    { id: 'x2', clientId: 's2', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 80, reps: 6, rir: 2, side: 'BOTH' },
    { id: 'x3', clientId: 's3', exerciseId: 'push_up', setType: 'WORKING', loadKg: 0, reps: 15, side: 'BOTH' },
  ],
};

let mockWorkouts: Schemas['Workout'][] = [WORKOUT];
let mockRecords: LocalRecord[] = [];
let mockParam = 'w1';
const mockRecent = jest.fn(async (_api: unknown, _from: string, _to: string) => ({ read: { state: 'ready' as const, value: mockWorkouts }, kept: false }));
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useLocalSearchParams: () => ({ workout: mockParam }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));
const mockServices = {
  api: { GET: jest.fn() },
  training: {
    recent: mockRecent,
    read: async () => ({ program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: CATALOG }, kept: false }),
    own: async () => [],
  },
  workoutRecords: async () => mockRecords,
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 8, 30, 9, 0),
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.clearAllMocks();
  mockWorkouts = [WORKOUT];
  mockRecords = [];
  mockParam = 'w1';
});

async function show() {
  await render(
    <ThemeProvider>
      <SessionSummaryScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}

test('its day, its start and end, its active time with the pause left out and said', async () => {
  await show();
  expect(screen.getByRole('header', { name: weekdayDate('2026-09-29') })).toBeOnTheScreen();
  expect(screen.getByText(t('programDays.upper_a.name'))).toBeOnTheScreen();
  const time = within(screen.getByTestId('session-time'));
  expect(time.getByText(t('doneSession.time', { start: formatTime(STARTED), end: formatTime(ENDED) }))).toBeOnTheScreen();
  // K1 (K-1513): was "its active time as '50 min active' inside the time card". The key numbers are three tiles up front now.
  // An hour long, ten minutes paused: fifty active; two work sets (the warm-up is not counted) over two moves.
  expect(screen.getByLabelText(t('doneSession.activeLabel', { minutes: 50 }))).toBeOnTheScreen();
  expect(within(screen.getByTestId('tile-minutes')).getByText('50')).toBeOnTheScreen();
  expect(within(screen.getByTestId('tile-sets')).getByText('2')).toBeOnTheScreen();
  expect(within(screen.getByTestId('tile-moves')).getByText('2')).toBeOnTheScreen();
  expect(time.getByText(t('doneSession.paused', { minutes: 10 }))).toBeOnTheScreen();
  expect(screen.getByText('Felt strong')).toBeOnTheScreen();
  expect(mockRecent).toHaveBeenCalledWith(mockServices.api, '2026-09-21', '2026-09-30');
});

test('pushed under the system header: no top inset of its own, so the title sits right under the back button', async () => {
  await show();
  const edges = screen.getByTestId('screen').props.edges;
  expect(edges).toMatchObject({ bottom: 'additive' });
  expect(edges.top).not.toBe('additive');
});

test('never paused: no pause line', async () => {
  mockWorkouts = [{ ...WORKOUT, pausedSeconds: 0 }];
  await show();
  // K1 (K-1513): was "the active time inside the time card"; it is a tile now.
  expect(within(screen.getByTestId('tile-minutes')).getByText('60')).toBeOnTheScreen();
  expect(screen.queryByText(t('doneSession.paused', { minutes: 0 }))).toBeNull();
});

// K1 (K-1513): was "every move with its sets as done" with all sets always shown. Moves are folded rows now: the same expectations,
// once the move is unfolded.
test('every move with its sets as done: a warm-up marked, a work set with its reps in reserve, the body alone', async () => {
  await show();
  expect(screen.queryByText(setLeftText(t('workout.set', { load: '80 kg', reps: 6 }), 2))).toBeNull();
  await fireEvent.press(screen.getByTestId('move-bench_press-toggle'));
  await fireEvent.press(screen.getByTestId('move-push_up-toggle'));
  const bench = within(screen.getByTestId('move-bench_press'));
  expect(bench.getByText(t('exercises.bench_press.name'))).toBeOnTheScreen();
  expect(bench.getByText(t('history.warmUp', { set: t('workout.set', { load: '40 kg', reps: 8 }) }))).toBeOnTheScreen();
  expect(bench.getByText(setLeftText(t('workout.set', { load: '80 kg', reps: 6 }), 2))).toBeOnTheScreen();
  const pushUp = within(screen.getByTestId('move-push_up'));
  expect(pushUp.getAllByText(t('workout.bodyweight', { reps: 15 })).length).toBeGreaterThan(0);
});

test('a move is a folded row with its sets and best set; a tap unfolds it, another folds it', async () => {
  await show();
  const row = screen.getByTestId('move-bench_press-toggle');
  expect(row.props.accessibilityState).toMatchObject({ expanded: false });
  expect(screen.getByText(t('doneSession.moveLine', { sets: t('doneSession.moveSets.one', { count: 1 }), best: t('workout.set', { load: '80 kg', reps: 6 }) }))).toBeOnTheScreen();
  await fireEvent.press(row);
  expect(screen.getByTestId('move-bench_press-toggle').props.accessibilityState).toMatchObject({ expanded: true });
  expect(screen.getByText(t('history.warmUp', { set: t('workout.set', { load: '40 kg', reps: 8 }) }))).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('move-bench_press-toggle'));
  expect(screen.queryByText(t('history.warmUp', { set: t('workout.set', { load: '40 kg', reps: 8 }) }))).toBeNull();
});

test('Edit opens the existing correction of the server session', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('doneSession.edit') }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout-edit', params: { workout: 'srv-w1' } });
});

test('a session finished on the phone and not sent yet: shown from the phone, editing waits for the server', async () => {
  mockWorkouts = [];
  mockParam = 'w-new';
  const record = (seq: number, clientId: string, kind: string, parentClientId: string | null, body: unknown): LocalRecord => ({
    seq,
    clientId,
    kind,
    parentClientId,
    body,
    state: 'PENDING',
    serverId: null,
    serverBody: null,
    errorCode: null,
  });
  mockRecords = [
    record(1, 'w-new', 'workout', null, { clientId: 'w-new', startedAt: STARTED.toISOString() }),
    record(2, 's-new', 'set', 'w-new', { clientId: 's-new', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8 }),
    record(3, 'f-new', 'finish', 'w-new', { endedAt: new Date(STARTED.getTime() + 35 * 60_000).toISOString() }),
  ];
  await show();
  expect(screen.getByText(t('doneSessions.workout'))).toBeOnTheScreen();
  // K1 (K-1513): was "'35 min active' text"; it is the minutes tile now.
  expect(within(screen.getByTestId('tile-minutes')).getByText('35')).toBeOnTheScreen();
  expect(screen.getByText(t('doneSession.editLater'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('doneSession.edit') })).toBeNull();
});

test('a session not on this phone: said, nothing else', async () => {
  mockParam = 'gone';
  await show();
  expect(screen.getByText(t('doneSession.missing'))).toBeOnTheScreen();
});

test('no ad ids, as shipped (K-1554): the summary asks nothing about ads and draws none', async () => {
  await show();
  expect(screen.getByText(t('doneSession.edit'))).toBeOnTheScreen();
  expect(screen.queryByTestId('summary-ad')).toBeNull();
  expect(mockServices.api.GET).not.toHaveBeenCalled();
});
