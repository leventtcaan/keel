/**
 * The logging flows, walked tap by tap (K-980; prototip/akis-testi.md A2: "weigh-in → Apple Health, just in time →
 * This week; add a meal"). ADR-018 Ek 1 sets the count: a weigh-in in four taps at most, the first one included, with Apple
 * Health asked on the way, and a meal in two or three. K1 (K-1274, ADR-098 #2): the "+" is gone, so each flow begins at its own
 * door on This week (here a stand-in for the page: its doors are tested on the real one, this-week-screen.test.tsx), one tap
 * fewer than before; the cardio flow is the Train tab's Plan / Done (cardio-row.test.tsx). A save closes its sheet and the app's one banner confirms it (K-1044,
 * ADR-070 Ek 2 #6): no Done to tap after a save. The screens are the real ones; only the navigator and the services are
 * stand-ins.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';

import MealScreen from '@/app/meal';
import WeighInScreen from '@/app/weigh-in';
import { t } from '@/copy';
import { createHealthAsk } from '@/health/justInTime';
import { ThemeProvider } from '@/theme/theme';

import { WithSaved, banner } from './support/saved';

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });

// A navigator in a few lines: the stack of screens, the top one drawn.
let mockStack: string[] = [];
let mockSetStack: (next: (stack: string[]) => string[]) => void = () => {};
const mockRouter = {
  push: (path: string) => mockSetStack((stack) => [...stack, path]),
  replace: (path: string) => mockSetStack((stack) => [...stack.slice(0, -1), path]),
  back: () => mockSetStack((stack) => stack.slice(0, -1)),
  dismissTo: (_path: string) => mockSetStack(() => ['/']),
};
jest.mock('expo-router', () => ({
  router: {
    push: (p: string) => mockRouter.push(p),
    replace: (p: string) => mockRouter.replace(p),
    back: () => mockRouter.back(),
    dismissTo: (p: string) => mockRouter.dismissTo(p),
  },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

// Yesterday's lunch, the one "Same as yesterday" offers at lunch time (13:00 below).
const YESTERDAY_LUNCH = {
  id: 'm-lunch',
  clientId: 'c-lunch',
  eatenAt: new Date(2026, 9, 14, 12, 10).toISOString(),
  slot: 'LUNCH',
  items: [{ foodId: 'f1', name: 'Chicken rice bowl', amount: { quantity: 1, unit: 'bowl' }, kcal: { low: 610, high: 720 }, proteinG: { low: 40, high: 50 } }],
  kcal: { low: 610, high: 720 },
  proteinG: { low: 40, high: 50 },
};
const kept = new Map<string, string>();
const requestRead = jest.fn(async () => {});
const mockServices = {
  api: {
    GET: jest.fn(async (path: string, init?: { params?: { query?: { day?: string } } }) =>
      path === '/v1/meals'
        ? ok(init?.params?.query?.day === undefined ? [YESTERDAY_LUNCH] : [])
        : path === '/v1/weigh-ins/summary'
        ? ok({ last: { id: 'w0', clientId: 'w0', measuredAt: '2026-10-14T05:00:00Z', kg: 80.4, source: 'MANUAL' }, weighInCount: 3, trendMinWeighIns: 7, trendReady: false })
        : { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) },
    ),
    PUT: jest.fn(async (_path: string, _init?: unknown) => ok({ status: 'GRANTED' })),
    DELETE: jest.fn(),
  },
  queue: { record: jest.fn(async (_record: unknown) => true), drain: jest.fn(async () => {}) },
  mealRecords: async (): Promise<unknown[]> => [],
  mealStart: jest.fn(async (_day: string) => ({ offers: [YESTERDAY_LUNCH] as never[] })),
  recentFoods: jest.fn(async (_slot: string) => [] as never[]),
  training: { read: jest.fn(async () => ({ program: { state: 'none' as const }, exercises: { state: 'none' as const }, kept: false })) },
  workoutRecords: async () => [],
  takeBack: jest.fn(),
  consents: { granted: async (kind: string) => kind === 'HEALTH_DATA', remember: jest.fn(async () => {}) },
  health: { available: true, requestRead },
  healthAsk: createHealthAsk({
    kv: {
      getItemAsync: async (key: string) => kept.get(key) ?? null,
      setItemAsync: async (key: string, value: string) => void kept.set(key, value),
      removeItemAsync: async (key: string) => void kept.delete(key),
    },
  }),
  healthWriting: { weighInSaved: jest.fn(async () => {}), shown: jest.fn(() => 'off') },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

/** What the phone keeps when a meal is logged is what the tray reads back. */
function keepMeals() {
  const records: unknown[] = [];
  mockServices.queue.record.mockImplementation(async (record: unknown) => {
    const { body } = record as { body: { clientId: string } };
    records.push({ seq: records.length, clientId: body.clientId, kind: 'meal', parentClientId: null, body, state: 'PENDING', serverId: null, serverBody: null, errorCode: null });
    return true;
  });
  mockServices.mealRecords = async () => records;
}

/** The page the flows begin from: the doors This week has at its foot and on its food line, each a push as the real ones are. */
function Doors() {
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => mockRouter.push('/weigh-in')}>
        <Text>{t('thisWeek.foot.weighIn')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => mockRouter.push('/meal')}>
        <Text>{t('thisWeek.food.log')}</Text>
      </Pressable>
    </>
  );
}

function Harness() {
  const [stack, setStack] = useState<string[]>(['/']);
  useEffect(() => {
    mockStack = stack;
    mockSetStack = (next) => setStack(next);
  });
  const top = stack[stack.length - 1];
  return (
    <ThemeProvider scheme="light">
      <WithSaved>
        {top === '/weigh-in' ? <WeighInScreen /> : top === '/meal' ? <MealScreen /> : <Doors />}
      </WithSaved>
    </ThemeProvider>
  );
}

beforeAll(() => {
  // Thursday 15 Oct 2026, 13:00 on the phone: lunch.
  jest.useFakeTimers({
    now: new Date(2026, 9, 15, 13, 0),
    doNotFake: [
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
    ],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  kept.clear();
  mockServices.mealRecords = async () => [];
  mockServices.queue.record.mockImplementation(async () => true);
});

let taps = 0;
/** One tap on a control, counted. */
const tap = async (name: string | RegExp) => {
  taps += 1;
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const show = async () => {
  taps = 0;
  await render(<Harness />);
  await act(async () => {});
};

test('A2: the weigh-in door → Apple Health, asked on the way → Save → back on the page it began from with "Saved · Undo", in three taps', async () => {
  await show();

  await tap(t('thisWeek.foot.weighIn')); // 1 · the door
  expect(mockStack).toEqual(['/', '/weigh-in']);
  await tap(t('health.jit.continue')); // 2 · Apple's sheet, just in time (under the entry now: no Saved page to put it under)
  expect(requestRead).toHaveBeenCalled();
  await tap(t('weighIn.save')); // 3 · the last weight was filled in
  expect(mockServices.queue.record).toHaveBeenCalledWith(expect.objectContaining({ kind: 'weighIn', body: expect.objectContaining({ kg: 80.4 }) }));

  expect(taps).toBeLessThanOrEqual(3);
  // The sheet closed by itself: the page it began from, and the banner on it. No Done to tap.
  expect(mockStack).toEqual(['/']);
  expect(screen.getByText(t('undoBanner.saved'))).toBeOnTheScreen();
  expect(screen.getByText(t('units.kg', { value: '80.4' }))).toBeOnTheScreen();

  // ... and then a meal, from the same page (A2's last step).
  taps = 0;
  await tap(t('thisWeek.food.log'));
  keepMeals();
  await tap(t('meal.again.spoken', { slot: t('food.slot.LUNCH').toLowerCase(), items: 'Chicken rice bowl' }));
  expect(mockServices.queue.record).toHaveBeenLastCalledWith({
    kind: 'meal',
    body: expect.objectContaining({ slot: 'LUNCH', repeatOf: 'm-lunch' }),
  });
  expect(taps).toBe(2);
  // K1 (Evre 7 A): the meal keeps the sheet open (Done leaves) and its light confirmation stands in the sheet's own column (the weigh-in's
  // banner of the app is under the sheet, as a native modal covers it).
  expect(mockStack).toEqual(['/', '/meal']);
  expect(screen.getByText(t('meal.toast.added'))).toBeOnTheScreen();
});

test('the next weigh-in is two taps: Apple Health is not asked twice', async () => {
  kept.set('health.asked', '1');
  await show();

  await tap(t('thisWeek.foot.weighIn'));
  await tap(t('weighIn.save'));

  expect(mockServices.queue.record).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('header', { name: t('health.jit.title') })).toBeNull();
  expect(taps).toBe(2);
  expect(banner()).toBeOnTheScreen();
});

// K1 (Evre 7 A): a meal logged from the sheet no longer closes it ("a food, then another" is one visit): the tap logs, the tray grows and a
// light "Added, Undo" stands above the foot; Done is the fourth tap and leaves, with the page it began from under it.
test('a meal: the meal door, "Same as yesterday\'s lunch" — two taps log it, the sheet stays with Undo, Done leaves', async () => {
  await show();
  await tap(t('thisWeek.food.log'));
  expect(mockStack).toEqual(['/', '/meal']);
  keepMeals();
  await tap(t('meal.again.spoken', { slot: t('food.slot.LUNCH').toLowerCase(), items: 'Chicken rice bowl' }));

  expect(mockServices.queue.record).toHaveBeenCalledWith({ kind: 'meal', body: expect.objectContaining({ repeatOf: 'm-lunch', slot: 'LUNCH' }) });
  expect(taps).toBeLessThanOrEqual(2);
  expect(mockStack).toEqual(['/', '/meal']);
  expect(screen.getByText(t('meal.toast.added'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('undoBanner.undo') })).toBeOnTheScreen();
  await tap(/^Done/);
  expect(mockStack).toEqual(['/']);
});
