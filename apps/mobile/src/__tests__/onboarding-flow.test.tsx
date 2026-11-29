/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import * as path from 'path';

import { router as appRouter } from 'expo-router';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { t } from '@/copy';
import { palettes, tokens } from '@/theme/tokens';
import { defaultTrainingDays, onboardingParams } from '@/onboarding/params';
import { kgFromWheel } from '@/onboarding/weights';
import type { OnboardingState } from '@/onboarding/profileStatus';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-symbols', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return { SymbolView: (props: { name: string }) => createElement('SymbolView', { ...props, testID: `symbol-${props.name}` }) };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

let mockSignedIn = true;
let mockOnboarding: OnboardingState = 'needed';
const mockOnboardingListeners = new Set<() => void>();
/** Like the real service: the state changes and whoever listens re-renders. */
function mockBecome(state: OnboardingState) {
  mockOnboarding = state;
  mockOnboardingListeners.forEach((listener) => listener());
}
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
const mockUnitsListeners = new Set<() => void>();
// The profile is stored when the plan is prepared, and onboarding is done once the plan is seen (K-967).
const mockProfile = {
  store: jest.fn(async (profile: unknown) => profile),
  finish: jest.fn(async () => {}),
  refresh: jest.fn(async () => {}),
  // The profile the server holds when onboarding resumes after a restart (K-967); none on a fresh walk.
  resumed: jest.fn((): unknown => null),
};
const mockSignOut = jest.fn(async () => {});
// The server's answer to a consent PUT; `mockConsentStatus` 200 records it.
let mockConsentStatus = 200;
const mockConsentAnswer = async (_path: string, _init: unknown) =>
  mockConsentStatus === 200
    ? { data: { status: 'GRANTED' }, response: new Response(null, { status: 200 }) }
    : { error: { code: 'X' }, response: new Response(null, { status: mockConsentStatus }) };
const mockOk = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
type MockMove = { exerciseId: string; baseSets: number; sets: number; reps: { min: number; max: number }; targetRir: number; nextLoadKg?: number };
/** The program's reps; a test of a fixed rep target (K-991) sets its own and puts these back. */
const MOCK_REPS = { min: 6, max: 10 };
let mockReps = MOCK_REPS;
// The server's answer to "the plan was shown" (K-993): 204 keeps it; another status refuses; 'offline' is no connection.
// Like the server, the first call's day counts from the day it was kept (here: a week on from the day before it).
let mockPlanSeen: number | 'offline' = 204;
let mockFirstCallAfterSeen: string | number | null = null;
const mockPlanSeenAnswer = async () => {
  if (mockPlanSeen === 'offline') throw new TypeError('Network request failed');
  if (mockPlanSeen === 204 && mockFirstCallAfterSeen !== null) mockFirstCall = mockFirstCallAfterSeen;
  return mockPlanSeen === 204 ? { response: new Response(null, { status: 204 }) } : { error: { code: 'X' }, response: new Response(null, { status: mockPlanSeen }) };
};
const mockMove = (exerciseId: string): MockMove => ({ exerciseId, baseSets: 3, sets: 3, reps: { ...mockReps }, targetRir: 2 });
/** More moves on each day than the three (the first workout shows three and says how many more). */
let mockExtraMoves: string[] = [];
/** Like the server: a program on the days asked for, each day the same three moves, with the engine's cardio. */
function mockProgram(trainingDays: string[], loads: Record<string, number> = {}) {
  return {
    id: 'a1b2c3d4-0000-4000-8000-00000000000a',
    source: 'GENERATED',
    days: trainingDays.map((weekday, i) => ({
      id: `a1b2c3d4-0000-4000-8000-00000000001${i}`,
      nameKey: 'programDays.full_body_a.name',
      weekday,
      exercises: ['squat', 'bench_press', 'lat_pulldown', ...mockExtraMoves].map((id) => ({
        ...mockMove(id),
        ...(loads[id] === undefined ? {} : { nextLoadKg: loads[id] }),
      })),
    })),
    cardio: { source: 'GENERATED', minutes: 30, sessionsPerWeek: trainingDays.length, doneThisWeek: 0, afterLiftOverLine: false,
      sessions: trainingDays.map((weekday) => ({ weekday, place: 'AFTER_LIFT' })) },
  };
}
let mockTrainingDays: string[] = [];
const mockCatalog = [
  { id: 'squat', nameKey: 'exercises.squat.name', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] },
  { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'CABLE', unilateral: false, setupFields: [] },
];
/** A consent PUT, or the starting weights: the program with each weight as its move's first target. */
const mockPut = async (path: string, init: unknown) => {
  if (path === '/v1/profile/plan-seen') return mockPlanSeenAnswer();
  if (path !== '/v1/program/starting-weights') return mockConsentAnswer(path, init);
  const { weights } = (init as { body: { weights: { exerciseId: string; kg: number }[] } }).body;
  return mockOk(mockProgram(mockTrainingDays, Object.fromEntries(weights.map((w) => [w.exerciseId, w.kg]))));
};
const mockGenerate = async (_path: string, init: unknown) => {
  mockTrainingDays = (init as { body: { trainingDays: string[] } }).body.trainingDays;
  return mockOk(mockProgram(mockTrainingDays));
};
const mockApi = {
  PUT: jest.fn(mockPut),
  DELETE: jest.fn(mockConsentAnswer),
  POST: jest.fn(mockGenerate),
  // The catalog; the tabs' reads find no connection (Today shows what it can).
  GET: jest.fn(async (path: string) => {
    if (path === '/v1/exercises') return mockOk(mockCatalog);
    // The user's own moves: none here (a move the catalog does not name is looked for there first).
    if (path === '/v1/custom-exercises') return mockOk([]);
    // The program the server holds: none until one is built (a resumed onboarding may find one).
    // Where the calories start (K-989): the server's answer, or a status meaning none (404 here by default: no weigh-in).
    if (path === '/v1/targets/starting') {
      return typeof mockStarting === 'number' ? { error: { code: 'X' }, response: new Response(null, { status: mockStarting }) } : mockOk(mockStarting);
    }
    // The first call's day (K-990): the server's, never worked out on the phone.
    if (path === '/v1/first-weeks') {
      return typeof mockFirstCall === 'number'
        ? { error: { code: 'X' }, response: new Response(null, { status: mockFirstCall }) }
        : mockOk({ week: 1, risk: [], readsRisk: false, training: true, firstCallOn: mockFirstCall });
    }
    if (path === '/v1/program') {
      return mockServerProgram === null ? { error: { code: 'NOT_FOUND' }, response: new Response(null, { status: 404 }) } : mockOk(mockServerProgram);
    }
    throw new TypeError('Network request failed');
  }),
};
let mockReminderSettings = { enabled: false, cue: '' };
const mockReminderListeners = new Set<() => void>();
const mockTurnOn = jest.fn(async () => {
  mockReminderSettings = { enabled: true, cue: '' };
  mockReminderListeners.forEach((listener) => listener());
  return { granted: true, canAskAgain: false };
});
const mockKeepPreview = jest.fn();
const mockTurnOnQuietly = jest.fn(async () => {});
const mockTurnOff = jest.fn(async () => {
  mockReminderSettings = { enabled: false, cue: '' };
  mockReminderListeners.forEach((listener) => listener());
});
const mockQueue = { record: jest.fn(async (_record: unknown) => true), drain: jest.fn(async () => {}) };
let mockServerProgram: unknown = null;
let mockStarting: unknown = 404;
/** The server's first call: the Monday after the pinned Wednesday the plan tests finish on; a number: that status. */
let mockFirstCall: string | number = '2026-10-19';
const mockKeepFirstCall = jest.fn(async (_firstCall: unknown) => {});
// What the phone knows of the health data consent (a resumed onboarding reads it; the walk has its own answer).
let mockConsentGranted = false;
// Whether the server holds a grant, for taking it back (K-986): what the phone knows, or 'unknown' when it cannot say.
let mockConsentHeld: boolean | 'unknown' = false;
const mockConsents = {
  remember: jest.fn(async (_kind: string, _status: string) => {}),
  granted: jest.fn(async () => mockConsentGranted),
  held: jest.fn(async (_kind: string): Promise<boolean | 'unknown'> => mockConsentHeld),
};
// Like the real service (K-231): a refusal throws by name; what went through leaves the phone's health entries behind.
const mockWithdrawHealthData = jest.fn(async () => {
  if (mockConsentStatus !== 200) throw Object.assign(new Error('x'), { name: 'ConsentRefused' });
});
const mockReport = jest.fn();
const mockKeepOnPhone = jest.fn(async (system: 'METRIC' | 'IMPERIAL') => {
  mockUnits = system;
  mockUnitsListeners.forEach((listener) => listener());
});
jest.mock('@/services/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: unknown }) => children,
  useSignedIn: () => mockSignedIn,
  useSubscriptionGate: () => 'open', // the gate after onboarding (K-706) is navigation.test.tsx's
  useAppearance: () => 'light',
  useOnboarding: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (listener: () => void) => (mockOnboardingListeners.add(listener), () => mockOnboardingListeners.delete(listener)),
      () => mockOnboarding,
    ),
  // Like the real hook: the screen re-renders when the choice changes.
  useUnits: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (listener: () => void) => (mockUnitsListeners.add(listener), () => mockUnitsListeners.delete(listener)),
      () => mockUnits,
    ),
  useAppServices: () => ({
    signInWithApple: jest.fn(),
    appleAvailable: async () => false,
    profile: mockProfile,
    signOut: mockSignOut,
    api: mockApi,
    queue: mockQueue,
    report: mockReport,
    withdrawHealthData: mockWithdrawHealthData,
    consents: mockConsents,
    syncHealth: async () => 0, // Today reads Apple Health's weigh-ins first (K-402); none here
    units: { current: () => mockUnits, keepOnPhone: mockKeepOnPhone },
    // Today hands on the program's week off (ADR-037 › 51b); the plan offers them on Monday morning (K-967).
    reminders: {
      era: () => 0,
      keepRestUntil: async () => {},
      keepWeighInWeek: async () => {},
      keepFirstCall: mockKeepFirstCall,
      current: () => mockReminderSettings,
      subscribe: (listener: () => void) => (mockReminderListeners.add(listener), () => mockReminderListeners.delete(listener)),
      turnOn: mockTurnOn,
      turnOff: mockTurnOff,
      turnOnQuietly: mockTurnOnQuietly,
    },
    state: { keep: async () => {} }, // Today keeps the state it read, for the reminders (K-518)
    opens: { previous: async () => null }, // Today counts its open (K-521)
    planPreviews: { keep: mockKeepPreview, current: () => null }, // the plan kept for a paywall opened later in the run (K-967, ADR-091 Ek 7 #1)
    // The first-use guide (K-1065): shown already, so it never opens over the tabs here.
    guide: { seen: async () => true, markSeen: async () => {}, forget: async () => {} },
  }),
}));

const APP = path.resolve(__dirname, '../app');
const THIS_YEAR = new Date().getFullYear();
/** The year the wheel starts on (about_wheel_start). */
const SUGGESTED_YEAR = THIS_YEAR - onboardingParams.wheelStart.age_years;

beforeEach(() => {
  mockSignedIn = true;
  mockOnboarding = 'needed';
  mockUnits = 'METRIC';
  // Like the real service: a store hands back the profile; the plan's Continue marks onboarding done.
  mockProfile.store.mockReset().mockImplementation(async (profile) => profile);
  mockProfile.finish.mockReset().mockImplementation(async () => mockBecome('done'));
  mockSignOut.mockClear();
  mockConsentStatus = 200;
  mockApi.PUT.mockReset().mockImplementation(mockPut);
  mockApi.DELETE.mockReset().mockImplementation(mockConsentAnswer);
  mockApi.POST.mockReset().mockImplementation(mockGenerate);
  mockApi.GET.mockClear();
  mockTrainingDays = [];
  mockServerProgram = null;
  mockStarting = 404;
  mockExtraMoves = [];
  mockFirstCall = '2026-10-19';
  mockPlanSeen = 204;
  mockFirstCallAfterSeen = null;
  mockConsentGranted = false;
  mockProfile.resumed.mockReset().mockReturnValue(null);
  mockReminderSettings = { enabled: false, cue: '' };
  mockTurnOn.mockClear();
  mockTurnOff.mockClear();
  mockQueue.record.mockReset().mockResolvedValue(true);
  mockWithdrawHealthData.mockClear();
  mockConsents.remember.mockClear();
  mockConsents.granted.mockReset().mockImplementation(async () => mockConsentGranted);
  mockConsentHeld = false;
  mockConsents.held.mockReset().mockImplementation(async () => mockConsentHeld);
  mockReport.mockClear();
  mockProfile.refresh.mockReset().mockResolvedValue(undefined);
  mockKeepOnPhone.mockClear();
});

/** The rendered router is itself awaitable, so it is wrapped: returned bare from an async function it would be awaited. */
async function open(url = '/') {
  const router = renderRouter(APP, { initialUrl: url });
  await router;
  await settle();
  return { getPathname: () => router.getPathname() };
}

async function settle() {
  await act(async () => {
    jest.runAllTimers();
  });
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}

/** An answer by the start of its words ("3+ years" read as text, not as a pattern). */
async function choose(name: string) {
  const start = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${start}`) }));
  await settle();
}

const wheel = (label: string) => screen.getByRole('adjustable', { name: label });

/** A wheel stepped as VoiceOver steps it: a swipe up or down per step. */
async function turn(label: string, actionName: 'increment' | 'decrement', times = 1) {
  for (let i = 0; i < times; i++) {
    await fireEvent(wheel(label), 'accessibilityAction', { nativeEvent: { actionName } });
  }
  await settle();
}

/** A lift's row opened (tapped by its name, whatever it shows) and its wheel brought to rest on a row: 0 is the empty bar (K-1058). */
async function pickLoad(move: string, row = 0) {
  const lift = t(`exercises.${move}.name`);
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${lift}, `) }));
  await settle();
  await fireEvent(screen.getByTestId(`wheel-${lift}`), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: tokens.size.touch * row } } });
  await settle();
}

/** Consents recorded or withdrawn through the API. */
const consentCalls = () => [...mockApi.PUT.mock.calls, ...mockApi.DELETE.mock.calls].filter(([p]) => p === '/v1/consents/{kind}');

const continueButton = () => screen.getByRole('button', { name: t('onboarding.continue') });

type Walk = {
  eachStep?: () => void;
  /** The health consent allowed; declined otherwise. */
  allow?: boolean;
  experience?: 'NEW' | 'UNDER_1Y' | 'Y1_3' | 'Y3_PLUS';
  program?: 'build_one_for_me' | 'bring_my_own';
  days?: number;
};

/** Answers every step before `step`, the shortest way (the health consent declined unless `allow`), and stops on it. */
async function walkTo(
  step: 'experience' | 'program' | 'days' | 'consent' | 'about' | 'activity',
  { eachStep = () => {}, allow = false, experience = 'Y1_3', program = 'build_one_for_me', days = 3 }: Walk = {},
) {
  const router = await open();
  eachStep();
  await choose(t('onboarding.goal.lose_fat.title'));
  eachStep();
  if (step === 'experience') return router;
  await choose(t(`onboarding.experience.${experience}`));
  eachStep();
  if (step === 'program') return router;
  await choose(t(`onboarding.program.${program}.title`));
  eachStep();
  if (step === 'days') return router;
  await choose(t('onboarding.days.label', { count: days }));
  eachStep();
  if (step === 'consent') return router;
  if (allow) {
    await press(t('onboarding.healthData.allow'));
  } else {
    await press(t('onboarding.healthData.notNow'));
    eachStep();
    await press(t('onboarding.consent.continueWithout'));
  }
  eachStep();
  if (step === 'about') return router;
  await press(t('onboarding.about.male'));
  if (allow) await turn(t('onboarding.about.weight'), 'increment');
  await press(t('onboarding.continue'));
  eachStep();
  return router;
}

/**
 * From activity: the last answers — the activity, and the starting weights left unset where the walk asks them — and on
 * to the plan being prepared, where the profile is stored (K-967).
 */
async function endWalk(level: 'INACTIVE' | 'LOW_ACTIVE' | 'ACTIVE' | 'VERY_ACTIVE' = 'ACTIVE') {
  await choose(t(`onboarding.activity.${level}`));
  if (screen.queryByRole('header', { name: t('onboarding.weights.title') }) !== null) await press(t('onboarding.weights.skip'));
}

describe('who sees onboarding', () => {
  test.each(['/', '/train', '/coach'])('signed in without a profile: onboarding opens, even from %s', async (url) => {
    const router = await open(url);
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.queryByRole('button', { name: t('coach.entry') })).toBeNull();
  });

  test('signed in with a profile: the tabs, and onboarding is not reachable', async () => {
    mockOnboarding = 'done';
    const router = await open('/onboarding');
    expect(router.getPathname()).toBe('/');
  });

  test('signed out: sign-in, never onboarding', async () => {
    mockSignedIn = false;
    const router = await open('/onboarding');
    expect(router.getPathname()).toBe('/sign-in');
  });

  const named = (name: string) => Object.assign(new Error(name), { name });

  test('not known yet (the first start offline): a screen that asks the server, and can try again', async () => {
    mockOnboarding = 'unknown';
    mockProfile.refresh.mockRejectedValue(named('NoConnection'));
    const router = await open('/');
    expect(router.getPathname()).toBe('/checking');
    expect(mockProfile.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText(t('onboarding.checking.offline'))).toBeOnTheScreen();
    await press(t('onboarding.checking.retry'));
    expect(mockProfile.refresh).toHaveBeenCalledTimes(2);
    expect(screen.getByText(t('onboarding.checking.offline'))).toBeOnTheScreen(); // failed again: said again
    expect(screen.getByRole('button', { name: t('onboarding.checking.retry') })).toBeOnTheScreen();
  });

  test('the answer arriving on a retry moves on by itself: no profile → onboarding', async () => {
    mockOnboarding = 'unknown';
    mockProfile.refresh.mockRejectedValueOnce(named('NoConnection')).mockImplementationOnce(async () => mockBecome('needed'));
    const router = await open('/');
    await press(t('onboarding.checking.retry'));
    expect(router.getPathname()).toBe('/onboarding');
  });

  test('a server that answers with an error is not called "no connection"', async () => {
    mockOnboarding = 'unknown';
    mockProfile.refresh.mockRejectedValue(named('ProfileReadFailed'));
    await open('/');
    expect(screen.getByText(t('onboarding.checking.serverError'))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.checking.offline'))).toBeNull();
  });

  test('stuck on the checking screen, the user can still sign out', async () => {
    mockOnboarding = 'unknown';
    mockProfile.refresh.mockRejectedValue(named('ProfileReadFailed'));
    await open('/');
    await press(t('onboarding.signOut'));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('the walk through', () => {
  test('an answer is one tap: it is kept and the next question opens, with nothing to confirm', async () => {
    const router = await open();
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull();
    await choose(t('onboarding.goal.decide_for_me.title'));
    expect(router.getPathname()).toBe('/onboarding/experience');
  });

  test('"Decide for me" is the recommended answer, first; the other goals stay one tap away (ADR-072 #2, K-222)', async () => {
    await open();
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual([
      `${t('onboarding.goal.decide_for_me.title')}, ${t('onboarding.recommended')}, ${t('onboarding.goal.decide_for_me.body')}`,
      t('onboarding.goal.lose_fat.title'),
      t('onboarding.goal.build_muscle.title'),
    ]);
  });

  test('Sign out on the first question is a small, quiet text link at the foot, not a chip among the answers (K-1066)', async () => {
    await open();
    const link = screen.getByRole('button', { name: t('onboarding.signOut') });
    // No fill: the words alone, muted and small.
    expect(StyleSheet.flatten(link.props.style).backgroundColor).toBeUndefined();
    const words = StyleSheet.flatten(screen.getByText(t('onboarding.signOut')).props.style) as { fontSize: number };
    expect(words.fontSize).toBe(tokens.type.bodySmall);
    // After the goals and their note, not between them.
    const labels = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel as string | undefined);
    expect(labels.indexOf(t('onboarding.signOut'))).toBe(labels.length - 1);
    await fireEvent.press(link);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  test('going back keeps the answer', async () => {
    const router = await open();
    await choose(t('onboarding.goal.build_muscle.title'));
    expect(router.getPathname()).toBe('/onboarding/experience');
    await press(t('onboarding.back'));
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.getByRole('radio', { name: new RegExp(`^${t('onboarding.goal.build_muscle.title')}`) })).toBeChecked();
  });

  test("the whole walk sends one profile, with the user's answers, once the last question is answered (K-967)", async () => {
    const router = await open();
    await choose(t('onboarding.goal.decide_for_me.title'));
    await choose(t('onboarding.experience.Y1_3'));
    await choose(t('onboarding.program.build_one_for_me.title'));
    await choose(t('onboarding.days.label', { count: 2 }));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    expect(router.getPathname()).toBe('/onboarding/about');
    await turn(t('onboarding.about.height'), 'increment', 2);
    await turn(t('onboarding.about.born'), 'decrement', 3);
    await press(t('onboarding.about.female'));
    await press(t('onboarding.continue'));
    expect(router.getPathname()).toBe('/onboarding/activity');
    await choose(t('onboarding.activity.LOW_ACTIVE'));
    // An own program: the starting weights are the last question.
    expect(router.getPathname()).toBe('/onboarding/weights');
    expect(mockProfile.store).not.toHaveBeenCalled();
    await press(t('onboarding.weights.skip'));
    expect(router.getPathname()).toBe('/onboarding/preparing');
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(mockProfile.store).toHaveBeenCalledWith({
      goal: 'DECIDE_FOR_ME',
      sex: 'FEMALE',
      heightCm: onboardingParams.wheelStart.height_cm + 2,
      birthYear: SUGGESTED_YEAR - 3,
      activityLevel: 'LOW_ACTIVE',
      experience: 'Y1_3',
      programChoice: 'BUILD_ONE_FOR_ME',
      schedule: {
        trainingDays: ['MONDAY', 'THURSDAY'],
        checkInDay: 'MONDAY',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      units: 'METRIC',
    });
  });

  test('a save that does not go through says so, and the same answers go again', async () => {
    mockProfile.store.mockRejectedValueOnce(Object.assign(new Error('profile save: no answer'), { name: 'NoConnection' }));
    const router = await walkTo('activity');
    await endWalk();
    expect(screen.getByText(t('onboarding.saveFailed'))).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/onboarding/preparing');
    await press(t('onboarding.tryAgain'));
    expect(mockProfile.store).toHaveBeenCalledTimes(2);
    expect(mockProfile.store.mock.calls[1][0]).toEqual(mockProfile.store.mock.calls[0][0]);
  });

  test('a save that fails again can be tried again again: a failure never leaves the user stuck', async () => {
    mockProfile.store
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoConnection' }))
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoConnection' }));
    await walkTo('activity');
    await endWalk();
    await press(t('onboarding.tryAgain'));
    expect(screen.getByText(t('onboarding.saveFailed'))).toBeOnTheScreen();
    await press(t('onboarding.tryAgain'));
    expect(mockProfile.store).toHaveBeenCalledTimes(3);
    expect(screen.getByRole('button', { name: t('onboarding.preparing.see') })).toBeEnabled();
  });

  test('a server that refuses (not the network) is not called a connection problem', async () => {
    mockProfile.store.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'ProfileSaveFailed' }));
    await walkTo('activity');
    await endWalk();
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    expect(mockReport).toHaveBeenCalledWith({ name: 'ProfileSaveFailed' });
  });

  test('once the plan is seen, Continue opens the tabs, and there is no way back into onboarding', async () => {
    const router = await walkTo('activity');
    await endWalk();
    expect(mockProfile.finish).not.toHaveBeenCalled();
    await press(t('onboarding.preparing.see'));
    await press(t('onboarding.continue'));
    expect(mockProfile.finish).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/');
    expect(screen.getByRole('header', { name: t('screens.today.title') })).toBeOnTheScreen();
    expect(appRouter.canGoBack()).toBe(false);
  });

  test('while the answers are saved, nothing is sent twice and the plan cannot be opened yet', async () => {
    let finish = (_: unknown) => {};
    mockProfile.store.mockImplementation((profile) => new Promise((resolve) => (finish = () => resolve(profile))));
    await walkTo('activity');
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('onboarding.preparing.see') })).toBeDisabled();
    await act(async () => finish(undefined));
    await settle();
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('onboarding.preparing.see') })).toBeEnabled();
  });

  test('imperial all the way: feet and inches go out as centimetres, with the imperial choice', async () => {
    await walkTo('about');
    await press(t('onboarding.about.imperial'));
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledWith(
      expect.objectContaining({ heightCm: onboardingParams.wheelStart.height_cm, units: 'IMPERIAL' }),
    );
  });

  test('going back keeps the answers: height, year, sex, the days', async () => {
    await walkTo('about');
    await turn(t('onboarding.about.height'), 'decrement', 4);
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await press(t('onboarding.back'));
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue).toEqual({
      text: `${onboardingParams.wheelStart.height_cm - 4} ${t('units.cmUnit')}`,
    });
    expect(screen.getByRole('button', { name: t('onboarding.about.male') })).toBeSelected();
    expect(continueButton()).toBeEnabled();
    await press(t('onboarding.back')); // the health consent
    await press(t('onboarding.back'));
    expect(screen.getByRole('radio', { name: t('onboarding.days.label', { count: 3 }) })).toBeChecked();
  });

  test('no step shows a missing text key', async () => {
    // A missing key shows "[missing: …]"; a placeholder left unfilled shows "{name}".
    const clean = () => {
      expect(screen.queryByText(/\[missing:/)).toBeNull();
      expect(screen.queryByText(/\{\w+\}/)).toBeNull();
    };
    await walkTo('activity', { eachStep: clean });
    clean();
  });

  test('the first step offers a way out: signing out (a different Apple ID)', async () => {
    await open();
    await press(t('onboarding.signOut'));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
});

describe('steps off the walk (ADR-069 #3, ADR-072 #8)', () => {
  test.each(['/onboarding/foods', '/onboarding/photos', '/onboarding/expectations', '/onboarding/apple-health'])(
    'nothing leads to %s, a link neither: it lands on the first question',
    async (url) => {
      const router = await open(url);
      expect(router.getPathname()).toBe('/onboarding');
      expect(screen.getByRole('header', { name: t('onboarding.goal.title') })).toBeOnTheScreen();
    },
  );
});

describe('what the words promise is what the parameters say', () => {
  test('the photo gap, the quiet days and the check-in day are filled in, not written out', async () => {
    const en = jest.requireActual<Record<string, Record<string, Record<string, unknown>>>>('../../../../data/copy/en.json');
    const onboarding = en.onboarding as Record<string, Record<string, unknown>>;
    expect(JSON.stringify(onboarding.photos)).not.toMatch(/\b4\b|[Ff]our/);
    expect(JSON.stringify(onboarding.expectations)).not.toMatch(/two weeks|Monday/);
  });
});

describe('experience (ADR-072 #3)', () => {
  test('four answers, in years; the one chosen opens the program question', async () => {
    const router = await walkTo('experience');
    expect(screen.getByText(t('onboarding.experience.why'))).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      ['NEW', 'UNDER_1Y', 'Y1_3', 'Y3_PLUS'].map((level) => t(`onboarding.experience.${level}`)),
    );
    await choose(t('onboarding.experience.Y3_PLUS'));
    expect(router.getPathname()).toBe('/onboarding/program');
    await press(t('onboarding.back'));
    expect(screen.getByRole('radio', { name: t('onboarding.experience.Y3_PLUS') })).toBeChecked();
  });
});

describe('program (ADR-072 #2)', () => {
  test('"Build it for me" is recommended, first; "I have my own" is a tap away', async () => {
    await walkTo('program');
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual([
      `${t('onboarding.program.build_one_for_me.title')}, ${t('onboarding.recommended')}, ${t('onboarding.program.build_one_for_me.body')}`,
      `${t('onboarding.program.bring_my_own.title')}, ${t('onboarding.program.bring_my_own.body')}`,
    ]);
  });

  test('bringing a program opens its branch: the program is brought in in place of the days (K-968)', async () => {
    const router = await walkTo('program');
    await choose(t('onboarding.program.bring_my_own.title'));
    expect(router.getPathname()).toBe('/onboarding/own-program');
  });
});

describe('days (ADR-072 #4)', () => {
  test('two to five boxes and nothing else to answer: last month and a usual time are no longer asked', async () => {
    await walkTo('days');
    expect(screen.getByText(t('onboarding.days.note'))).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      [2, 3, 4, 5].map((count) => t('onboarding.days.label', { count })),
    );
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull();
  });

  test('three is chosen when the question opens (prototype #ob-days); the way on is still a tap on a box', async () => {
    const router = await walkTo('days');
    expect(screen.getByRole('radio', { name: t('onboarding.days.label', { count: 3 }) })).toBeChecked();
    for (const count of [2, 4, 5]) expect(screen.getByRole('radio', { name: t('onboarding.days.label', { count }) })).not.toBeChecked();
    // One way on, as before: the box. Tapping the one chosen confirms it.
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull();
    await choose(t('onboarding.days.label', { count: 3 }));
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });

  test('another box replaces the three, and the days sent are that count\'s', async () => {
    await walkTo('days');
    await choose(t('onboarding.days.label', { count: 5 }));
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    const sent = mockProfile.store.mock.calls[0][0] as { schedule: { trainingDays: unknown } };
    expect(sent.schedule.trainingDays).toEqual(defaultTrainingDays(5));
  });

  test('a box places the days itself, from the parameter, and moves on (We place the days)', async () => {
    const router = await walkTo('activity', { days: 4 });
    expect(router.getPathname()).toBe('/onboarding/activity');
    await endWalk();
    const sent = mockProfile.store.mock.calls[0][0] as { schedule: Record<string, unknown> };
    expect(sent.schedule.trainingDays).toEqual(defaultTrainingDays(4));
    expect(sent.schedule).not.toHaveProperty('sessionsLastMonth');
    expect(sent.schedule).not.toHaveProperty('usualTrainingTime');
  });
});

describe('the step indicator follows the branch', () => {
  const indicator = (step: number, total: number) => screen.getByLabelText(t('onboarding.progress', { step, total }));

  // The totals written out, not worked out from flow.ts (K-966 review): the indicator is checked against the walk the
  // product decided (ADR-072 #2), so a walk that changed by mistake fails here.
  test.each([
    ['a new lifter', 'NEW', 'build_one_for_me', 7],
    ['an experienced lifter', 'Y3_PLUS', 'build_one_for_me', 8],
  ] as const)('%s: step 4 of %s', async (_, experience, program, total) => {
    await walkTo('days', { experience, program });
    expect(indicator(4, total)).toBeOnTheScreen();
  });

  test('an own program: bringing it in is the fourth of nine steps, then its review, in place of the days (K-968), the weights last', async () => {
    await walkTo('program', { experience: 'UNDER_1Y' });
    await choose(t('onboarding.program.bring_my_own.title'));
    expect(indicator(4, 9)).toBeOnTheScreen();
  });

  test('the starting weights are the last step: 8 of 8', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    expect(indicator(8, 8)).toBeOnTheScreen();
  });

  test('on the first question: step 1 of the shortest walk (no answers yet: the new lifter)', async () => {
    await open();
    expect(indicator(1, 7)).toBeOnTheScreen();
  });

  test('the bar has the same number of segments on the first question and after every answer that changes the branch (K-1057 #10)', async () => {
    const segments = () => screen.getAllByTestId('onboarding-segment').length;
    await open();
    expect(segments()).toBe(9);
    await choose(t('onboarding.goal.lose_fat.title'));
    expect(segments()).toBe(9);
    await choose(t('onboarding.experience.Y3_PLUS'));
    expect(segments()).toBe(9);
    await choose(t('onboarding.program.bring_my_own.title'));
    expect(segments()).toBe(9);
  });

  test('the health consent no longer changes the walk: the foods to avoid moved to Settings (ADR-072 #8)', async () => {
    await walkTo('about');
    expect(indicator(6, 8)).toBeOnTheScreen();
    await press(t('onboarding.back'));
    await press(t('onboarding.healthData.allow'));
    expect(indicator(6, 8)).toBeOnTheScreen();
  });
});

describe('#ob-consent: the health data consent (K-312, ADR-007, GDPR Art. 9)', () => {
  test('what it covers in three lines; the full text, whose version is recorded, one tap away', async () => {
    await walkTo('consent');
    expect(screen.getByRole('header', { name: t('onboarding.consent.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.consent.why'))).toBeOnTheScreen();
    for (const line of ['kept', 'sold', 'deleted']) expect(screen.getByText(t(`onboarding.consent.${line}`))).toBeOnTheScreen();
    expect(screen.queryByText(t('consent.health_data.points.collected'))).toBeNull();
    await press(t('onboarding.consent.fullText'));
    expect(screen.getByText(t('consent.health_data.points.collected'))).toBeOnTheScreen();
  });

  test('"Allow" records the version of that text, then moves on', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(mockApi.PUT).toHaveBeenCalledWith('/v1/consents/{kind}', {
      params: { path: { kind: 'HEALTH_DATA' } },
      body: { textVersion: t('consent.health_data.version') },
    });
    expect(mockConsents.remember).toHaveBeenCalledWith('HEALTH_DATA', 'GRANTED');
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('"Not now": nothing recorded; it says what that means, and the way on is "Continue without"', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(screen.getByText(t('onboarding.healthData.declinedNote'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('onboarding.healthData.allow') })).toBeOnTheScreen();
    await press(t('onboarding.consent.continueWithout'));
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(mockApi.PUT).not.toHaveBeenCalled();
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
  });

  test('declined all the way: no health record is sent', async () => {
    await walkTo('activity');
    await endWalk();
    expect(mockQueue.record).not.toHaveBeenCalled();
    expect(mockProfile.store).toHaveBeenCalledWith(expect.not.objectContaining({ food: expect.anything() }));
  });

  test('a consent the server did not record says so, and does not move on', async () => {
    mockConsentStatus = 503;
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    // The server answered (503): not called a connection problem.
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });

  test('allowed: the weight is asked, and goes as the first weigh-in after the profile; no waist, no foods', async () => {
    const order: string[] = [];
    mockQueue.record.mockImplementation(async (record) => (order.push((record as { kind: string }).kind), true));
    mockProfile.store.mockImplementation(async (profile) => {
      order.push('profile');
      return profile;
    });
    await walkTo('activity', { allow: true });
    await endWalk();
    expect(order).toEqual(['profile', 'weighIn']);
    expect(mockQueue.record).toHaveBeenCalledWith({
      kind: 'weighIn',
      body: expect.objectContaining({
        kg: onboardingParams.wheelStart.weight_kg + onboardingParams.weightWheel.step_kg,
        source: 'MANUAL',
        clientId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      }),
    });
  });

  test('allowed, the weight counts only once its wheel is moved: the suggestion is never sent as a weigh-in', async () => {
    await walkTo('about', { allow: true });
    await press(t('onboarding.about.male'));
    expect(continueButton()).toBeDisabled();
    // VoiceOver hears why: the weight is not set yet, and how to set it (review #463).
    expect(wheel(t('onboarding.about.weight')).props.accessibilityValue.text).toBe(
      t('onboarding.wheel.unset', { value: `${onboardingParams.wheelStart.weight_kg}.0 ${t('units.kgUnit')}` }),
    );
    expect(wheel(t('onboarding.about.weight')).props.accessibilityHint).toBe(t('onboarding.wheel.unsetHint'));
    await turn(t('onboarding.about.weight'), 'decrement');
    expect(continueButton()).toBeEnabled();
    expect(wheel(t('onboarding.about.weight')).props.accessibilityHint).toBeUndefined();
  });

  test('while "Allow" is on its way, "Not now" and back are off: the last choice is the one that counts', async () => {
    let answer: (value: Awaited<ReturnType<typeof mockConsentAnswer>>) => void = () => {};
    mockApi.PUT.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await walkTo('consent');
    const overlapNote = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => {
        void fireEvent.press(screen.getByRole('button', { name: t('onboarding.healthData.allow') }));
        void fireEvent.press(screen.getByRole('button', { name: t('onboarding.healthData.allow') }));
      });
    } finally {
      overlapNote.mockRestore();
    }
    expect(mockApi.PUT).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('onboarding.healthData.notNow') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('onboarding.back') })).toBeDisabled();
    await act(async () => answer({ data: { status: 'GRANTED' }, response: new Response(null, { status: 200 }) }));
  });

  test('allowed, the consent can be taken back here: withdrawn on the server, the weight cleared, not asked again', async () => {
    const router = await walkTo('about', { allow: true });
    await press(t('onboarding.about.male'));
    await turn(t('onboarding.about.weight'), 'increment');
    await press(t('onboarding.back'));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    await press(t('onboarding.healthData.withdraw'));
    // K-231: the one path that confirms the deletion on the server and forgets the phone's health entries.
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await press(t('onboarding.back'));
    await press(t('onboarding.healthData.allow'));
    expect(continueButton()).toBeDisabled(); // the weight went with the consent: set again before going on
  });

  test('declined, then back and allowed: the weight is asked', async () => {
    await walkTo('about');
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await press(t('onboarding.back'));
    await press(t('onboarding.healthData.allow'));
    expect(wheel(t('onboarding.about.weight'))).toBeOnTheScreen();
  });

  test('changing the units after setting a weight clears it: 84.5 kg must not become 84.5 lb', async () => {
    await walkTo('about', { allow: true });
    await press(t('onboarding.about.male'));
    await turn(t('onboarding.about.weight'), 'increment');
    expect(continueButton()).toBeEnabled();
    await press(t('onboarding.about.imperial'));
    expect(continueButton()).toBeDisabled();
  });

  test('imperial weight all the way: 180 lb goes as 81.65 kg', async () => {
    await walkTo('about', { allow: true });
    await press(t('onboarding.about.imperial'));
    const start = Number(String(wheel(t('onboarding.about.weight')).props.accessibilityValue.text).split(' ')[0]);
    await turn(t('onboarding.about.weight'), start > 180 ? 'decrement' : 'increment', Math.abs(start - 180));
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockQueue.record).toHaveBeenCalledWith(expect.objectContaining({ kind: 'weighIn', body: expect.objectContaining({ kg: 81.65 }) }));
    expect(mockQueue.record).toHaveBeenCalledTimes(1); // no waist: not asked any more (ADR-072 #2)
    expect(mockProfile.store).toHaveBeenCalledWith(expect.objectContaining({ units: 'IMPERIAL' }));
  });

  describe('the optional waist on the about step (K-1272, ADR-098 #4)', () => {
    const waistField = () => screen.getByLabelText(t('onboarding.about.waist.centimetres'));
    const typeWaist = async (text: string) => {
      await fireEvent.changeText(waistField(), text);
      await act(async () => {});
    };

    test('allowed: the waist is asked as an optional field; left empty it blocks nothing and nothing is queued for it', async () => {
      await walkTo('about', { allow: true });
      expect(waistField()).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.about.waist.why'))).toBeOnTheScreen();
      await press(t('onboarding.about.male'));
      await turn(t('onboarding.about.weight'), 'increment');
      expect(continueButton()).toBeEnabled();
      await press(t('onboarding.continue'));
      await endWalk();
      expect(mockQueue.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'waist' }));
    });

    test('typed, it goes after the weigh-in, in cm, on the same step; no body fat figure is on the screen (U4)', async () => {
      const order: string[] = [];
      mockQueue.record.mockImplementation(async (record) => (order.push((record as { kind: string }).kind), true));
      await walkTo('about', { allow: true });
      await press(t('onboarding.about.female'));
      await turn(t('onboarding.about.weight'), 'increment');
      await typeWaist('72.5');
      expect(screen.queryByText(/body fat|fat percent|\d\s?%/i)).toBeNull();
      await press(t('onboarding.continue'));
      await endWalk();
      expect(order).toEqual(['weighIn', 'waist']);
      expect(mockQueue.record).toHaveBeenCalledWith({
        kind: 'waist',
        body: { clientId: expect.stringMatching(/^[0-9a-f-]{36}$/), measuredOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), cm: 72.5 },
      });
    });

    test('a waist that is not a number holds Continue back; clearing it frees it', async () => {
      await walkTo('about', { allow: true });
      await press(t('onboarding.about.female'));
      await turn(t('onboarding.about.weight'), 'increment');
      await typeWaist('abc');
      expect(continueButton()).toBeDisabled();
      await typeWaist('');
      expect(continueButton()).toBeEnabled();
    });

    test('imperial: asked in inches', async () => {
      await walkTo('about', { allow: true });
      await press(t('onboarding.about.imperial'));
      expect(screen.getByLabelText(t('onboarding.about.waist.inches'))).toBeOnTheScreen();
    });

    test('without the health consent there is no waist field (health data, ADR-030 #25)', async () => {
      await walkTo('about');
      expect(screen.queryByLabelText(t('onboarding.about.waist.centimetres'))).toBeNull();
    });
  });

  test('allowed, no step shows a missing text key or an unfilled placeholder either', async () => {
    const clean = () => {
      expect(screen.queryByText(/\[missing:/)).toBeNull();
      expect(screen.queryByText(/\{\w+\}/)).toBeNull();
    };
    await walkTo('activity', { eachStep: clean, allow: true });
    clean();
  });
});

describe('#ob-consent walked again after a close: the last choice is the one that counts (K-986, GDPR Art. 7(3))', () => {
  // Closed after "Allow" and before the profile was saved: the next start finds no profile and walks from the goal again,
  // while the server and the phone still hold the grant.
  beforeEach(() => {
    mockConsentGranted = true;
    mockConsentHeld = true;
  });

  test('"Not now", then "Continue without": the grant is withdrawn, no weight is asked and no weigh-in is sent', async () => {
    const router = await walkTo('consent');
    expect(mockConsents.held).toHaveBeenCalledWith('HEALTH_DATA'); // the screen opens on what the phone remembers
    await press(t('onboarding.healthData.notNow'));
    expect(mockWithdrawHealthData).not.toHaveBeenCalled(); // "Not now" alone records nothing
    await press(t('onboarding.consent.continueWithout'));
    // K-231: the one path that withdraws on the server and leaves the phone's record withdrawn (app-services.test.ts).
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(mockQueue.record).not.toHaveBeenCalled();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('"Continue without" pressed before the phone has answered waits for it: the grant is still withdrawn', async () => {
    let known: (granted: boolean) => void = () => {};
    mockConsents.held.mockImplementation(() => new Promise<boolean>((resolve) => (known = resolve)));
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    // Not awaited: the press is answered only once the phone knows.
    await act(async () => {
      void fireEvent.press(screen.getByRole('button', { name: t('onboarding.consent.continueWithout') }));
    });
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(screen.getByRole('button', { name: t('onboarding.healthData.allow') })).toBeDisabled();
    await act(async () => known(true));
    await settle();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('a withdrawal that does not go through says so, stays, and "Continue without" tries it again', async () => {
    mockConsentStatus = 503;
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    // VoiceOver hears it too (K-815), and hears it again when the retry fails again.
    expect(said).toHaveBeenLastCalledWith(t('onboarding.serverError'));
    said.mockClear();
    await press(t('onboarding.consent.continueWithout'));
    expect(said).toHaveBeenCalledWith(t('onboarding.serverError'));
    said.mockRestore();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(2);
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(mockReport).toHaveBeenCalledWith({ name: 'ConsentRefused' });
    mockConsentStatus = 200;
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(3);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByText(t('onboarding.serverError'))).toBeNull();
  });

  test('"Allow" again records the same text again and nothing is withdrawn: the weight is asked', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(consentCalls()).toEqual([
      ['/v1/consents/{kind}', { params: { path: { kind: 'HEALTH_DATA' } }, body: { textVersion: t('consent.health_data.version') } }],
    ]);
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(wheel(t('onboarding.about.weight'))).toBeOnTheScreen();
  });

  test('withdrawn here already, "Continue without" later does not withdraw twice', async () => {
    await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    await press(t('onboarding.back'));
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('the server could not say (it answered with an error): taken as held and withdrawn, a no-op if none was given', async () => {
    mockConsentHeld = 'unknown';
    const router = await walkTo('about');
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('the phone could not answer at all: withdrawn too', async () => {
    mockConsents.held.mockRejectedValue(new Error('locked'));
    await walkTo('about');
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('an "Allow" whose answer was lost may have been recorded: "Continue without" afterwards withdraws it', async () => {
    mockConsentHeld = false; // nothing held when the screen opened
    mockApi.PUT.mockRejectedValueOnce(new TypeError('Network request failed'));
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(screen.getByText(t('onboarding.healthData.failed'))).toBeOnTheScreen();
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('never given: "Continue without" withdraws nothing', async () => {
    mockConsentGranted = false;
    mockConsentHeld = false;
    await walkTo('about');
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
    expect(consentCalls()).toEqual([]);
  });
});

describe('#ob-about (ADR-072 #2)', () => {
  test('height and year on wheels, starting on the suggestion; sex in two options, for the energy math', async () => {
    await walkTo('about');
    expect(screen.getByText(t('onboarding.about.why'))).toBeOnTheScreen();
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue).toEqual({
      text: `${onboardingParams.wheelStart.height_cm} ${t('units.cmUnit')}`,
    });
    expect(wheel(t('onboarding.about.born')).props.accessibilityValue).toEqual({ text: `${SUGGESTED_YEAR} ${t('onboarding.about.year')}` });
    expect(screen.getByText(t('onboarding.about.sex'))).toBeOnTheScreen();
    expect(continueButton()).toBeDisabled(); // the sex is not suggested
    await press(t('onboarding.about.female'));
    expect(continueButton()).toBeEnabled();
  });

  test('Continue is grey with a reason: one line under it names the missing sex, and both sex choices are outlined in the accent until one is picked', async () => {
    await walkTo('about');
    expect(screen.getByText(t('onboarding.about.pickSex'))).toBeOnTheScreen();
    for (const sex of ['male', 'female']) {
      const outline = StyleSheet.flatten(screen.getByRole('button', { name: t(`onboarding.about.${sex}`) }).props.style) as { borderColor: string; borderWidth: number };
      expect(outline.borderColor).toBe(palettes.light.accent);
      expect(outline.borderWidth).toBe(tokens.border.outline);
    }
    await press(t('onboarding.about.female'));
    expect(screen.queryByText(t('onboarding.about.pickSex'))).toBeNull();
    const chosen = StyleSheet.flatten(screen.getByRole('button', { name: t('onboarding.about.male') }).props.style) as { borderColor: string };
    expect(chosen.borderColor).not.toBe(palettes.light.accent);
  });

  test('neither sex is chosen when the question opens: it feeds the energy math, so it is always the answer given', async () => {
    await walkTo('about');
    expect(screen.getByRole('button', { name: t('onboarding.about.male') })).not.toBeSelected();
    expect(screen.getByRole('button', { name: t('onboarding.about.female') })).not.toBeSelected();
  });

  test('a year under 18 cannot be chosen: the wheel ends on the youngest adult year (ADR-027 #13)', async () => {
    await walkTo('about');
    await turn(t('onboarding.about.born'), 'increment', onboardingParams.wheelStart.age_years);
    expect(wheel(t('onboarding.about.born')).props.accessibilityValue).toEqual({
      text: `${THIS_YEAR - onboardingParams.adultMinYearGap} ${t('onboarding.about.year')}`,
    });
  });

  test('imperial users get feet and inches; the choice of units is made here too (K-310)', async () => {
    await walkTo('about');
    await press(t('onboarding.about.imperial'));
    expect(mockKeepOnPhone).toHaveBeenCalledWith('IMPERIAL'); // no profile yet: no network needed
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue.text).toMatch(new RegExp(t('units.ftUnit')));
  });
});

describe('icons on the answers (prototype #ob-exp, #ob-activity, #ob-consent; ADR-070 Ek 2 #3, K-1049)', () => {
  const icons = () => screen.getAllByTestId(/^symbol-/).map((icon) => icon.props.name);

  test('experience: a seed to a flame, one for each answer, in the answers\' order', async () => {
    await walkTo('experience');
    expect(icons()).toEqual(['leaf', 'dumbbell', 'chart.line.uptrend.xyaxis', 'flame']);
    // Decoration: each radio is still named by its words alone.
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      ['NEW', 'UNDER_1Y', 'Y1_3', 'Y3_PLUS'].map((level) => t(`onboarding.experience.${level}`)),
    );
  });

  test('activity: sitting, walking, standing, hard work', async () => {
    await walkTo('activity');
    expect(icons()).toEqual(['chair', 'figure.walk', 'figure.stand', 'hammer']);
  });

  test('the health data: a lock, a crossed-out sale, a bin, one for each of the three lines', async () => {
    await walkTo('consent');
    expect(icons()).toEqual(['lock', 'nosign', 'trash']);
  });

  test('the goal and the program choice carry none: the prototype has none there', async () => {
    await open();
    expect(screen.queryAllByTestId(/^symbol-/)).toEqual([]);
  });

  test('bringing a program: importing, typing and reading a document each have theirs (K-1283)', async () => {
    await walkTo('program');
    await choose(t('onboarding.program.bring_my_own.title'));
    expect(icons()).toEqual(['square.and.arrow.down', 'square.and.pencil', 'doc.text.viewfinder']);
  });
});

describe('#ob-activity: the four NASEM levels, each a day to recognise (ADR-027 #6)', () => {
  test('four answers in a few words; the whole day, training included', async () => {
    await walkTo('activity');
    expect(screen.getByText(t('onboarding.activity.why'))).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      ['INACTIVE', 'LOW_ACTIVE', 'ACTIVE', 'VERY_ACTIVE'].map((level) => t(`onboarding.activity.${level}`)),
    );
  });
});

const startingWeightsSent = () => mockApi.PUT.mock.calls.filter(([path]) => path === '/v1/program/starting-weights');
const KG = (value: number) => t('units.kg', { value });
const S = onboardingParams.startingWeightStepper;

describe('#ob-weights: the starting weights (ADR-072 #3, #5)', () => {
  const name = (move: string) => t(`exercises.${move}.name`);

  test('never for a new lifter: from activity straight to the plan being prepared, no weights sent', async () => {
    const router = await walkTo('activity', { experience: 'NEW' });
    await choose(t('onboarding.activity.ACTIVE'));
    expect(router.getPathname()).toBe('/onboarding/preparing');
    expect(startingWeightsSent()).toEqual([]);
  });

  test('three moves, each "Not set" at first, with no wheel open; a tap opens a lift\'s wheel, one at a time, and the row shows its value', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    expect(screen.getByRole('header', { name: t('onboarding.weights.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.weights.why', { reps: onboardingParams.startingWeightReps }))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.weights.tap'))).toBeOnTheScreen();
    for (const move of onboardingParams.startingWeightMoves) {
      expect(screen.getByLabelText(`${name(move)}, ${t('onboarding.weights.unset')}`)).toBeOnTheScreen();
    }
    expect(screen.getAllByRole('button', { name: new RegExp(`${t('onboarding.weights.unset')}$`) }).map((row) => row.props.accessibilityLabel)).toEqual(
      ['squat', 'bench_press', 'romanian_deadlift'].map((move) => `${name(move)}, ${t('onboarding.weights.unset')}`),
    );
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.queryByRole('adjustable')).toBeNull();
    const [first, second] = onboardingParams.startingWeightMoves;
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name(first)}, `) }));
    await settle();
    expect(screen.getByRole('adjustable', { name: name(first) })).toBeOnTheScreen();
    // Opened, it is still not set: the wheel's middle row is a place to start, not a weight (ADR-072).
    expect(screen.getByLabelText(`${name(first)}, ${t('onboarding.weights.unset')}`)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull(); // nothing set: the one dock button is Skip
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name(second)}, `) }));
    await settle();
    expect(screen.getAllByRole('adjustable')).toHaveLength(1);
    expect(screen.getByRole('adjustable', { name: name(second) })).toBeOnTheScreen();
    // A tap on the open lift closes it again.
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name(second)}, `) }));
    await settle();
    expect(screen.queryByRole('adjustable')).toBeNull();
  });

  test('coming to rest on the empty bar sets it; a step up is a pair of plates, a step down the bar again', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    const squat = name('squat');
    await pickLoad('squat');
    expect(screen.getByLabelText(`${squat}, ${KG(S.start_kg)}`)).toBeOnTheScreen();
    await turn(squat, 'increment');
    expect(screen.getByLabelText(`${squat}, ${KG(S.start_kg + S.step_kg)}`)).toBeOnTheScreen();
    await turn(squat, 'decrement');
    expect(screen.getByLabelText(`${squat}, ${KG(S.start_kg)}`)).toBeOnTheScreen();
  });

  test('flicking to a number sets the lift in the user\'s unit: pounds in 5 lb rows, kept in kg like the stepper kept them', async () => {
    mockUnits = 'IMPERIAL';
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    await pickLoad('bench_press', 28);
    const bench = name('bench_press');
    expect(screen.getByLabelText(`${bench}, ${t('units.lb', { value: S.start_lb + 28 * S.step_lb })}`)).toBeOnTheScreen();
    await press(t('onboarding.continue'));
    expect(startingWeightsSent()).toEqual([
      ['/v1/program/starting-weights', { body: { weights: [{ exerciseId: 'bench_press', kg: kgFromWheel(S.start_lb + 28 * S.step_lb, 'IMPERIAL') }] } }],
    ]);
  });

  test('one dock button: "Skip for now" while nothing is set, "Continue" once a lift is; never both', async () => {
    await walkTo('activity', { experience: 'Y1_3' });
    await choose(t('onboarding.activity.ACTIVE'));
    expect(t('onboarding.weights.skip')).toBe('Skip for now');
    expect(screen.getByRole('button', { name: t('onboarding.weights.skip') })).toBeEnabled();
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull();
    await pickLoad('bench_press');
    expect(continueButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: t('onboarding.weights.skip') })).toBeNull();
  });

  test('"Not set" is a quiet empty slot (muted, small, a plus), not a value in display type; a set load is the value', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    const row = screen.getByLabelText(`${name('squat')}, ${t('onboarding.weights.unset')}`);
    const empty = StyleSheet.flatten(within(row).getByText(t('onboarding.weights.unset')).props.style) as { color: string; fontFamily?: string; fontSize: number };
    expect(empty.color).toBe(palettes.light.muted);
    expect(empty.fontFamily).toBeUndefined();
    expect(empty.fontSize).toBeLessThanOrEqual(tokens.type.body);
    expect(within(row).getByTestId('symbol-plus')).toBeOnTheScreen();
    await pickLoad('squat');
    const set = screen.getByLabelText(`${name('squat')}, ${KG(S.start_kg)}`);
    expect(StyleSheet.flatten(within(set).getByText(KG(S.start_kg)).props.style)).toMatchObject({ fontFamily: tokens.font.display });
    expect(within(set).queryByTestId('symbol-plus')).toBeNull();
  });

  test('each weight set becomes its move\'s first target, sent once the program is built; one left unset is skipped', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    await pickLoad('squat', 1);
    await pickLoad('bench_press');
    await press(t('onboarding.continue'));
    expect(mockApi.POST.mock.invocationCallOrder[0]).toBeLessThan(mockApi.PUT.mock.invocationCallOrder.at(-1)!);
    expect(startingWeightsSent()).toEqual([
      ['/v1/program/starting-weights', { body: { weights: [
        { exerciseId: 'squat', kg: S.start_kg + S.step_kg },
        { exerciseId: 'bench_press', kg: S.start_kg },
      ] } }],
    ]);
  });

  test('a lift set by mistake goes back to "Not set" with Clear; nothing is sent for it, and Continue waits again', async () => {
    await walkTo('activity', { experience: 'Y3_PLUS' });
    await choose(t('onboarding.activity.ACTIVE'));
    const squat = name('squat');
    // Not set: nothing to clear.
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${squat}, `) }));
    await settle();
    expect(screen.queryByRole('button', { name: t('onboarding.weights.clearLabel', { name: squat }) })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${squat}, `) }));
    await settle();
    await pickLoad('squat', 3);
    expect(screen.getByLabelText(`${squat}, ${KG(S.start_kg + 3 * S.step_kg)}`)).toBeOnTheScreen();
    expect(continueButton()).toBeEnabled();
    await press(t('onboarding.weights.clearLabel', { name: squat }));
    expect(screen.getByLabelText(`${squat}, ${t('onboarding.weights.unset')}`)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('onboarding.continue') })).toBeNull(); // none set again: Skip, not Continue
    // The others are as they were.
    await pickLoad('bench_press');
    await press(t('onboarding.continue'));
    expect(startingWeightsSent()).toEqual([['/v1/program/starting-weights', { body: { weights: [{ exerciseId: 'bench_press', kg: S.start_kg }] } }]]);
  });

  test('"Skip for now" goes on with none: no weight is sent', async () => {
    const router = await walkTo('activity', { experience: 'UNDER_1Y' });
    await choose(t('onboarding.activity.ACTIVE'));
    await press(t('onboarding.weights.skip'));
    expect(router.getPathname()).toBe('/onboarding/preparing');
    expect(startingWeightsSent()).toEqual([]);
  });
});

describe('#ob-preparing: each line ticked by the server, never a timer (ADR-072 #6)', () => {
  // A Wednesday at noon: the server's first call (the Monday after) is days ahead whatever day the tests run.
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 14, 12, 0) });
  });
  // Without the health data consent there are no calls: the third line is the first workout (K-967 review).
  const lines = (third = t('onboarding.preparing.firstWorkout')) => [t('onboarding.preparing.program.other', { count: 3 }), t('onboarding.preparing.cardio'), third];
  const ticked = (line: string) => screen.queryByLabelText(t('onboarding.preparing.done', { line })) !== null;

  test('until the program is built nothing is ticked and the plan cannot open; then the three lines, and "See my plan"', async () => {
    let build = () => {};
    mockApi.POST.mockImplementation((path, init) => new Promise((resolve) => (build = () => resolve(mockGenerate(path, init)))));
    await walkTo('activity', { experience: 'NEW' });
    await endWalk();
    await settle();
    expect(lines().map(ticked)).toEqual([false, false, false]);
    expect(screen.getByRole('button', { name: t('onboarding.preparing.see') })).toBeDisabled();
    await act(async () => build());
    await settle();
    expect(lines().map(ticked)).toEqual([true, true, true]);
    expect(screen.getByRole('button', { name: t('onboarding.preparing.see') })).toBeEnabled();
  });

  test('the food is on the second line only when the plan will show its row', async () => {
    mockStarting = { targetKcal: 2450, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 150, stepsPerDay: 7000 };
    await walkTo('activity', { experience: 'NEW', allow: true });
    await endWalk();
    expect(ticked(t('onboarding.preparing.foodAndCardio'))).toBe(true);
    expect(screen.queryByText(t('onboarding.preparing.cardio'))).toBeNull();
  });

  test('with the health data consent, the third line is the first call', async () => {
    await walkTo('activity', { experience: 'NEW', allow: true });
    await endWalk();
    expect(lines(t('onboarding.preparing.firstCall', { day: t('onboarding.schedule.dayName.MONDAY') })).map(ticked)).toEqual([true, true, true]);
    expect(screen.queryByText(t('onboarding.preparing.firstWorkout'))).toBeNull();
  });

  test.each([403, 404, 409])('with the consent but no first call from the server (%i): the third line is the first workout', async (status) => {
    mockFirstCall = status;
    await walkTo('activity', { experience: 'NEW', allow: true });
    await endWalk();
    expect(lines().map(ticked)).toEqual([true, true, true]);
    expect(screen.queryByText(t('onboarding.preparing.firstCall', { day: t('onboarding.schedule.dayName.MONDAY') }))).toBeNull();
  });

  test('a program that could not be built is tried again from there: the answers are not saved twice', async () => {
    mockApi.POST.mockRejectedValueOnce(new TypeError('Network request failed'));
    await walkTo('activity', { experience: 'NEW' });
    await endWalk();
    expect(screen.getByText(t('onboarding.saveFailed'))).toBeOnTheScreen();
    expect(mockReport).toHaveBeenCalledWith({ name: 'NoConnection' });
    await press(t('onboarding.tryAgain'));
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(mockApi.POST).toHaveBeenCalledTimes(2);
    expect(lines().map(ticked)).toEqual([true, true, true]);
  });

  test('a failure that keeps coming is not a dead end: signing out is offered beside "Try again"', async () => {
    mockApi.POST.mockRejectedValue(new TypeError('Network request failed'));
    await walkTo('activity', { experience: 'NEW' });
    await endWalk();
    await press(t('onboarding.tryAgain'));
    expect(screen.getByText(t('onboarding.saveFailed'))).toBeOnTheScreen();
    await press(t('onboarding.signOut'));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  test('while it works, no way out is offered (the answers are being saved)', async () => {
    let build = () => {};
    mockApi.POST.mockImplementation((path, init) => new Promise((resolve) => (build = () => resolve(mockGenerate(path, init)))));
    await walkTo('activity', { experience: 'NEW' });
    await endWalk();
    expect(screen.queryByRole('button', { name: t('onboarding.signOut') })).toBeNull();
    await act(async () => build());
  });

  test.each(['/onboarding/preparing', '/onboarding/plan'])('a link to %s before the walk is answered lands on its start; nothing is sent', async (url) => {
    const router = await open(url);
    expect(router.getPathname()).toBe('/onboarding');
    expect(mockProfile.store).not.toHaveBeenCalled();
    expect(mockApi.POST).not.toHaveBeenCalled();
  });
});

describe('closed with the plan still to be seen: it comes back (K-967 review)', () => {
  const RESUMED_PROFILE = {
    goal: 'BUILD_MUSCLE',
    sex: 'MALE',
    heightCm: 180,
    birthYear: 1990,
    activityLevel: 'ACTIVE',
    experience: 'Y1_3',
    programChoice: 'BUILD_ONE_FOR_ME',
    schedule: { trainingDays: ['MONDAY', 'WEDNESDAY', 'FRIDAY'], checkInDay: 'MONDAY', timeZone: 'Europe/Istanbul' },
    units: 'METRIC',
  };
  beforeEach(() => {
    mockOnboarding = 'resume';
    mockProfile.resumed.mockReturnValue(RESUMED_PROFILE);
  });

  test('(c) the app opened again: the plan is prepared on the saved profile and shown, nothing asked again', async () => {
    mockServerProgram = mockProgram(['MONDAY', 'WEDNESDAY', 'FRIDAY'], { squat: 100 });
    const router = await open('/');
    expect(router.getPathname()).toBe('/onboarding/preparing');
    expect(mockProfile.store).not.toHaveBeenCalled();
    await press(t('onboarding.preparing.see'));
    expect(router.getPathname()).toBe('/onboarding/plan');
    expect(screen.getByText(t('onboarding.plan.goal', { goal: t('onboarding.plan.goalName.BUILD_MUSCLE') }))).toBeOnTheScreen();
    await press(t('onboarding.continue'));
    expect(mockProfile.finish).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/');
  });

  test("(d) resumed after the first call's day went by: the server says today, and so do both screens", async () => {
    // Onboarding saved on a Wednesday, the Monday after passed without a call; opened again on the Wednesday after that.
    jest.useFakeTimers({ now: new Date(2026, 9, 21, 12, 0) });
    mockConsentGranted = true;
    mockFirstCall = '2026-10-21';
    await open('/');
    expect(screen.getByText(t('onboarding.preparing.firstCall', { day: t('onboarding.plan.today') }))).toBeOnTheScreen();
    await press(t('onboarding.preparing.see'));
    expect(screen.getByText('Wed, Oct 21')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.today'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
  });

  test('(b) closed after the program was built: not built again, its starting weights kept', async () => {
    mockServerProgram = mockProgram(['MONDAY', 'WEDNESDAY', 'FRIDAY'], { squat: 100 });
    await open('/');
    expect(mockApi.POST).not.toHaveBeenCalled();
    expect(startingWeightsSent()).toEqual([]);
    await press(t('onboarding.preparing.see'));
    expect(screen.getAllByText(KG(100)).length).toBeGreaterThan(0);
  });

  test('(a) closed before the program was built: built now, on the saved days', async () => {
    await open('/');
    expect(mockApi.POST).toHaveBeenCalledWith('/v1/program/generate', { body: { trainingDays: ['MONDAY', 'WEDNESDAY', 'FRIDAY'] } });
  });

  test('the consent, the walk\'s answer being gone, is what the phone knows: given, the first call is named', async () => {
    mockConsentGranted = true;
    await open('/');
    await press(t('onboarding.preparing.see'));
    expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
  });

  test('the consent, decided before the close, is not asked again: nothing recorded, nothing withdrawn (K-986)', async () => {
    mockConsentGranted = true;
    const router = await open('/');
    expect(screen.queryByRole('header', { name: t('onboarding.consent.title') })).toBeNull();
    await press(t('onboarding.preparing.see'));
    await press(t('onboarding.continue'));
    expect(router.getPathname()).toBe('/');
    expect(consentCalls()).toEqual([]);
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
  });
});

describe('#ob-plan: the starting call in U3\'s parts (ADR-072 #6)', () => {
  // A Wednesday at noon, the phone's clock: the dates on the plan are known, whatever day the tests run (review).
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 9, 14, 12, 0) });
  });

  async function toPlan(walk: Walk = {}, weights: string[] = []) {
    const router = await walkTo('activity', walk);
    await choose(t('onboarding.activity.ACTIVE'));
    for (const move of weights) await pickLoad(move);
    if (screen.queryByRole('header', { name: t('onboarding.weights.title') }) !== null) await press(t(weights.length > 0 ? 'onboarding.continue' : 'onboarding.weights.skip'));
    await press(t('onboarding.preparing.see'));
    expect(router.getPathname()).toBe('/onboarding/plan');
    return router;
  }

  describe('the starting call leads (#661, prototype section 11 frame 6)', () => {
    const START = { targetKcal: 2440, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 175, stepsPerDay: 7000 };
    /** Every text on the screen, top to bottom. */
    const texts = () => screen.getAllByText(/.*/).map((node) => String(node.props.children));
    const at = (words: string) => texts().indexOf(words);

    test('Food, Protein and the first call sit in one card, above the first workout and the cardio', async () => {
      mockStarting = START;
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByRole('header', { name: t('onboarding.plan.callTitle') })).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.foodKcal', { kcal: '2,440' }))).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.foodNote', { days: 14 }))).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.protein'))).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.proteinG', { grams: 175 }))).toBeOnTheScreen();
      const order = [
        t('onboarding.plan.callTitle'),
        t('onboarding.plan.food'),
        t('onboarding.plan.protein'),
        t('onboarding.plan.firstCall'),
        t('onboarding.plan.firstWorkout', { day: t('onboarding.plan.today') }),
        t('onboarding.plan.cardio'),
      ].map(at);
      expect(order).not.toContain(-1);
      expect(order).toEqual([...order].sort((a, b) => a - b));
    });

    test('the first call says when, and that the calls then come every check-in day', async () => {
      mockStarting = START;
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.inDays', { count: 5 }), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('tomorrow is said as such in the same line', async () => {
      mockFirstCall = '2026-10-15';
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.tomorrow'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('today is said as such in the same line', async () => {
      mockFirstCall = '2026-10-14';
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.today'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('allowed but no starting target from the server: the card holds the first call alone, no food, no protein', async () => {
      mockStarting = 404;
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByRole('header', { name: t('onboarding.plan.callTitle') })).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.food'))).toBeNull();
      expect(screen.queryByText(t('onboarding.plan.protein'))).toBeNull();
    });

    test('declined: no starting call at all, no food, no protein, no call (there are none); the workout and the cardio stay', async () => {
      mockStarting = START;
      await toPlan({ experience: 'NEW' });
      expect(screen.queryByText(t('onboarding.plan.callTitle'))).toBeNull();
      expect(screen.queryByText(t('onboarding.plan.protein'))).toBeNull();
      expect(screen.queryByText(/then every/)).toBeNull();
      expect(screen.getByText(t('onboarding.plan.cardio'))).toBeOnTheScreen();
      expect(screen.getByText(t('programDays.full_body_a.name'))).toBeOnTheScreen();
    });

    test('the first workout is cut to its first three moves and says how many more', async () => {
      mockExtraMoves = ['leg_press', 'seated_row', 'overhead_press', 'face_pull', 'dumbbell_curl', 'triceps_pushdown'];
      await toPlan({ experience: 'NEW' });
      for (const move of ['squat', 'bench_press', 'lat_pulldown']) expect(screen.getByText(t(`exercises.${move}.name`))).toBeOnTheScreen();
      for (const move of mockExtraMoves) expect(screen.queryByText(t(`exercises.${move}.name`))).toBeNull();
      expect(screen.getByText(t('onboarding.plan.more', { count: 6 }))).toBeOnTheScreen();
      // No weights known: the note stays in that line.
      expect(screen.getByText(t('onboarding.plan.findsWeights'))).toBeOnTheScreen();
      expect(at(t('onboarding.plan.more', { count: 6 }))).toBeLessThan(at(t('onboarding.plan.findsWeights')));
    });

    test('three moves or fewer: nothing is said to be more; the note is still there when no weight is known', async () => {
      await toPlan({ experience: 'NEW' });
      expect(screen.queryByText(/^and \d+ more$/)).toBeNull();
      expect(screen.getByText(t('onboarding.plan.findsWeights'))).toBeOnTheScreen();
    });

    test('weights known: "and N more", without the note', async () => {
      mockExtraMoves = ['leg_press', 'seated_row'];
      await toPlan({ experience: 'Y3_PLUS' }, ['squat']);
      expect(screen.getByText(t('onboarding.plan.more', { count: 2 }))).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.findsWeights'))).toBeNull();
    });
  });

  test('the answers reflected: the goal, how many days, which days', async () => {
    await toPlan({ experience: 'NEW' });
    expect(screen.getByRole('header', { name: t('onboarding.plan.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.goal', { goal: t('onboarding.plan.goalName.LOSE_FAT') }))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.days.other', { count: 3 }))).toBeOnTheScreen();
    expect(screen.getByText(['MONDAY', 'WEDNESDAY', 'FRIDAY'].map((day) => t(`onboarding.schedule.dayShort.${day}`)).join(', '))).toBeOnTheScreen();
  });

  test('the first workout: each move with its image, sets × range; no weights known, "Session 1 finds your weights"', async () => {
    await toPlan({ experience: 'NEW' });
    expect(screen.getByText(t('programDays.full_body_a.name'))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.findsWeights'))).toBeOnTheScreen();
    for (const move of ['squat', 'bench_press', 'lat_pulldown']) expect(screen.getByText(t(`exercises.${move}.name`))).toBeOnTheScreen();
    expect(screen.getAllByText(t('onboarding.plan.setsReps', { sets: 3, reps: t('format.range', { low: 6, high: 10 }) }))).toHaveLength(3);
    // The image is what the move is lifted with (the catalog's equipment); one the catalog does not name has none (K-1048).
    // Decorative, so hidden from VoiceOver: found among hidden elements.
    // The bench press is not in this catalog: it has no image, where it once got a guessed bar (K-1048).
    expect(screen.getAllByTestId('move-thumb-BARBELL', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getAllByTestId('move-thumb-CABLE', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getAllByTestId(/^move-thumb-/, { includeHiddenElements: true })).toHaveLength(2);
  });

  test('a fixed rep target is its reps on the plan, never "5-5" (K-991)', async () => {
    mockReps = { min: 5, max: 5 };
    try {
      await toPlan({ experience: 'NEW' });
      expect(screen.getAllByText(t('onboarding.plan.setsReps', { sets: 3, reps: '5' }))).toHaveLength(3);
    } finally {
      mockReps = MOCK_REPS;
    }
  });

  test('with a starting weight: the weight on its move, and no "Session 1 finds your weights"', async () => {
    await toPlan({ experience: 'Y3_PLUS' }, ['squat']);
    expect(screen.getByText(KG(S.start_kg))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.plan.findsWeights'))).toBeNull();
  });

  test('the cardio as the program sets it: a dose, after the weights (ADR-074)', async () => {
    await toPlan({ experience: 'NEW' });
    expect(screen.getByText(t('onboarding.plan.cardioDose', { sessions: 3, minutes: 30 }))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.cardioAfter'))).toBeOnTheScreen();
    expect(screen.queryByText(/kcal/)).toBeNull();
  });

  test('the first call and the days to it, with the health consent; without it there are no calls, so none is promised', async () => {
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
    expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.inDays', { count: 5 }), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    // The first workout is today's: Wednesday is a training day.
    expect(screen.getByText(t('onboarding.plan.firstWorkout', { day: t('onboarding.plan.today') }))).toBeOnTheScreen();
  });

  test("the first call is the server's day, not one the phone works out; the paywall gets the same day", async () => {
    mockFirstCall = '2026-10-26';
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText('Mon, Oct 26')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.inDays', { count: 12 }), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    expect(screen.queryByText('Mon, Oct 19')).toBeNull();
    await press(t('onboarding.continue'));
    expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ firstCall: '2026-10-26' }));
  });

  test('a first call open today (its day passed while onboarding waited): "Today"', async () => {
    mockFirstCall = '2026-10-14';
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText('Wed, Oct 14')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.today'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
  });

  test('a finish that cannot be kept on the phone says so; Continue tries again', async () => {
    mockProfile.finish.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'KvFailed' }));
    const router = await toPlan({ experience: 'NEW' });
    await press(t('onboarding.continue'));
    expect(screen.getByText(t('onboarding.plan.finishFailed'))).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/onboarding/plan');
    await press(t('onboarding.continue'));
    expect(router.getPathname()).toBe('/');
  });

  test('allowed, with a starting target: "Food to start", one number, and the days the scale corrects it in — the server\'s, not 14', async () => {
    mockStarting = { targetKcal: 1850, maintenanceKcal: { low: 2050, high: 2400 }, observationDays: 28, proteinG: 150, stepsPerDay: 7000 };
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText(t('onboarding.plan.food'))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.foodKcal', { kcal: '1,850' }))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.foodNote', { days: 28 }))).toBeOnTheScreen();
    // Never the estimate's range as a promise, never a number for Monday.
    expect(screen.queryByText(/2,050|2,400/)).toBeNull();
  });

  test.each([403, 404, 409])('allowed, the server answering %i for the starting target: no food row, the plan as before', async (status) => {
    mockStarting = status;
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.queryByText(t('onboarding.plan.food'))).toBeNull();
    expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
  });

  test('declined: the starting target is not asked for, and there is no food row', async () => {
    mockStarting = { targetKcal: 1850, maintenanceKcal: { low: 2050, high: 2400 }, observationDays: 14, proteinG: 150, stepsPerDay: 7000 };
    await toPlan({ experience: 'NEW' });
    expect(mockApi.GET).not.toHaveBeenCalledWith('/v1/targets/starting');
    expect(screen.queryByText(t('onboarding.plan.food'))).toBeNull();
  });

  test('declined: no first call on the plan', async () => {
    await toPlan({ experience: 'NEW' });
    expect(screen.queryByText(t('onboarding.plan.firstCall'))).toBeNull();
  });

  test('Continue hands the plan to the paywall after it: its days, its first workout, its first call', async () => {
    await toPlan({ experience: 'NEW', allow: true });
    mockKeepPreview.mockClear();
    await press(t('onboarding.continue'));
    // On the pinned Wednesday: today's workout, Monday's call.
    expect(mockKeepPreview).toHaveBeenCalledWith({
      own: false,
      days: 3,
      firstWorkout: 'WEDNESDAY',
      firstCall: '2026-10-19',
      checkInDay: 'MONDAY',
      hasCardio: true,
      startingKcal: null,
      workoutName: t('programDays.full_body_a.name'),
      workoutMoves: 3,
      workoutToday: true,
    });
    // Kept before onboarding ends: the paywall that replaces the plan reads it as it opens.
    expect(mockKeepPreview.mock.invocationCallOrder[0]).toBeLessThan(mockProfile.finish.mock.invocationCallOrder[0]);
  });

  test('with a starting target the paywall also gets where the food starts, and the first workout\'s name and how many moves it has (K-1058)', async () => {
    mockStarting = { targetKcal: 2440, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 175, stepsPerDay: 7000 };
    mockExtraMoves = ['leg_press', 'seated_row'];
    await toPlan({ experience: 'NEW', allow: true });
    await press(t('onboarding.continue'));
    expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ startingKcal: 2440, workoutName: t('programDays.full_body_a.name'), workoutMoves: 5, workoutToday: true }));
  });

  test('a first workout on a later day is not today\'s for the paywall', async () => {
    jest.setSystemTime(new Date(2026, 9, 15, 12, 0)); // a Thursday: the program's days are Monday, Wednesday, Friday
    await toPlan({ experience: 'NEW', allow: true });
    await press(t('onboarding.continue'));
    expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ firstWorkout: 'FRIDAY', workoutToday: false }));
  });

  test('without the health data consent the paywall names no first call either', async () => {
    await toPlan({ experience: 'NEW' });
    await press(t('onboarding.continue'));
    expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ firstCall: null }));
  });

  // The first call reaches the reminders (K-992), one case a test: three walks to the plan in one test ran past CI's 5 s.
  test('the first call reaches the reminders (K-992): its day with the consent', async () => {
    await toPlan({ experience: 'NEW', allow: true });
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith({ on: '2026-10-19' });
  });

  test('the first call reaches the reminders (K-992): weekly without a day', async () => {
    mockFirstCall = 404;
    await toPlan({ experience: 'NEW', allow: true });
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith('weekly');
  });

  test('the first call reaches the reminders (K-992): off without the consent', async () => {
    await toPlan({ experience: 'NEW' });
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith('off');
  });

  test('without the health data consent there are no calls: the switch names no check-in morning, the others are offered (K-992, ADR-120 #6)', async () => {
    await toPlan({ experience: 'NEW' });
    expect(screen.queryByLabelText(t('onboarding.plan.remind', { day: t('onboarding.schedule.dayName.MONDAY') }))).toBeNull();
    expect(screen.getByLabelText(t('onboarding.plan.remindNoCalls'))).toBeOnTheScreen();
  });

  test('the switch turns on all the reminders (ADR-120 #6), through the service Settings uses, and off again', async () => {
    await toPlan({ experience: 'NEW', allow: true });
    const toggle = screen.getByLabelText(t('onboarding.plan.remind', { day: t('onboarding.schedule.dayName.MONDAY') }));
    expect(toggle.props.value).toBe(false);
    await act(async () => fireEvent(toggle, 'valueChange', true));
    // All of them (ADR-120 #6; was the Monday morning one alone).
    expect(mockTurnOn).toHaveBeenCalledWith();
    expect(screen.getByLabelText(t('onboarding.plan.remind', { day: t('onboarding.schedule.dayName.MONDAY') })).props.value).toBe(true);
    await act(async () => fireEvent(toggle, 'valueChange', false));
    expect(mockTurnOff).toHaveBeenCalledTimes(1);
  });

  test('leaving the plan with the switch off asks for quiet delivery (ADR-120 #7); the service decides whether to ask', async () => {
    await toPlan({ experience: 'NEW', allow: true });
    mockTurnOnQuietly.mockClear();
    await press(t('onboarding.continue'));
    expect(mockTurnOnQuietly).toHaveBeenCalledTimes(1);
  });

  test('iOS saying no for good is said; the plan goes on', async () => {
    mockTurnOn.mockImplementationOnce(async () => ({ granted: false, canAskAgain: false }));
    await toPlan({ experience: 'NEW', allow: true });
    await act(async () => fireEvent(screen.getByLabelText(t('onboarding.plan.remind', { day: t('onboarding.schedule.dayName.MONDAY') })), 'valueChange', true));
    expect(screen.getByText(t('onboarding.reminders.refused'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('onboarding.continue') })).toBeEnabled();
  });

  describe('the plan was shown: the first week counts from today (K-993, ADR-077 Ek 3)', () => {
    const seenCalls = () => mockApi.PUT.mock.calls.filter(([p]) => p === '/v1/profile/plan-seen');
    const firstWeeksReads = () => mockApi.GET.mock.calls.filter(([p]) => p === '/v1/first-weeks').length;

    test('the first time the plan is shown it says so, once, without a body', async () => {
      await toPlan({ experience: 'NEW', allow: true });
      expect(seenCalls()).toEqual([['/v1/profile/plan-seen']]);
    });

    test('then the first call is read again: the server may have moved it (the days before the plan was seen are not planned)', async () => {
      mockFirstCallAfterSeen = '2026-10-26';
      await toPlan({ experience: 'NEW', allow: true });
      expect(firstWeeksReads()).toBe(2); // while preparing, and after the plan was kept as seen
      const seen = mockApi.PUT.mock.invocationCallOrder[mockApi.PUT.mock.calls.findIndex(([p]) => p === '/v1/profile/plan-seen')];
      expect(mockApi.GET.mock.invocationCallOrder.at(-1)!).toBeGreaterThan(seen);
      expect(screen.getByText('Mon, Oct 26')).toBeOnTheScreen();
      expect(screen.queryByText('Mon, Oct 19')).toBeNull();
      expect(mockKeepFirstCall).toHaveBeenLastCalledWith({ on: '2026-10-26' });
      await press(t('onboarding.continue'));
      expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ firstCall: '2026-10-26' }));
    });

    test('the plan shown a second time (back through the preparing screen) is not said again', async () => {
      const router = await toPlan({ experience: 'NEW', allow: true });
      await act(async () => appRouter.replace('/onboarding/preparing'));
      await settle();
      await press(t('onboarding.preparing.see'));
      expect(router.getPathname()).toBe('/onboarding/plan');
      expect(seenCalls()).toHaveLength(1);
      expect(firstWeeksReads()).toBe(2);
    });

    test('without the health data consent: still said (it is the plan, not health data), but no first call to read again', async () => {
      await toPlan({ experience: 'NEW' });
      expect(seenCalls()).toHaveLength(1);
      expect(firstWeeksReads()).toBe(0);
    });

    test('the server refusing it: the plan goes on as it is, nothing said to the user, reported by name, tried again when shown again', async () => {
      mockPlanSeen = 500;
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(seenCalls()).toHaveLength(1);
      expect(firstWeeksReads()).toBe(1);
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.finishFailed'))).toBeNull();
      expect(mockReport).toHaveBeenCalledWith({ name: 'ServerError' });
      expect(screen.getByRole('button', { name: t('onboarding.continue') })).toBeEnabled();
      mockPlanSeen = 204;
      await act(async () => appRouter.replace('/onboarding/preparing'));
      await settle();
      await press(t('onboarding.preparing.see'));
      expect(seenCalls()).toHaveLength(2);
      await press(t('onboarding.continue'));
      expect(router.getPathname()).toBe('/');
    });

    test('offline: the plan goes on, Continue works, the first call stays the one already read', async () => {
      mockPlanSeen = 'offline';
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(mockReport).toHaveBeenCalledWith({ name: 'NoConnection' });
      expect(firstWeeksReads()).toBe(1);
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      await press(t('onboarding.continue'));
      expect(router.getPathname()).toBe('/');
    });

    test('said, but the first call cannot be read again: the plan is kept as seen (not said again), the day stays, nothing said to the user', async () => {
      mockFirstCallAfterSeen = 500;
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(mockReport).toHaveBeenCalledWith({ name: 'ServerError' });
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.finishFailed'))).toBeNull();
      await act(async () => appRouter.replace('/onboarding/preparing'));
      await settle();
      mockFirstCall = '2026-10-19';
      await press(t('onboarding.preparing.see'));
      expect(seenCalls()).toHaveLength(1);
      expect(router.getPathname()).toBe('/onboarding/plan');
    });
  });

  test('no screen after the questions shows a missing text key or an unfilled placeholder', async () => {
    const clean = () => {
      expect(screen.queryByText(/\[missing:/)).toBeNull();
      expect(screen.queryByText(/\{\w+\}/)).toBeNull();
    };
    await walkTo('activity', { experience: 'Y3_PLUS', allow: true });
    await choose(t('onboarding.activity.ACTIVE'));
    clean();
    await press(t('onboarding.weights.skip'));
    clean();
    await press(t('onboarding.preparing.see'));
    clean();
  });
});
