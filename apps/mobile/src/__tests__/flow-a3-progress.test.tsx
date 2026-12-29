/**
 * Flow test A3 (prototip/akis-testi.md: first-day Progress, the weight card's weigh-ins, back; K-979, ADR-160 #4). Walked through
 * the real screens with a small stack standing in for the navigator: the weight card's action opens the weigh-ins list (the real
 * screen), and back lands on Progress as it was.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useEffect, useState } from 'react';

import WeighInsScreen from '@/app/weigh-ins';
// K1 (K-1589): was the tab; these parts left it and are drawn from here until K-1591. The tab's own tests: progress-tab.test.tsx.
import ProgressScreen from './support/OlderProgress';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

import { budget, muscle, program, starting, summary, training } from './support/progressFixtures';

// The navigator: a stack of paths. `push` adds one, `back` takes it off; the harness draws the top one.
let mockStack: string[] = ['/progress'];
let mockRedraw: () => void = () => {};
jest.mock('expo-router', () => ({
  router: {
    push: (to: string) => {
      mockStack.push(to);
      mockRedraw();
    },
    back: () => {
      mockStack.pop();
      mockRedraw();
    },
  },
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      effect();
    }, [effect]);
  },
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: (to: string) => jest.requireMock('expo-router').router.push(to) }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

const answers: Record<string, unknown> = {
  '/v1/training-progress': training(0, 0, [muscle('quads', 10, 0)]),
  '/v1/weigh-ins/summary': summary(3),
  '/v1/days/{day}/budget': budget(),
  '/v1/program': program({}),
  '/v1/targets/starting': starting(),
};
const mockRemindersOff = { enabled: false, cue: '' }; // one object: useSyncExternalStore reads it again
const mockServices = {
  api: {
    GET: async (path: string) =>
      path in answers ? { data: answers[path], response: new Response(null, { status: 200 }) } : { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) },
    POST: jest.fn(),
    PUT: jest.fn(),
  },
  training: { read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: [] }, kept: false }), own: async () => [] },
  syncHealth: async () => ({ weighIns: 0, stepsToday: 3240 }),
  bodyFigure: async () => 'male',
  photos: { checks: async () => [], forget: async () => {} },
  reminders: { current: () => mockRemindersOff, subscribe: () => () => {}, keepPhotoLast: async () => {} }, // the photo gap (ADR-220)
  // drain: what waits on the phone is sent before Progress reads (K-1051); nothing waits here.
  queue: { record: jest.fn(async () => true), drain: async () => {} },
  mealRecords: async () => [],
  recentFoods: async () => [],
  consents: { granted: async () => true, remember: jest.fn(async () => {}) },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
jest.mock('@/components/MuscleMap', () => ({ MuscleMap: () => null }));

beforeAll(() => {
  jest.useFakeTimers({
    now: new Date(2026, 9, 15, 12, 0),
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

function Stack() {
  const [, redraw] = useState(0);
  useEffect(() => {
    mockRedraw = () => redraw((n) => n + 1);
  }, []);
  const top = mockStack[mockStack.length - 1];
  return top === '/weigh-ins' ? <WeighInsScreen /> : <ProgressScreen />;
}

// K1 (ADR-160 #1, #4): A3 was "first-day Progress, the calorie target, the meal, back"; the targets are This week's now, and the
// weigh-ins list is the weight card's action. The flow walks that way.
test('first-day Progress, Your weigh-ins from the weight card, the list opens, back to the same Progress (A3)', async () => {
  mockStack = ['/progress'];
  await render(
    <ThemeProvider scheme="light">
      <Stack />
    </ThemeProvider>,
  );
  await act(async () => {});
  expect(screen.getByText(t('progress.hero.early'))).toBeOnTheScreen();
  expect(screen.queryAllByTestId(/^target-/)).toHaveLength(0);

  const card = screen.getByTestId('section-weight');
  await act(async () => fireEvent.press(within(card).getByRole('button', { name: t('weighIns.title') })));
  expect(mockStack).toEqual(['/progress', '/weigh-ins']);
  expect(screen.queryByTestId('section-weight')).toBeNull();

  await act(async () => {
    (jest.requireMock('expo-router') as { router: { back: () => void } }).router.back();
  });
  expect(mockStack).toEqual(['/progress']);
  expect(screen.getByText(t('progress.hero.early'))).toBeOnTheScreen();
  expect(screen.getByTestId('section-weight')).toBeOnTheScreen();
});
