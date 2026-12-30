/**
 * "Change today" (K-970, ADR-073 #5, Ek 3; prototype `#today`): today's session shorter, moved to tomorrow, or skipped
 * without a catch-up. The server changes it and the Train tab reads the week again; CONFLICT, no connection or our
 * failure says so on the sheet, and nothing is taken as changed. The short version offers no second short; a workout
 * of that day under way leaves only the short version (the server refuses a move or a skip then).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import TodayChangeScreen from '@/app/today-change';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { SavedProvider, useSavedChanges } from '@/saved/saved';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import type { TrainData } from '@/train/trainData';

type Schemas = components['schemas'];

const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  source: 'GENERATED',
  days: [{ id: 'a', nameKey: 'programDays.upper_a.name', weekday: 'TUESDAY', exercises: [{ exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1 }] }],
  // Today on the user's calendar is the server's (Program.today, K-995), never the phone's clock.
  today: '2026-09-29',
  week: [{ programDayId: 'a', date: '2026-09-29', exerciseIds: ['bench_press'] }],
};
let mockData: TrainData;
let mockRecords: LocalRecord[] = [];
let mockAnswer: () => unknown;
const mockPost = jest.fn(async (..._args: unknown[]) => mockAnswer());
// The user's check-in day: the day that "reads what happened" after a skip (user test 10 Oct).
let mockCheckInDay: Schemas['Weekday'] | null = 'MONDAY';
const mockServices = {
  legalNotice: { waits: () => false, settle: async () => {}, forget: async () => {} }, // the texts' change (legal-notice.test.tsx)
  api: {
    POST: (...args: unknown[]) => mockPost(...args),
    GET: async (path: string) =>
      path === '/v1/profile' && mockCheckInDay !== null ? { data: { schedule: { checkInDay: mockCheckInDay } }, response: { status: 200 } } : { response: { status: 404 } },
  },
  training: { read: async () => mockData },
  workoutRecords: async () => mockRecords,
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = { day: 'a' };
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), replace: (...args: unknown[]) => mockReplace(...args) },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));

beforeAll(() => {
  // Tuesday 29 Sep 2026 on the phone's calendar.
  jest.useFakeTimers({
    now: new Date(2026, 8, 29, 9, 0),
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
  });
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  jest.clearAllMocks();
  mockData = { program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: [] }, kept: false };
  mockRecords = [];
  mockParams = { day: 'a' };
  mockCheckInDay = 'MONDAY';
  mockAnswer = () => ({ data: PROGRAM, response: { status: 200 } });
});

const show = () =>
  render(
    <ThemeProvider>
      <TodayChangeScreen />
    </ThemeProvider>,
  );

test('the three changes, each saying what it does: no catch-up for a skip', async () => {
  await show();
  expect(await screen.findByText('Short on time')).toBeTruthy();
  expect(screen.getByText('Move it')).toBeTruthy();
  expect(screen.getByText('Skip today')).toBeTruthy();
  expect(await screen.findByText("No catch-up, Monday's update reads the week.")).toBeTruthy();
});

test("skip: the day that reads what happened is the user's check-in day (user test 10 Oct)", async () => {
  mockCheckInDay = 'SUNDAY';
  await show();
  expect(await screen.findByText("No catch-up, Sunday's update reads the week.")).toBeTruthy();
  expect(screen.queryByText(/Monday/)).toBeNull();
});

test('skip, the check-in day not known (profile not read): no day is made up', async () => {
  mockCheckInDay = null;
  await show();
  expect(await screen.findByText(t('todayChange.skip.bodyNoDay'))).toBeTruthy();
  expect(screen.queryByText(/reads the week/)).toBeNull();
});

test.each([
  ['Short on time', 'SHORT'],
  ['Move it', 'MOVE'],
  ['Skip today', 'SKIP'],
])("%s goes to the server for today's session, and the sheet closes on its answer", async (row, change) => {
  await show();
  await fireEvent.press(await screen.findByText(row));
  expect(mockPost).toHaveBeenCalledWith('/v1/program/today', { body: { programDayId: 'a', change } });
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test.each([
  [409, 'todayChange.conflict'],
  [500, 'todayChange.failed'],
])('the server answering %i says why on the sheet, which stays', async (status, key) => {
  mockAnswer = () => ({ error: { code: 'X' }, response: { status } });
  await show();
  await fireEvent.press(await screen.findByText('Move it'));
  expect(await screen.findByText(t(key))).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});

test('two taps while the answer is on its way send the change once', async () => {
  let answer: (value: unknown) => void = () => undefined;
  mockAnswer = () => new Promise((resolve) => (answer = resolve));
  await show();
  const move = await screen.findByText('Move it');
  await fireEvent.press(move);
  await fireEvent.press(move);
  await fireEvent.press(screen.getByText('Skip today'));
  expect(mockPost).toHaveBeenCalledTimes(1);
  await act(async () => answer({ data: PROGRAM, response: { status: 200 } }));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('an answer that comes after the sheet has gone closes nothing: another screen may be up', async () => {
  let answer: (value: unknown) => void = () => undefined;
  mockAnswer = () => new Promise((resolve) => (answer = resolve));
  const { rerender } = await show();
  await fireEvent.press(await screen.findByText('Move it'));
  // The sheet goes (another screen takes its place) before the answer comes.
  await rerender(<ThemeProvider>{null}</ThemeProvider>);
  await act(async () => answer({ data: PROGRAM, response: { status: 200 } }));
  expect(mockBack).not.toHaveBeenCalled();
});

test.each([
  ['Skip today', null, 'todayChange.started'],
  ['Short on time', null, 'train.dayChanged'],
  ['Full workout', { short: true }, 'train.dayChanged'],
] as const)('a refusal (409) says what it was for %s', async (row, extra, key) => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week: [{ ...PROGRAM.week![0], ...(extra ?? {}) }] } } };
  mockAnswer = () => ({ error: { code: 'CONFLICT' }, response: { status: 409 } });
  await show();
  await fireEvent.press(await screen.findByText(row));
  expect(await screen.findByText(t(key))).toBeTruthy();
});

test('no connection says so', async () => {
  mockAnswer = () => {
    throw new TypeError('Network request failed');
  };
  await show();
  await fireEvent.press(await screen.findByText('Skip today'));
  expect(await screen.findByText(t('todayChange.offline'))).toBeTruthy();
});

test('the short version already: no second short; Full workout brings every move back', async () => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week: [{ ...PROGRAM.week![0], short: true }] } } };
  await show();
  expect(await screen.findByText(t('todayChange.shortNow'))).toBeTruthy();
  expect(screen.getByText('Full workout')).toBeTruthy();
  expect(screen.queryByText('Short on time')).toBeNull();
  expect(screen.getByText('Move it')).toBeTruthy();
  await fireEvent.press(screen.getByText('Full workout'));
  expect(mockPost).toHaveBeenCalledWith('/v1/program/today', { body: { programDayId: 'a', change: 'FULL' } });
});

test("today is the server's day: the phone's clock on another day changes nothing", async () => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, today: '2026-09-30', week: [{ ...PROGRAM.week![0], date: '2026-09-30' }] } } };
  await show();
  expect(await screen.findByText('Move it')).toBeTruthy();
});

describe('"Move it" says beforehand what it would do (the server\'s movePreview)', () => {
  const DAYS: Schemas['ProgramDay'][] = [
    PROGRAM.days[0],
    { id: 'b', name: 'Pull', weekday: 'WEDNESDAY', exercises: [] },
    { id: 'c', name: 'Legs', weekday: 'THURSDAY', exercises: [] },
  ];
  const withPreview = (movePreview: Schemas['MovePreview']) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: DAYS, week: [{ ...PROGRAM.week![0], movePreview }] } } };
  };

  test('one session to tomorrow: the day it goes to', async () => {
    withPreview({ shifts: [{ programDayId: 'a', date: '2026-09-30' }] });
    await show();
    expect(await screen.findByText('To Wed')).toBeTruthy();
  });

  test('the week re-laid: each session that shifts, on its new day', async () => {
    withPreview({
      shifts: [
        { programDayId: 'a', date: '2026-09-30' },
        { programDayId: 'b', date: '2026-10-01' },
        { programDayId: 'c', date: '2026-10-02' },
      ],
    });
    await show();
    expect(await screen.findByText('Shifts: Wed · Upper A, Thu · Pull, Fri · Legs')).toBeTruthy();
  });

  test.each([
    ['PAST_SUNDAY', 'todayChange.moveConflict.PAST_SUNDAY'],
    ['STARTED', 'todayChange.moveConflict.STARTED'],
  ] as const)('a move the server would refuse (%s): off, and why', async (conflict, key) => {
    withPreview({ shifts: [], conflict });
    await show();
    expect(await screen.findByText(t(key))).toBeTruthy();
    await fireEvent.press(screen.getByText('Move it'));
    expect(mockPost).not.toHaveBeenCalled();
  });
});

test('skipped today and undoable: Undo, the one change left', async () => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week: [{ ...PROGRAM.week![0], skipped: true, undoable: true }] } } };
  await show();
  await fireEvent.press(await screen.findByText(t('todayChange.undo.title')));
  expect(mockPost).toHaveBeenCalledWith('/v1/program/today', { body: { programDayId: 'a', change: 'UNDO' } });
  expect(screen.queryByText('Move it')).toBeNull();
});

test("a workout of today's session open on another phone (the server says so): no move or skip either", async () => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week: [{ ...PROGRAM.week![0], workout: { id: 'w9', state: 'OPEN' } }] } } };
  await show();
  expect(await screen.findByText(t('todayChange.started'))).toBeTruthy();
  expect(screen.queryByText('Move it')).toBeNull();
  expect(screen.queryByText('Skip today')).toBeNull();
});

test("today's session done (the server says so): it says so, and nothing is left to change", async () => {
  mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week: [{ ...PROGRAM.week![0], workout: { id: 'w1', state: 'DONE' } }] } } };
  await show();
  expect(await screen.findByText(t('train.doneToday'))).toBeTruthy();
  expect(screen.queryByText('Short on time')).toBeNull();
  expect(screen.queryByText('Move it')).toBeNull();
  expect(screen.queryByText('Skip today')).toBeNull();
});

test("a workout of today's session under way: only the short version is left", async () => {
  mockRecords = [
    {
      seq: 1,
      clientId: 'w1',
      kind: 'workout',
      parentClientId: null,
      body: { clientId: 'w1', startedAt: '2026-09-29T08:00:00Z', programDayId: 'a' },
      state: 'PENDING',
      serverId: null,
      serverBody: null,
      errorCode: null,
    },
  ];
  await show();
  expect(await screen.findByText(t('todayChange.started'))).toBeTruthy();
  expect(screen.getByText('Short on time')).toBeTruthy();
  expect(screen.queryByText('Move it')).toBeNull();
  expect(screen.queryByText('Skip today')).toBeNull();
});

test('"Gym is busy" asks which move is taken, for today only', async () => {
  await show();
  await fireEvent.press(await screen.findByText('Gym is busy'));
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/swap', params: { day: 'a', scope: 'today' } });
  expect(mockPost).not.toHaveBeenCalled();
});

test("a day that is not today's session has nothing to change", async () => {
  mockParams = { day: 'other' };
  await show();
  expect(await screen.findByText(t('todayChange.none'))).toBeTruthy();
  expect(screen.queryByText('Move it')).toBeNull();
  await fireEvent.press(screen.getByText(t('todayChange.close')));
  expect(mockBack).toHaveBeenCalled();
});

test('closing the sheet tells the tabs to read again (K-1065): a sheet over a tab does not give it its focus back', async () => {
  const counts: number[] = [];
  function Tab() {
    counts.push(useSavedChanges());
    return null;
  }
  const tree = (open: boolean) => (
    <ThemeProvider>
      <SavedProvider>
        <Tab />
        {open ? <TodayChangeScreen /> : null}
      </SavedProvider>
    </ThemeProvider>
  );
  const view = await render(tree(true));
  await screen.findByText('Move it');
  expect(counts.at(-1)).toBe(0);
  await view.rerender(tree(false));
  expect(counts.at(-1)).toBe(1);
});
