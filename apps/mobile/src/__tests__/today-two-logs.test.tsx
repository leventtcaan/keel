/**
 * Today (K-1586, ADR-286): the two things one logs, a tap away, and weight. The weekly update is there only when there is one to open;
 * nothing else is a card.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import TodayScreen from '@/app/(tabs)/index';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const move = (exerciseId: string, extra: Partial<Schemas['PlannedExercise']> = {}): Schemas['PlannedExercise'] => ({ exerciseId, baseSets: 3, sets: 3, reps: { min: 8, max: 10 }, targetRir: 1, ...extra });
const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  today: '2026-12-25',
  weekOf: '2026-12-21',
  source: 'GENERATED',
  days: [
    { id: 'a', nameKey: 'programDays.full_body_a.name', weekday: 'MONDAY', exercises: [] },
    {
      id: 'c',
      nameKey: 'programDays.full_body_b.name',
      weekday: 'FRIDAY',
      exercises: [
        move('squat', { nextLoadKg: 80, nextReps: 8, lastBestSet: { loadKg: 77.5, reps: 8 } as Schemas['PlannedExercise']['lastBestSet'] }),
        move('bench_press', { nextLoadKg: 60, nextReps: 9, lastBestSet: { loadKg: 60, reps: 8 } as Schemas['PlannedExercise']['lastBestSet'] }),
        move('lat_pulldown'),
        move('plank'),
      ],
    },
  ],
  week: [
    { programDayId: 'a', date: '2026-12-21', exerciseIds: [] },
    { programDayId: 'c', date: '2026-12-25', exerciseIds: ['squat', 'bench_press', 'lat_pulldown', 'plank'] },
  ],
} as unknown as Schemas['Program'];
const range = (n: number) => ({ low: n, high: n });
const BUDGET: Schemas['DayBudget'] = {
  day: '2026-12-25',
  targetKcal: 2300,
  targetProteinG: 160,
  eaten: { kcal: range(1371), proteinG: range(84), carbsG: range(131), fatG: range(29) },
  left: { kcal: range(929), proteinG: range(76) },
} as Schemas['DayBudget'];
const call = (state: string) => ({
  id: 'd1', madeOn: '2026-12-21', action: { type: 'STOP_LOAD_INCREASE' }, reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' } }], confidence: 'HIGH',
  nextReview: '2027-01-04', nextCallOn: '2026-12-28', copyKey: 'decision.stop_load_increase.plateau', application: { state }, declinable: true, changes: [],
});

let mockAnswers: Record<string, Answer> = {};
const mockGo = jest.fn();
const mockServices = {
  legalNotice: { waits: () => false, settle: async () => {}, forget: async () => {} }, // the texts' change (legal-notice.test.tsx)
  api: { GET: async (path: string) => mockAnswers[path] ?? refused(404, 'NOT_FOUND'), POST: jest.fn(), DELETE: jest.fn() },
  adoptWorkout: async () => {},
  syncHealth: async () => ({ weighIns: 0, stepsToday: 6200 }),
  queue: { drain: async () => {} },
  report: () => {},
  reminders: { keepRestUntil: async () => {}, keepFirstCall: async () => {}, keepWeighInWeek: async () => {}, era: () => 0 },
  state: { keep: async () => {}, back: async () => {} },
  opens: { previous: async () => null },
  workoutRecords: async () => [],
  training: { keptProgram: async () => null },
};
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockGo('push', to), navigate: (to: unknown) => mockGo('navigate', to) },
  useRouter: () => ({ push: mockGo }),
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(() => effect(), [effect]),
}));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

const ordinary = () => ({
  '/v1/program': ok(PROGRAM),
  '/v1/decisions/current': ok(call('APPLIED')),
  '/v1/workouts': ok([{ id: 'w1', clientId: 'c1', startedAt: '2026-12-21T12:00:00Z', endedAt: '2026-12-21T13:00:00Z', programDayId: 'a', sets: [] }]),
  '/v1/weigh-ins': ok([]),
  '/v1/days/{day}/budget': ok(BUDGET),
  '/v1/targets': ok({ targetKcal: 2300, proteinG: 160, carbsG: 195, fatG: 70, stepsPerDay: 8000 }),
  '/v1/weigh-ins/summary': ok({ weighInCount: 9, trendMinWeighIns: 7, trendReady: true }),
  '/v1/weight-trend': ok([{ day: '2026-12-18', kg: 84.6 }, { day: '2026-12-25', kg: 84.2 }]),
});
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 25, 9, 0), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  mockAnswers = ordinary();
  mockGo.mockClear();
});
afterAll(() => jest.useRealTimers());

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <TodayScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const p = palettes.light;

test("the week: a day trained is filled with a tick, today is outlined, any other is its number; nothing says missed", async () => {
  await show();
  expect(screen.getByTestId('mark-2026-12-21')).toHaveStyle({ backgroundColor: p.cta });
  expect(within(screen.getByTestId('day-2026-12-21')).getByTestId('tick')).toBeOnTheScreen();
  expect(screen.getByTestId('mark-2026-12-25')).toHaveStyle({ borderColor: p.text, backgroundColor: p.surface });
  expect(within(screen.getByTestId('day-2026-12-23')).getByText('23')).toBeOnTheScreen();
  expect(screen.queryByText(/missed/i)).toBeNull();
});

test('the workout: its name, how much it is, three moves with their weights, an arrow only where one went up, and Start workout', async () => {
  await show();
  const card = within(screen.getByTestId('today-card'));
  expect(card.getByRole('header', { name: t('programDays.full_body_b.name') })).toBeOnTheScreen();
  expect(card.getByTestId('today-size')).toHaveTextContent(/^4 exercises · \d+ min$/);
  const squat = within(screen.getByTestId('move-squat'));
  expect(squat.getByText('80 kg')).toBeOnTheScreen();
  expect(squat.getByText('3 × 8')).toBeOnTheScreen();
  expect(screen.getByTestId('move-squat').props.accessibilityLabel).toContain('80 kg × 8');
  // The arrow is said, not only drawn; a weight held says nothing of it.
  expect(screen.getByTestId('move-squat').props.accessibilityLabel).toContain(t('workout.raisedLabel', { load: '2.5 kg' }));
  expect(screen.getByTestId('move-bench_press').props.accessibilityLabel).not.toContain(t('workout.raisedLabel', { load: '' }).trim());
  expect(card.getByText('1 more exercise')).toBeOnTheScreen();
  await fireEvent.press(card.getByRole('button', { name: t('thisWeek.today.startLabel', { session: t('programDays.full_body_b.name') }) }));
  expect(mockGo).toHaveBeenLastCalledWith('push', { pathname: '/workout', params: { day: 'c' } });
});

test('the food: the calories left, the three macros, and Log food', async () => {
  await show();
  const food = within(screen.getByTestId('food-line'));
  expect(food.getByText('929')).toBeOnTheScreen();
  expect(food.getByText(t('thisWeek.food.kcalLeft'))).toBeOnTheScreen();
  expect(screen.getByTestId('today-protein')).toHaveTextContent(/84.*160/);
  expect(screen.getByTestId('today-carbs')).toHaveTextContent(/131.*195/);
  expect(screen.getByTestId('today-fat')).toHaveTextContent(/29.*70/);
  await fireEvent.press(food.getByRole('button', { name: t('thisWeek.food.logLabel') }));
  expect(mockGo).toHaveBeenLastCalledWith('push', '/meal');
});

test('the weight: the trend, what it moved, the steps the phone counted, and Log', async () => {
  await show();
  const row = within(screen.getByTestId('weight-row'));
  expect(row.getByText('84.2 kg')).toBeOnTheScreen();
  expect(row.getByTestId('today-steps')).toHaveTextContent('6,200 of 8,000 steps');
  await fireEvent.press(row.getByRole('button', { name: t('thisWeek.weight.logLabel') }));
  expect(mockGo).toHaveBeenLastCalledWith('push', '/weigh-in');
});

test('an account with nothing yet still has the ways in: an empty workout, Log food, Log weight', async () => {
  mockAnswers = {};
  await show();
  for (const name of [t('workout.empty.start'), t('thisWeek.food.logLabel'), t('thisWeek.weight.logLabel')]) expect(screen.getByRole('button', { name })).toBeOnTheScreen();
  expect(screen.getByText(t('thisWeek.weight.none'))).toBeOnTheScreen();
  expect(screen.queryByTestId('today-steps')).toBeNull();
});

describe('no program: the first button is what the person said they came for', () => {
  const profile = (programChoice: string) => ok({ programChoice, schedule: { checkInDay: 'MONDAY' } });
  const names = () =>
    within(screen.getByTestId('build-program-card'))
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel);

  test('"Just log": an empty workout first, building a program after it', async () => {
    mockAnswers = { '/v1/profile': profile('BRING_MY_OWN') };
    await show();
    expect(names()).toEqual([t('workout.empty.start'), t('buildProgram.action')]);
  });

  test('a program wanted and not there: building it stays first', async () => {
    mockAnswers = { '/v1/profile': profile('BUILD_ONE_FOR_ME') };
    await show();
    expect(names()).toEqual([t('buildProgram.action'), t('workout.empty.start')]);
  });
});

test('the program could not be read and none is kept: a workout still starts, and nothing says to build a program', async () => {
  mockAnswers['/v1/program'] = refused(500, 'INTERNAL');
  await show();
  await fireEvent.press(within(screen.getByTestId('empty-workout-card')).getByRole('button', { name: t('workout.empty.start') }));
  expect(mockGo).toHaveBeenLastCalledWith('push', { pathname: '/workout', params: { empty: '1' } });
  expect(screen.queryByTestId('build-program-card')).toBeNull();
});

describe('the weekly update: a card only when there is one to open', () => {
  test.each([
    ['its questions are open', { '/v1/check-ins/current': ok({ weekOf: '2026-12-21', questions: [{ kind: 'ADHERENCE' }], answered: false }) }],
    ['a change not in the plan yet', { '/v1/decisions/current': ok(call('PENDING')) }],
    ['one that comes with Pro', { '/v1/decisions/current': ok({ id: 'd1', madeOn: '2026-12-21', weekOf: '2026-12-21', nextCallOn: '2026-12-28', locked: true }) }],
  ])('%s: the card opens the update, on its one screen (K-1589)', async (_name, answers) => {
    Object.assign(mockAnswers, answers);
    await show();
    await fireEvent.press(within(screen.getByTestId('update-card')).getByRole('button', { name: t('thisWeek.update.see') }));
    expect(mockGo).toHaveBeenLastCalledWith('navigate', '/weekly-update');
  });

  test.each(['APPLIED', 'NOT_NEEDED', 'DECLINED'])('%s: no card', async (state) => {
    mockAnswers['/v1/decisions/current'] = ok(call(state));
    await show();
    expect(screen.queryByTestId('update-card')).toBeNull();
  });

  test('none made yet: no card, no word of it', async () => {
    mockAnswers['/v1/decisions/current'] = refused(404, 'NOT_FOUND');
    await show();
    expect(screen.queryByTestId('update-card')).toBeNull();
    expect(screen.queryByText(/call/i)).toBeNull();
  });
});
