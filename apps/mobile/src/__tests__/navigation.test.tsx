/**
 * Main navigation (K-953, ADR-069 #3-#4): four system tabs (This week, Train, Food, Progress; ADR-098), the app opens on This week, and
 * no "+" (K-1274: every action has its own door on a tab). The screens taken off the surface keep their code, and nothing
 * opens them: no screen, and no link either. Routes are rendered from the real src/app folder.
 */
import * as fs from 'fs';
import * as path from 'path';

import { router as appRouter } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import type { ComponentType } from 'react';

import TodayScreen from '@/app/(tabs)/index';
import FoodScreen from '@/app/(tabs)/food';
import ProgressScreen from '@/app/(tabs)/progress';
import TrainScreen from '@/app/(tabs)/train';
import { t } from '@/copy';
import { ADD, RETIRED, TABS, type TabRoute } from '@/navigation/tabs';
import { createPlanPreviews } from '@/subscription/planPreview';
import { ThemeProvider } from '@/theme/theme';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
// The services need a phone (SQLite, keychain); the session state is what navigation reads from them (K-305).
let mockSignedIn = true;
let mockGate: 'unknown' | 'required' | 'open' = 'open';
const mockHealthWriteOff = { workouts: false, weighIns: false };
// What the server says on opening the app about a gap in the log (K-981): nothing to ask, as for most opens.
let mockReturn: { awayDays: number; shouldPrompt: boolean; suggested: 'EASE_BACK' | 'PICK_UP' } = { awayDays: 0, shouldPrompt: false, suggested: 'PICK_UP' };
const mockAnswers: unknown[] = [];
const mockRemindersOff = { enabled: false, cue: '' };
const mockServices = {
  reviewPrompt: { noteFinish: async () => {}, notePaywall: async () => {}, maybeAsk: async () => false, forget: async () => {} },
  signInWithApple: jest.fn(),
  appleAvailable: async () => false,
  // What the settings screen reads on arrival (K-309); Today's parts (K-401) are not there yet, as for a new account.
  api: {
    GET: async (path: string) =>
      path === '/v1/consents'
        ? { data: [], response: new Response(null, { status: 200 }) }
        : path === '/v1/return'
          ? { data: mockReturn, response: new Response(null, { status: 200 }) }
          : { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) },
    POST: async (_path: string, init: { body: unknown }) => {
      mockAnswers.push(init.body);
      mockReturn = { ...mockReturn, shouldPrompt: false };
      return { data: mockReturn, response: new Response(null, { status: 200 }) };
    },
  },
  health: { available: false },
  consents: { granted: async () => false }, // the settings screen asks whether the health data consent is given (K-982)
  syncHealth: async () => ({ weighIns: 0, stepsToday: null }),
  bodyFigure: async () => 'male', // Progress's muscle map (K-979)
  queue: { drain: async () => {} }, // Today reads Apple Health's weigh-ins first (K-402); none here
  // The Train tab's program and catalog (K-405); none yet, as for a new account.
  training: {
    read: async () => ({ program: { state: 'none' }, exercises: { state: 'none' }, kept: false }),
    // Progress reads the workouts behind its strength chart (K-604); none yet.
    own: async () => [],
    history: async () => ({ state: 'none' }),
  },
  photos: { checks: async () => [], forget: async () => {} }, // Progress's photos card (K-614): none yet
  workoutRecords: async () => [],
  mealRecords: async () => [],
  report: () => {},
  // The settings screen's reminders (K-410): off, as for a new account. One settings object (useSyncExternalStore).
  reminders: {
    current: () => mockRemindersOff,
    subscribe: () => () => {},
    permission: async () => ({ granted: false, canAskAgain: true }),
    keepRestUntil: async () => {}, // Today hands on the program's week off (ADR-037 › 51b)
    keepFirstCall: async () => {}, // Today hands on the first call's day (K-992)
    keepWeighInWeek: async () => {}, // and the week's weigh-ins (ADR-089 Ek 2)
    keepPhotoLast: async () => {}, // Progress keeps the last photo's day for the photo morning (ADR-220 #3)
    era: () => 0,
  },  // The Apple Health write switches (K-412): off. One settings object (useSyncExternalStore).
  healthWriting: { current: () => mockHealthWriteOff, subscribe: () => () => {}, shown: () => 'off' },
  state: { keep: async () => {}, current: async () => null }, // Today keeps the state it read (K-518); Train reads it (K-528)
  opens: { previous: async () => null }, // Today counts its open (K-521)
  // The gate screen (K-706): it asks the gate when not known; the store is not in this build. Its account section counts.
  gate: { refresh: async () => {} },
  // The first-use guide (K-1065): shown already, so it never opens over these tabs.
  guide: { seen: async () => true, markSeen: async () => {}, forget: async () => {} },
  planPreviews: createPlanPreviews(), // the plan just shown at the end of onboarding, once (ADR-072 #7, K-967); none on a new launch
  purchases: { available: false },
  pendingCount: async () => 0,
};
jest.mock('@/services/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: unknown }) => children,
  useSignedIn: () => mockSignedIn,
  useOnboarding: () => 'done', // this file is about a finished account; the onboarding-flow-*.test.tsx files are about the rest
  useSubscriptionGate: () => mockGate,
  // One object for the life of the test, as the real services are built once per process: a screen may depend on it.
  useAppServices: () => mockServices,
  useUnits: () => 'METRIC',
  useRestChoice: () => ({ mode: 'RECOMMENDED', custom: { COMPOUND: 120, ISOLATION: 120 } }),
  useRestSound: () => false,
  useAppearance: () => 'light',
  useLanguage: () => 'system',
}));

beforeEach(() => {
  mockSignedIn = true;
  mockGate = 'open';
  mockReturn = { awayDays: 0, shouldPrompt: false, suggested: 'PICK_UP' };
  mockAnswers.length = 0;
});

test.each(['required', 'unknown'] as const)(
  'the subscription answer does not stand between the account and the tabs (ADR-091 #1, K-1202): gate %s, onboarded: the tabs',
  async (gate) => {
    mockGate = gate;
    const router = renderRouter(APP, { initialUrl: '/' });
    await router;
    expect(router.getPathname()).toBe('/');
    expect(router.getSegments()).toEqual(['(tabs)']);
    await act(async () => appRouter.push('/settings'));
    expect(router.getPathname()).toBe('/settings');
  },
);

test('the paywall is a screen like any other: a link opens it over the tabs, and it closes', async () => {
  mockGate = 'required';
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await act(async () => appRouter.push('/paywall'));
  expect(router.getPathname()).toBe('/paywall');
  await act(async () => appRouter.back());
  expect(router.getPathname()).toBe('/');
});

const JUST_SHOWN = {
  own: false,
  days: 3,
  firstWorkout: 'MONDAY',
  firstCall: null,
  checkInDay: 'MONDAY',
  hasCardio: false,
  startingKcal: null,
  workoutName: 'Full body',
  workoutMoves: 5,
  workoutToday: false,
} as const;

describe('right after onboarding: the tabs, no paywall by itself (ADR-091 Ek 7 #1, K-1255; it was the soft offer, ADR-072 #7)', () => {
  beforeEach(() => mockServices.planPreviews.forget());

  test('the plan just shown is kept, and the app opens on the tabs: the trial is offered at the first locked call', async () => {
    mockServices.planPreviews.keep(JUST_SHOWN);
    const router = renderRouter(APP, { initialUrl: '/' });
    await router;
    expect(router.getPathname()).toBe('/');
    expect(router.getSegments()).toEqual(['(tabs)']);
    expect(mockServices.planPreviews.current()).toEqual(JUST_SHOWN);
  });

  test('a second launch (nothing kept in memory) goes straight to the tabs', async () => {
    const router = renderRouter(APP, { initialUrl: '/' });
    await router;
    expect(router.getPathname()).toBe('/');
  });
});

test('the gate screen is retired: a link to it does not open it', async () => {
  const router = renderRouter(APP, { initialUrl: '/subscribe' });
  await router;
  expect(router.getPathname()).not.toBe('/subscribe');
});

const APP = path.resolve(__dirname, '../app');

// K1 (K-1586, ADR-286): Today's title and the food page's day are the same word, and the tabs are all mounted: each is looked for on its own page.
const todayScreen = () => within(screen.getByTestId('this-week-scroll'));

// K1 (K-1586, ADR-286): was 'This week, Train, Food, Progress'; the first is Today, the second Workout.
test('the tabs are Today, Workout, Food, Progress, in that order', () => {
  expect(TABS.map((tab) => t(tab.titleKey))).toEqual(['Today', 'Workout', 'Food', 'Progress']);
});

// K1 (K-1586, ADR-286): the "+" has a file too, since the bar asks for one; a link to it opens Today.
test('every tab has a screen file, and every screen file in the tab group is a tab or the "+"', () => {
  const files = fs
    .readdirSync(path.join(APP, '(tabs)'))
    .filter((file) => file !== '_layout.tsx')
    .map((file) => file.replace(/\.tsx$/, ''));
  expect(files.sort()).toEqual([...TABS.map((tab) => tab.name), ADD.name].sort());
});

test('a link to the "+" opens Today, not an empty page', async () => {
  const router = renderRouter(APP, { initialUrl: '/add' });
  await router;
  expect(router.getPathname()).toBe('/');
});

test('the app opens on This week', async () => {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  expect(router.getPathname()).toBe('/');
  expect(router.getSegments()).toEqual(['(tabs)']);
  expect(todayScreen().getByRole('header', { name: t('screens.today.title') })).toBeOnTheScreen();
});

const tabScreens: Record<TabRoute['name'], ComponentType> = {
  index: TodayScreen,
  train: TrainScreen,
  food: FoodScreen,
  progress: ProgressScreen,
};

// K1 (K-1274, ADR-098 #2): was 'the %s tab shows the "+"' and 'from the %s tab, the "+" opens the log sheet over the tabs'; the "+" is gone.
test.each(TABS.map((tab) => tab.name))('the %s tab shows no "+" and no coach entry', async (name) => {
  const Screen = tabScreens[name];
  // Inside a navigator, as in the app: Today reads again each time it comes into view (useFocusEffect, K-401 review).
  await renderRouter({
    index: () => (
      <ThemeProvider scheme="light">
        <Screen />
      </ThemeProvider>
    ),
  });
  expect(screen.queryByTestId('plus')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Log something' })).toBeNull();
  expect(screen.queryByRole('button', { name: t('coach.entry') })).toBeNull();
  // The native tab bar overlays the screen; the bottom safe area keeps the content above it.
  expect(screen.getByTestId('screen').props.edges).toMatchObject({ top: 'additive', bottom: 'additive' });
});

test('there is no /plus route and no cardio sheet: the files are gone and the layout names neither', () => {
  expect(fs.existsSync(path.join(__dirname, '../app/plus.tsx'))).toBe(false);
  expect(fs.existsSync(path.join(__dirname, '../app/cardio.tsx'))).toBe(false);
  const layout = fs.readFileSync(path.join(__dirname, '../app/_layout.tsx'), 'utf8');
  expect(layout).not.toMatch(/name="(plus|cardio)"/);
});

test.each(RETIRED.map((name) => `/${name}`))('a link straight to %s opens This week, not the retired screen', async (url) => {
  const router = renderRouter(APP, { initialUrl: url });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/');
  expect(todayScreen().getByRole('header', { name: t('screens.today.title') })).toBeOnTheScreen();
});

// K1 (K-1273, ADR-098 #1): was "a route, not a tab (ADR-086)", back landing on This week. A tab has no way back; a link to /food still opens it.
test("today's food is the Food tab (ADR-098): a link to /food opens it with no back button, and a push from inside it comes back to it", async () => {
  expect(RETIRED as readonly string[]).not.toContain('food');
  expect(TABS.map((tab) => tab.name)).toContain('food');
  const router = renderRouter(APP, { initialUrl: '/food' });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/food');
  expect(router.getSegments()).toEqual(['(tabs)', 'food']);
  // K1 (K-1250, ADR-094 Ek 5 #1): the food page's title is the day itself.
  // K1 (K-1586): Today's own title is the same word now, so the food page's is counted off Today's page.
  const others = screen.getAllByTestId('screen').filter((page) => within(page).queryByTestId('this-week-scroll') === null);
  expect(others.flatMap((page) => within(page).queryAllByRole('header', { name: t('food.day.today') }))).toHaveLength(1);
  // A tab root: no stack header, so no back button of the stack's and none of the screen's own.
  expect(topHeader()).toMatchObject({ hidden: true });
  expect(inScreenBack()).toEqual([]);
  // A push from inside the tab (the meal sheet) still comes back to the tab.
  await act(async () => {
    appRouter.push('/meal');
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/meal');
  await act(async () => {
    appRouter.back();
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/food');
});

test('from a screen pushed over the tabs, dismissTo(/food) lands on the Food tab, not on a second copy of the tabs', async () => {
  const router = renderRouter(APP, { initialUrl: '/settings' });
  await router;
  await act(async () => {
    appRouter.dismissTo('/food');
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/food');
  expect(router.getSegments()).toEqual(['(tabs)', 'food']);
  expect(topHeader()).toMatchObject({ hidden: true });
});

test('opened cold from a link (keel://settings), the tabs are underneath (the anchor)', async () => {
  const router = renderRouter(APP, { initialUrl: '/settings' });
  await router;
  expect(router.getPathname()).toBe('/settings');
  expect(appRouter.canGoBack()).toBe(true);
  await act(async () => {
    appRouter.back();
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/');
});

// K1 (K-1274): was '"+" then "Life got in the way"'; the way in is the quiet text at the foot of This week.
test('"Life got in the way?" at the foot of This week opens the state sheet; back returns to the tab', async () => {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await fireEvent.press(screen.getByRole('button', { name: t('today.state.declare') }));
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/state');
  await act(async () => {
    appRouter.back();
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/');
});

test.each(['/', '/train', '/coach'])('signed out, the app opens on welcome, even from %s', async (url) => {
  mockSignedIn = false;
  const router = renderRouter(APP, { initialUrl: url });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/welcome');
  expect(screen.queryByRole('button', { name: t('coach.entry') })).toBeNull();
});

test('signed in, sign-in is not reachable', async () => {
  const router = renderRouter(APP, { initialUrl: '/sign-in' });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/');
});

/** The header the stack drew for the screen on top: the native one has its back button and the name it carries (ADR-070 Ek 2 #4). */
const topHeader = () => {
  const found = screen.root!.queryAll((n) => n.type === 'RNSScreenStackHeaderConfig');
  return found[found.length - 1]!.props as { hidden: boolean; backTitle?: string; title: string };
};
const inScreenBack = () => screen.queryAllByRole('button', { name: /^(‹ )?(Back|This week)$/ });

test('Settings opens from Today, over the tabs (K-309, prototype 5.2); its way back is the system header, named for This week (ADR-070 Ek 2 #4)', async () => {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await fireEvent.press(screen.getByRole('button', { name: t('settings.entry') }));
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/settings');
  expect(screen.getByRole('header', { name: t('settings.title') })).toBeOnTheScreen();
  // No back button of its own in the screen: the header's, "‹ This week".
  expect(inScreenBack()).toEqual([]);
  expect(screen.queryByText(`${t('settings.backMark')} Today`)).toBeNull();
  expect(topHeader()).toMatchObject({ hidden: false, backTitle: t('tabs.today'), title: '' });
  await act(async () => {
    appRouter.back();
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/');
});

// K-1557 (the walk of 24 Dec): the call and the ledger opened from the coach come as sheets, whose header has no back button of the system's.
test('a pushed screen opened over a sheet has Close, which goes back to the one under it; opened over the tabs it has none', async () => {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  const close = () => screen.queryAllByRole('button', { name: t('modal.close'), includeHiddenElements: true });
  await act(async () => appRouter.push('/call'));
  expect(close()).toHaveLength(0);
  await act(async () => appRouter.push('/coach'));
  const own = close().length; // the coach's own
  await act(async () => appRouter.push({ pathname: '/call', params: { id: 'd1' } }));
  expect(close()).toHaveLength(own + 1);
  await act(async () => appRouter.push('/ledger'));
  expect(close()).toHaveLength(own + 2);
  expect(router.getPathname()).toBe('/ledger');
  await fireEvent.press(close()[own + 1]);
  expect(router.getPathname()).toBe('/call');
  await fireEvent.press(close()[own]);
  expect(router.getPathname()).toBe('/coach');
});

// One back pattern for the screens pushed onto the stack: the system header with a back button naming the screen before it; no "Back" in the
// screen. Each is opened cold from a link, so the tabs (This week) sit underneath, and each can be left.
test.each(['/settings', '/settings-detail?part=sources', '/edit-program', '/build-program', '/import', '/call', '/check-in', '/share', '/state', '/workout-edit?workout=w1'])(
  'a pushed screen (%s) has the system back, named for the screen before it, and none of its own',
  async (url) => {
    const router = renderRouter(APP, { initialUrl: url });
    await router;
    await act(async () => {
      jest.runAllTimers();
    });
    expect(topHeader()).toMatchObject({ hidden: false, backTitle: t('tabs.today') });
    expect(inScreenBack()).toEqual([]);
    expect(appRouter.canGoBack()).toBe(true);
    await act(async () => {
      appRouter.back();
      jest.runAllTimers();
    });
    expect(router.getPathname()).toBe('/');
  },
);

test('a page under Settings names Settings on its back button; Settings opened from Train names Train', async () => {
  const router = renderRouter(APP, { initialUrl: '/train' });
  await router;
  await act(async () => {
    appRouter.push('/settings');
    jest.runAllTimers();
  });
  expect(topHeader().backTitle).toBe(t('tabs.train'));
  await act(async () => {
    appRouter.push({ pathname: '/settings-detail', params: { part: 'sources' } });
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/settings-detail');
  expect(topHeader().backTitle).toBe(t('settings.title'));
});

test.each(['/check-in', '/state'])('signed out, %s is not reachable (K-501, K-518)', async (url) => {
  mockSignedIn = false;
  const router = renderRouter(APP, { initialUrl: url });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/welcome');
});

test('signed out, Settings is not reachable', async () => {
  mockSignedIn = false;
  const router = renderRouter(APP, { initialUrl: '/settings' });
  await router;
  await act(async () => {
    jest.runAllTimers();
  });
  expect(router.getPathname()).toBe('/welcome');
});

describe('coming back after a gap in the log (K-981, ADR-077 #5)', () => {
  test('the server says to ask: the app opens on the return screen over This week; answered, it is back on This week', async () => {
    mockReturn = { awayDays: 22, shouldPrompt: true, suggested: 'EASE_BACK' };
    const router = renderRouter(APP, { initialUrl: '/' });
    await router;
    await act(async () => {
      jest.runAllTimers();
    });
    expect(router.getPathname()).toBe('/return');
    expect(screen.getByRole('header', { name: t('return.title') })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('return.continue') }));
    await act(async () => {
      jest.runAllTimers();
    });
    expect(mockAnswers).toEqual([{ choice: 'EASE_BACK' }]);
    expect(router.getPathname()).toBe('/');
  });

  test('the server says not to: the app stays on This week', async () => {
    const router = renderRouter(APP, { initialUrl: '/' });
    await router;
    await act(async () => {
      jest.runAllTimers();
    });
    expect(router.getPathname()).toBe('/');
  });

  test('signed out, /return is not reachable', async () => {
    mockSignedIn = false;
    const router = renderRouter(APP, { initialUrl: '/return' });
    await router;
    await act(async () => {
      jest.runAllTimers();
    });
    expect(router.getPathname()).toBe('/welcome');
  });
});
