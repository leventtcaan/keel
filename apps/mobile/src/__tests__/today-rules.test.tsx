/**
 * What holds on Today whatever the week is (K-1591): the server's day and never the phone's, a call that is not open leaks nothing of
 * what it says, one way to weigh in, training shown without the health data consent. These were tested on the blocks that left Today
 * with K-1586; the page's own parts are in today-two-logs.test.tsx and this-week-screen.test.tsx.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved } from './support/saved';
import TodayScreen from '@/app/(tabs)/index';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

// An ordinary week: week 13 of the record, Friday 25 Dec 2026; the week began Monday 21 Dec.
const CONSISTENCY: Schemas['Consistency'] = {
  weekOf: '2026-12-21',
  training: { planned: 3, done: 2 },
  protein: { planned: 4, done: 3 },
  steps: { planned: 5, done: 5 },
  weighIns: { planned: 7, done: 6 },
  planned: 19,
  done: 16,
  percent: 84,
  record: { onTrackWeeks: 11, countedWeeks: 12, currentRun: 4, forgivenWeeks: 1 },
  weeks: [],
};
const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-21',
  action: { type: 'STOP_LOAD_INCREASE' } as Schemas['Decision']['action'],
  reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' } }],
  confidence: 'HIGH',
  nextReview: '2027-01-04',
  nextCallOn: '2026-12-28',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});
const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  today: '2026-12-25',
  weekOf: '2026-12-21',
  source: 'GENERATED',
  days: [
    { id: 'a', nameKey: 'programDays.full_body_a.name', weekday: 'MONDAY', exercises: [] },
    { id: 'b', nameKey: 'programDays.full_body_b.name', weekday: 'WEDNESDAY', exercises: [] },
    {
      id: 'c',
      nameKey: 'programDays.full_body_a.name',
      weekday: 'FRIDAY',
      exercises: [
        { exerciseId: 'squat', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 80, nextReps: 8 },
        { exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 72.5, nextReps: 9 },
        { exerciseId: 'lat_pulldown', baseSets: 3, sets: 3, reps: { min: 8, max: 12 }, targetRir: 1 },
        { exerciseId: 'plank', baseSets: 2, sets: 2, reps: { min: 30, max: 60 }, targetRir: 1 },
      ],
    },
  ],
  cardio: {
    source: 'GENERATED',
    minutes: 30,
    sessionsPerWeek: 3,
    sessions: [{ weekday: 'FRIDAY', place: 'AFTER_LIFT' }],
    doneThisWeek: 1,
    afterLiftOverLine: false,
  },
  week: [
    { programDayId: 'a', date: '2026-12-21', exerciseIds: [] },
    { programDayId: 'b', date: '2026-12-23', exerciseIds: [] },
    { programDayId: 'c', date: '2026-12-25', exerciseIds: ['squat', 'bench_press', 'lat_pulldown', 'plank'] },
  ],
};
const WORKOUTS: Schemas['Workout'][] = [
  { id: 'w1', clientId: 'c1', startedAt: '2026-12-21T12:00:00Z', endedAt: '2026-12-21T13:00:00Z', programDayId: 'a', sets: [] },
  { id: 'w2', clientId: 'c2', startedAt: '2026-12-23T12:00:00Z', endedAt: '2026-12-23T13:00:00Z', programDayId: 'b', sets: [] },
];
const WEIGH_INS = [{ id: 'x', clientId: 'cx', measuredAt: '2026-12-22T07:00:00Z', kg: 80.3, source: 'MANUAL' }];

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockPost: Answer = ok({});
let mockDeleteAnswer: Answer | 'offline' = { response: new Response(null, { status: 204 }) };
const mockDELETE = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockDeleteAnswer === 'offline') throw new TypeError('Network request failed');
  return mockDeleteAnswer;
});
const mockAdopt = jest.fn(async (_workout: Schemas['Workout']) => {});
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => mockPost);
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), navigate: (...args: unknown[]) => mockNavigate(...args) },
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));
const mockServices = {
  legalNotice: { waits: () => false, settle: async () => {}, forget: async () => {} }, // the texts' change (legal-notice.test.tsx)
  api: { GET: mockGET, POST: mockPOST, DELETE: mockDELETE },
  adoptWorkout: (workout: Schemas['Workout']) => mockAdopt(workout),
  syncHealth: jest.fn(async () => 0),
  queue: { drain: jest.fn(async () => {}) },
  report: () => {},
  reminders: { keepRestUntil: jest.fn(async () => {}), keepFirstCall: jest.fn(async () => {}), keepWeighInWeek: jest.fn(async () => {}), era: () => 0 },
  state: { keep: jest.fn(async () => {}), back: jest.fn(async () => {}) },
  opens: { previous: async () => null },
  // The phone's own records: a workout under way (K-405, K-961).
  workoutRecords: jest.fn(async (): Promise<unknown[]> => []),
  // The program the Train tab keeps for offline (K-405): none unless a test keeps one.
  training: { keptProgram: jest.fn(async (): Promise<Schemas['Program'] | null> => null) },
};
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => mockUnits,
}));
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
afterEach(() => {
  mockUnits = 'METRIC';
});

const REAL = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;
/** The phone's clock: only the date is fake, timers are real. */
const onPhone = (now: Date) => jest.useFakeTimers({ now, doNotFake: [...REAL] });
afterAll(() => jest.useRealTimers());

function ordinaryWeek() {
  onPhone(new Date(2026, 11, 25, 9, 0)); // Friday 25 Dec 2026, morning
  mockAnswers = {
    '/v1/consistency': ok(CONSISTENCY),
    '/v1/decisions/current': ok(decision()),
    '/v1/program': ok(PROGRAM),
    '/v1/workouts': ok(WORKOUTS),
    '/v1/weigh-ins': ok(WEIGH_INS),
    '/v1/first-weeks': refused(404, 'NOT_FOUND'),
  };
}
function firstWeek() {
  onPhone(new Date(2026, 9, 12, 9, 0)); // Monday 12 Oct 2026: onboarding finished today
  mockAnswers = {
    '/v1/consistency': refused(404, 'NOT_FOUND'),
    '/v1/decisions/current': refused(404, 'NOT_FOUND'),
    '/v1/program': ok({ ...PROGRAM, today: '2026-10-12', weekOf: '2026-10-12', week: [{ programDayId: 'b', date: '2026-10-14', exerciseIds: [] }, { programDayId: 'c', date: '2026-10-16', exerciseIds: [] }] }),
    '/v1/workouts': ok([]),
    '/v1/weigh-ins': ok([]),
    '/v1/first-weeks': ok({ week: 1, risk: [], readsRisk: false, training: true, firstCallOn: '2026-10-19' }),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockServices.training.keptProgram.mockImplementation(async () => null);
  mockPost = ok({});
  mockDeleteAnswer = { response: new Response(null, { status: 204 }) };
  ordinaryWeek();
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <TodayScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
// The first render compiles what it draws: paid once here, under its own budget (as today-screen.test.tsx).
beforeAll(async () => {
  ordinaryWeek();
  await show();
  await screen.unmount();
}, 30_000);
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const day = (date: string) => screen.getByTestId(`day-${date}`).props.accessibilityLabel as string;

describe('the week is the server\'s', () => {
  const logs = (from: string, to: string) => {
    expect(mockGET).toHaveBeenCalledWith('/v1/workouts', { params: { query: { from, to } } });
    expect(mockGET).toHaveBeenCalledWith('/v1/weigh-ins', { params: { query: { from, to } } });
  };

  test('Monday to Sunday, each day said with what it has; an empty day says nothing; the logs are read from its Monday to today', async () => {
    await show();
    expect(['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25', '2026-12-27'].map(day)).toEqual(['Monday, trained', 'Tuesday, logged', 'Thursday', 'Friday, planned, today', 'Sunday']);
    logs('2026-12-21', '2026-12-25');
  });

  test("past midnight on the phone, the user's calendar still on Friday: today is Friday, and the logs are read to it", async () => {
    onPhone(new Date(2026, 11, 26, 0, 30));
    await show();
    expect(day('2026-12-25')).toBe('Friday, planned, today');
    expect(day('2026-12-26')).not.toContain('today');
    logs('2026-12-21', '2026-12-25');
  });
});

test('without the health data consent the training still shows: it is not health data; no update, no weight number', async () => {
  for (const path of ['/v1/consistency', '/v1/decisions/current', '/v1/first-weeks', '/v1/weigh-ins', '/v1/weigh-ins/summary', '/v1/days/{day}/budget']) mockAnswers[path] = refused(403, 'CONSENT_REQUIRED');
  await show();
  expect(day('2026-12-21')).toBe('Monday, trained');
  expect(screen.getByTestId('today-card')).toBeOnTheScreen();
  expect(screen.queryByTestId('update-card')).toBeNull();
  expect(screen.getByText(t('thisWeek.weight.none'))).toBeOnTheScreen();
});

describe('Today says that an update waits, never what it says', () => {
  const words = ['label', 'plateau.title', 'plateau.body'].map((part) => t(`decision.stop_load_increase.${part}`));
  const noneOfIt = () => {
    const drawn = JSON.stringify(screen.toJSON());
    for (const word of words) expect(drawn).not.toContain(word);
  };

  test('one that comes with Pro (ADR-091 Ek 1): its card alone, no word of it, no price', async () => {
    mockAnswers['/v1/decisions/current'] = ok({ id: 'd1', madeOn: '2026-12-21', weekOf: '2026-12-21', nextCallOn: '2026-12-28', locked: true });
    await show();
    expect(within(screen.getByTestId('update-card')).getAllByRole('button')).toHaveLength(1);
    noneOfIt();
  });

  test('a change not in the plan yet: nothing is applied from here', async () => {
    mockAnswers['/v1/decisions/current'] = ok(decision({ application: { state: 'PENDING' } }));
    await show();
    noneOfIt();
    await press(t('thisWeek.update.see'));
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/weekly-update');
  });

  test('its questions open in a paused week: the way to them and "I\'m back", each once', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-12-22' });
    mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'STATE_STILL' }], answered: false });
    await show();
    expect(screen.getAllByRole('button', { name: t('today.state.back') })).toHaveLength(1);
    await press(t('thisWeek.update.see'));
    expect(mockNavigate).toHaveBeenCalledWith('/weekly-update');
  });
});

describe('one way to weigh in, whatever the week is (K-1557)', () => {
  const short: Schemas['WeighInWeek'] = { from: '2026-12-22', to: '2026-12-28', weighedDays: ['2026-12-22'], needed: 4 };
  test.each<[string, () => void]>([
    ['an ordinary week', () => {}],
    ['weigh-ins short', () => void (mockAnswers['/v1/consistency'] = ok({ ...CONSISTENCY, weighInWeek: short }))],
    ['the questions open', () => void (mockAnswers['/v1/check-ins/current'] = ok({ weekOf: '2026-12-28', questions: [{ kind: 'HUNGER' }], answered: false }))],
    ['a week paused', () => void (mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-12-22' }))],
    ['the first week', firstWeek],
  ])('%s', async (_name, set) => {
    set();
    await show();
    const doors = screen.getAllByRole('button', { name: /weigh/i }).filter((button) => button.props.accessibilityLabel !== t('thisWeek.weight.none'));
    expect(doors.map((button) => button.props.accessibilityLabel)).toEqual([t('thisWeek.weight.logLabel')]);
    await fireEvent.press(doors[0]);
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
  });
});
