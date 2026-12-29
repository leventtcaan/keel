/**
 * Progress (K-1589, ADR-286): "is it working?", in six parts and this order: the week, the weight, the three lifts done most, the
 * calories by week, the photos, the past updates. No headline of a verdict, no signals, no muscle map. The numbers are the server's;
 * the phone only adds up a week and takes its average.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import ProgressScreen from '@/app/(tabs)/progress';
import StrengthScreen from '@/app/strength';
import { t } from '@/copy';
import { calorieWeeks, weekTraining } from '@/progress/weeks';
import { ThemeProvider } from '@/theme/theme';
import { exerciseName } from '@/train/program';
import { tokens } from '@/theme/tokens';

import { consistency, decision, decisionPage, lift, liftWeeks, summary, trendPoints, training } from './support/progressFixtures';

const mockPush = jest.fn();
let mockParams: { exercise?: string } = {};
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to) },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));

type Answer = { data: unknown } | { status: number; code: string } | 'offline';
let answers: Record<string, Answer>;
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = answers[path] ?? { status: 404, code: 'NOT_FOUND' };
  if (answer === 'offline') throw new TypeError('Network request failed');
  if ('data' in answer) return { data: answer.data, response: new Response(null, { status: 200 }) };
  return { error: { code: answer.code, message: 'x' }, response: new Response(null, { status: answer.status }) };
});
const mockRemindersOff = { enabled: false, cue: '' };
const mockServices = {
  paidAccess: async () => 'locked' as const,
  api: { GET: mockGET },
  photos: { checks: async () => [], forget: async () => {} },
  reminders: { current: () => mockRemindersOff, subscribe: () => () => {}, keepPhotoLast: async () => {} },
  training: { read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: [] }, kept: false }), own: async () => [] },
  syncHealth: async () => ({ weighIns: 0, stepsToday: null }),
  queue: { drain: async () => {} },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeAll(() => {
  // Thursday: the week began on Monday, Oct 12.
  jest.useFakeTimers({
    now: new Date(2026, 9, 15, 12, 0),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

const ok = (data: unknown): Answer => ({ data });
const set = (reps = 8, setType = 'WORKING') => ({ id: 's', exerciseId: 'squat', setType, loadKg: 100, reps });
const workout = (startedAt: string, sets: unknown[], ended = true) => ({ id: startedAt, clientId: startedAt, startedAt, sets, ...(ended ? { endedAt: startedAt } : {}) });
const ate = (day: string, low: number, high = low) => ({ day, meals: 2, eaten: { kcal: { low, high }, proteinG: { low: 0, high: 0 }, carbsG: { low: 0, high: 0 }, fatG: { low: 0, high: 0 } } });
const CHANGE = { application: { state: 'APPLIED' as const }, action: { type: 'ADJUST_CALORIES' } as never, changes: [{ what: 'CALORIES' as const, before: { targetKcal: 2050 }, after: { targetKcal: 1900 } }] };
const DECLINED = { ...CHANGE, application: { state: 'DECLINED' as const }, changes: [{ ...CHANGE.changes[0], inForce: { targetKcal: 2050 } }] };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  answers = {
    '/v1/training-progress': ok({
      ...training(1, 5),
      lifts: [
        lift('squat', false, { weeks: liftWeeks([100]) }),
        lift('bench_press', true, { weeks: liftWeeks([60, 62.5, 65]), best: { loadKg: 65, reps: 8, day: '2026-09-24' } }),
        lift('romanian_deadlift', false, { weeks: liftWeeks([80, 80]) }),
        lift('overhead_press', false, { weeks: liftWeeks([40, 40, 42.5, 42.5]) }),
        lift('barbell_row', false, { weeks: [] }),
      ],
    }),
    '/v1/consistency': ok(consistency()),
    '/v1/weigh-ins/summary': ok(summary(80, true)),
    '/v1/weight-trend': ok(trendPoints([81, 80.5, 80])),
    '/v1/decisions': ok(decisionPage([decision('u3', '2026-10-12', CHANGE), decision('u2', '2026-10-05', DECLINED), decision('u1', '2026-09-28', { application: { state: 'NOT_NEEDED' } })])),
    '/v1/workouts': ok([workout('2026-10-12T15:00:00Z', [set(), set(), set(0), set(5, 'WARMUP')]), workout('2026-10-14T15:00:00Z', [set()]), workout('2026-10-15T08:00:00Z', [set()], false)]),
    '/v1/days': ok([ate('2026-10-05', 2400), ate('2026-10-12', 1800, 2000), ate('2026-10-13', 2100)]),
    '/v1/targets/daily': ok({ calories: { value: 1900, suggested: 1900, own: false }, protein: { value: 140, suggested: 140, own: false }, steps: { value: 7000, suggested: 7000, own: false }, bmrKcal: 1600 }),
  };
});

async function show(screenShown = <ProgressScreen />) {
  await render(<ThemeProvider scheme="light">{screenShown}</ThemeProvider>);
  await act(async () => {});
}
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};

test('six parts, in order, and none of the older ones', async () => {
  await show();
  const parts = screen.getAllByTestId(/^(section-|photo-card$)/).map((part) => part.props.testID);
  expect(parts).toEqual(['section-week', 'section-weight', 'section-strength', 'section-calories', 'photo-card', 'section-updates']);
  for (const id of ['progress-hero', 'section-muscles', 'section-calls', 'strength-pick']) expect(screen.queryByTestId(id)).toBeNull();
  expect(screen.queryByText(t('share.open'))).toBeNull();
});

describe('the week', () => {
  test("finished workouts, their work sets, and the average of the days with food", async () => {
    await show();
    const week = within(screen.getByTestId('section-week'));
    // One workout is still open: not counted. A skipped set and a warm-up are no work set.
    expect(week.getByLabelText(`2 ${t('progress.week.workouts.other')}`)).toBeOnTheScreen();
    expect(week.getByLabelText(`3 ${t('progress.week.sets.other')}`)).toBeOnTheScreen();
    expect(week.getByLabelText(`2,000 ${t('progress.week.calories')}`)).toBeOnTheScreen();
    expect(mockGET).toHaveBeenCalledWith('/v1/workouts', { params: { query: { from: '2026-10-12', to: '2026-10-15' } } });
  });

  test('no food written: no calorie number, not a zero', async () => {
    answers['/v1/days'] = ok([]);
    await show();
    expect(within(screen.getByTestId('section-week')).queryByText(t('progress.week.calories'))).toBeNull();
    expect(screen.getByText(t('progress.calories.empty'))).toBeOnTheScreen();
  });
});

test('the weight opens the weigh-ins', async () => {
  await show();
  expect(screen.getByTestId('weight-latest')).toHaveTextContent('80.0 kg');
  await press(t('weighIns.title'));
  expect(mockPush).toHaveBeenCalledWith('/weigh-ins');
});

describe('strength', () => {
  test('the three lifts done in the most weeks, the best set and its day; a line only where there is one to draw', async () => {
    await show();
    const rows = screen.getAllByTestId(/^lift-row-/).map((row) => row.props.testID);
    expect(rows).toEqual(['lift-row-overhead_press', 'lift-row-bench_press', 'lift-row-romanian_deadlift']);
    const bench = within(screen.getByTestId('lift-row-bench_press'));
    expect(bench.getByText('65 kg × 8')).toBeOnTheScreen();
    expect(bench.getByText(t('progress.strength.record', { date: 'Sep 24' }))).toBeOnTheScreen();
    expect(bench.getByTestId('trend-line', { includeHiddenElements: true })).toBeTruthy();
  });

  test('a lift opens its own page; "See all exercises" opens the list', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('lift-row-bench_press'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/strength', params: { exercise: 'bench_press' } });
    await press(t('progress.strength.all'));
    expect(mockPush).toHaveBeenLastCalledWith('/strength');
  });

  test('before the first workout: when it opens, no list and no link', async () => {
    answers['/v1/training-progress'] = ok(training(0, 0));
    await show();
    expect(screen.getByText(t('progress.strength.locked'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('progress.strength.all') })).toBeNull();
  });

  test('the list has every lift, most weeks first', async () => {
    await show(<StrengthScreen />);
    expect(screen.getAllByTestId(/^lift-row-/)).toHaveLength(5);
  });

  test("a lift's page has its chart, the longer ranges, and the way to its sets", async () => {
    mockParams = { exercise: 'bench_press' };
    await show(<StrengthScreen />);
    expect(screen.getByTestId('strength-best')).toHaveTextContent('65 kg × 8');
    // The page is this lift's: its name is the title, and no picker turns it into another's while the link below stays this one's.
    expect(screen.getByRole('header', { name: exerciseName('bench_press') })).toBeOnTheScreen();
    expect(screen.queryByText(t('progress.strength.title'))).toBeNull();
    expect(screen.queryByTestId('strength-pick')).toBeNull();
    expect(screen.getByTestId('strength-chart')).toBeOnTheScreen();
    expect(screen.getByTestId('strength-range')).toBeOnTheScreen();
    await press(t('progress.strength.history'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise-history', params: { exercise: 'bench_press' } });
  });
});

test('calories: a bar for each week with food, its average, and the target of today', async () => {
  await show();
  const card = within(screen.getByTestId('section-calories'));
  expect(card.getByText(t('progress.calories.kcal', { kcal: '2,000' }))).toBeOnTheScreen();
  expect(card.getByText(t('progress.calories.target', { kcal: '1,900' }))).toBeOnTheScreen();
  expect(card.getAllByTestId('calorie-bar', { includeHiddenElements: true })).toHaveLength(2);
  expect(card.getByTestId('calorie-target', { includeHiddenElements: true })).toBeTruthy();
  const spoken = card.getByTestId('calorie-chart').props.accessibilityLabel as string;
  expect(spoken).toContain(t('progress.calories.week', { date: 'Oct 5', kcal: '2,400' }));
  expect(spoken).toContain(t('progress.calories.week', { date: 'Oct 12', kcal: '2,000' }));
  expect(mockGET).toHaveBeenCalledWith('/v1/days', { params: { query: { from: '2026-08-24', to: '2026-10-15' } } }); // eight weeks, whole
});

test('the target line stands clear of the words above it, even when it is the highest', async () => {
  answers['/v1/targets/daily'] = ok({ calories: { value: 2900, suggested: 2900, own: false }, protein: { value: 140, suggested: 140, own: false }, steps: { value: 7000, suggested: 7000, own: false }, bmrKcal: 1600 });
  await show();
  const line = StyleSheet.flatten(screen.getByTestId('calorie-target', { includeHiddenElements: true }).props.style) as { bottom: number };
  expect(line.bottom).toBeLessThanOrEqual(tokens.size.callChartHeight - tokens.space.md);
});

test('every part has the same heading, the weight and the photos too', async () => {
  await show();
  const sizes = ['progress.week.title', 'progress.weight.chartTitle', 'progress.strength.title', 'progress.calories.title', 'photos.title', 'progress.updates.title'].map(
    (key) => (StyleSheet.flatten(screen.getByRole('header', { name: t(key) }).props.style) as { fontSize: number }).fontSize,
  );
  expect(new Set(sizes)).toEqual(new Set([tokens.type.heading]));
});

describe('past updates', () => {
  test('one line each, newest first: what moved, what was not used, and "same plan"', async () => {
    await show();
    const said = screen.getAllByTestId(/^update-row-/).map((row) => row.props.accessibilityLabel);
    const change = t('progress.updates.change', { from: '2,050', to: '1,900 kcal' });
    expect(said).toEqual([
      t('progress.updates.row', { date: 'Oct 12', what: change }),
      t('progress.updates.row', { date: 'Oct 5', what: t('progress.updates.notUsed', { what: change }) }),
      t('progress.updates.row', { date: 'Sep 28', what: t('progress.updates.same') }),
    ]);
  });

  test('the latest opens as this week\'s, so it can still be changed; an older one opens read only', async () => {
    await show();
    await fireEvent.press(screen.getByTestId('update-row-u3'));
    expect(mockPush).toHaveBeenLastCalledWith('/weekly-update');
    await fireEvent.press(screen.getByTestId('update-row-u2'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/weekly-update', params: { id: 'u2' } });
  });

  test("a new week has begun and its update is not made yet: the latest is last week's, and opens itself, never the new questions", async () => {
    answers['/v1/decisions'] = ok(decisionPage([decision('u3', '2026-10-08', { ...CHANGE, nextCallOn: '2026-10-15' })]));
    await show();
    await fireEvent.press(screen.getByTestId('update-row-u3'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/weekly-update', params: { id: 'u3' } });
  });

  test('one that comes with a subscription says it is ready and nothing of what it says', async () => {
    answers['/v1/decisions'] = ok({ items: [{ id: 'u3', madeOn: '2026-10-12', weekOf: '2026-10-12', nextCallOn: '2026-10-19', locked: true }] });
    await show();
    expect(screen.getByTestId('update-row-u3').props.accessibilityLabel).toBe(t('progress.updates.row', { date: 'Oct 12', what: t('progress.updates.ready') }));
  });

  test('none yet: no empty card', async () => {
    answers['/v1/decisions'] = ok({ items: [] });
    await show();
    expect(screen.queryByTestId('section-updates')).toBeNull();
  });
});

test('without the health data consent: said once, training and photos stay, no food and no weight', async () => {
  const consent = { status: 403, code: 'CONSENT_REQUIRED' };
  for (const path of ['/v1/consistency', '/v1/weigh-ins/summary', '/v1/decisions', '/v1/days', '/v1/targets/daily']) answers[path] = consent;
  await show();
  expect(screen.getAllByTestId('progress-locked')).toHaveLength(1);
  const parts = screen.getAllByTestId(/^(section-|photo-card$)/).map((part) => part.props.testID);
  expect(parts).toEqual(['section-week', 'section-strength', 'photo-card']);
});

test('a part that did not load is said, and another try reads it', async () => {
  answers['/v1/days'] = 'offline';
  await show();
  expect(screen.getByText(t('progress.failed'))).toBeOnTheScreen();
  expect(screen.getByTestId('section-weight')).toBeOnTheScreen();
  answers['/v1/days'] = ok([ate('2026-10-12', 1900)]);
  await press(t('progress.retry'));
  expect(screen.queryByText(t('progress.failed'))).toBeNull();
  expect(screen.getByTestId('section-calories')).toBeOnTheScreen();
});

test.each([
  ['with large text a lift and an update take two lines each: a name is never squeezed letter by letter beside its number', 2.2, 'column'],
  ['at the usual text size they are one line', 1, 'row'],
])('%s', async (_, fontScale, flexDirection) => {
  const size = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 393, height: 852, scale: 3, fontScale });
  try {
    await show();
    for (const id of ['lift-row-bench_press', 'update-row-u3']) expect(StyleSheet.flatten(screen.getByTestId(id).props.style)).toMatchObject({ flexDirection });
  } finally {
    size.mockRestore();
  }
});

describe('adding up a week', () => {
  test('a day with no food is left out of the average, never read as zero', () => {
    expect(calorieWeeks([ate('2026-10-12', 1800, 2000), ate('2026-10-14', 2100)] as never, '2026-10-12', 2)).toEqual([
      { weekOf: '2026-10-05', kcal: null },
      { weekOf: '2026-10-12', kcal: 2000 },
    ]);
  });

  test('Sunday belongs to the week that began on Monday', () => {
    expect(calorieWeeks([ate('2026-10-11', 2000), ate('2026-10-12', 1000)] as never, '2026-10-12', 2).map((week) => week.kcal)).toEqual([2000, 1000]);
  });

  test('nothing trained is nothing, not a missing answer', () => {
    expect(weekTraining([])).toEqual({ workouts: 0, sets: 0 });
  });
});
