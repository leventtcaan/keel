/**
 * The shared setup of the onboarding-flow tests, split for time: the one 148-test file was the CI run's critical path, and its
 * late tests slowed as the heap grew, past jest's 5 s. Imported first by each onboarding-flow-*.test.tsx, so its mocks are in
 * place before any route loads; its hooks run for every test of the file that imports it.
 */
import * as path from 'path';

import { act, cleanup, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { t } from '@/copy';
import { tokens } from '@/theme/tokens';
import { onboardingParams } from '@/onboarding/params';
import { wheelRow } from '@/onboarding/Wheel';

import { confirmAboutWheels, tapWheelRow } from './aboutWheels';
import type { Draft } from '@/onboarding/draft';
import type { OnboardingState } from '@/onboarding/profileStatus';
import type { SignInResult } from '@/session/appleSignIn';
import type { Plan } from '@/subscription/store';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-symbols', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return { SymbolView: (props: { name: string }) => createElement('SymbolView', { ...props, testID: `symbol-${props.name}` }) };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

export const mockOnboardingListeners = new Set<() => void>();
/** Like the real service: the state changes and whoever listens re-renders. */
export function mockBecome(state: OnboardingState) {
  mockState.onboarding = state;
  mockOnboardingListeners.forEach((listener) => listener());
}
export const mockUnitsListeners = new Set<() => void>();
/** The answers waiting on the phone (K-1588): null, someone signed in with none, walks the questions after the account. */
export const mockKept = {
  draft: null as Draft | null,
  current: () => mockKept.draft,
  keep: jest.fn(async (draft: Draft) => void (mockKept.draft = draft)),
  forget: jest.fn(async () => void (mockKept.draft = null)),
};
/** Signs in when it goes through, as the real service: an account with no profile yet. */
export const mockSignIn = jest.fn(async (): Promise<SignInResult> => ({ kind: 'canceled' }));
export function mockSignedInAs(onboarding: OnboardingState) {
  mockState.signedIn = true;
  mockBecome(onboarding);
}
// The profile is stored when the plan is prepared, and onboarding is done once the plan is seen (K-967).
export const mockProfile = {
  store: jest.fn(async (profile: unknown) => profile),
  finish: jest.fn(async () => {}),
  refresh: jest.fn(async () => {}),
  // The profile the server holds when onboarding resumes after a restart (K-967); none on a fresh walk.
  resumed: jest.fn((): unknown => null),
};
export const mockSignOut = jest.fn(async () => {});
// The server's answer to a consent PUT; `mockState.consentStatus` 200 records it.
export const mockConsentAnswer = async (_path: string, _init: unknown) =>
  mockState.consentStatus === 200
    ? { data: { status: 'GRANTED' }, response: new Response(null, { status: 200 }) }
    : { error: { code: 'X' }, response: new Response(null, { status: mockState.consentStatus }) };
export const mockOk = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
export type MockMove = { exerciseId: string; baseSets: number; sets: number; reps: { min: number; max: number }; targetRir: number; nextLoadKg?: number };
/** The program's reps; a test of a fixed rep target (K-991) sets its own and puts these back. */
export const MOCK_REPS = { min: 6, max: 10 };
// The server's answer to "the plan was shown" (K-993): 204 keeps it; another status refuses; 'offline' is no connection.
// Like the server, the first call's day counts from the day it was kept (here: a week on from the day before it).
export const mockPlanSeenAnswer = async () => {
  if (mockState.planSeen === 'offline') throw new TypeError('Network request failed');
  if (mockState.planSeen === 204 && mockState.firstCallAfterSeen !== null) mockState.firstCall = mockState.firstCallAfterSeen;
  return mockState.planSeen === 204 ? { response: new Response(null, { status: 204 }) } : { error: { code: 'X' }, response: new Response(null, { status: mockState.planSeen }) };
};
export const mockMove = (exerciseId: string): MockMove => ({ exerciseId, baseSets: 3, sets: 3, reps: { ...mockState.reps }, targetRir: 2 });
/** More moves on each day than the three (the first workout shows three and says how many more). */
/** Like the server: a program on the days asked for, each day the same three moves, with the engine's cardio. */
export function mockProgram(trainingDays: string[], loads: Record<string, number> = {}) {
  return {
    id: 'a1b2c3d4-0000-4000-8000-00000000000a',
    source: 'GENERATED',
    days: trainingDays.map((weekday, i) => ({
      id: `a1b2c3d4-0000-4000-8000-00000000001${i}`,
      nameKey: 'programDays.full_body_a.name',
      weekday,
      exercises: ['squat', 'bench_press', 'lat_pulldown', ...mockState.extraMoves].map((id) => ({
        ...mockMove(id),
        ...(loads[id] === undefined ? {} : { nextLoadKg: loads[id] }),
      })),
    })),
    cardio: { source: 'GENERATED', minutes: 30, sessionsPerWeek: trainingDays.length, doneThisWeek: 0, afterLiftOverLine: false,
      sessions: trainingDays.map((weekday) => ({ weekday, place: 'AFTER_LIFT' })) },
  };
}
export const mockCatalog = [
  { id: 'squat', nameKey: 'exercises.squat.name', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] },
  { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'CABLE', unilateral: false, setupFields: [] },
];
/** A consent PUT, or the starting weights: the program with each weight as its move's first target. */
export const mockPut = async (path: string, init: unknown) => {
  if (path === '/v1/profile/plan-seen') return mockPlanSeenAnswer();
  // The person's own cardio (ADR-074 #4): no session is cardio off.
  if (path === '/v1/program/cardio') {
    const plan = (init as { body: { minutes: number; sessions: unknown[] } }).body;
    return mockOk({ ...mockProgram(mockState.trainingDays), cardio: { source: 'USER', minutes: plan.minutes, sessionsPerWeek: plan.sessions.length, sessions: plan.sessions, doneThisWeek: 0, afterLiftOverLine: false } });
  }
  if (path !== '/v1/program/starting-weights') return mockConsentAnswer(path, init);
  const { weights } = (init as { body: { weights: { exerciseId: string; kg: number }[] } }).body;
  return mockOk(mockProgram(mockState.trainingDays, Object.fromEntries(weights.map((w) => [w.exerciseId, w.kg]))));
};
export const mockGenerate = async (path: string, init: unknown) => {
  if (path === '/v1/auth/plan-preview') {
    if (mockState.preview === 'offline') throw new TypeError('Network request failed');
    return typeof mockState.preview === 'number' ? { error: { code: 'X' }, response: new Response(null, { status: mockState.preview }) } : mockOk(mockState.preview);
  }
  mockState.trainingDays = (init as { body: { trainingDays: string[] } }).body.trainingDays;
  return mockOk(mockProgram(mockState.trainingDays));
};
/** A consent withdrawn, or the coach's cardio back (DELETE /v1/program/cardio): the engine's cardio again. */
export const mockDelete = async (path: string, init: unknown) =>
  path === '/v1/program/cardio' ? mockOk(mockProgram(mockState.trainingDays)) : mockConsentAnswer(path, init);
export const mockApi = {
  PUT: jest.fn(mockPut),
  DELETE: jest.fn(mockDelete),
  POST: jest.fn(mockGenerate),
  // The catalog; the tabs' reads find no connection (Today shows what it can).
  GET: jest.fn(async (path: string) => {
    if (path === '/v1/exercises') return mockOk(mockCatalog);
    // The user's own moves: none here (a move the catalog does not name is looked for there first).
    if (path === '/v1/custom-exercises') return mockOk([]);
    // The program the server holds: none until one is built (a resumed onboarding may find one).
    // Where the calories start (K-989): the server's answer, or a status meaning none (404 here by default: no weigh-in).
    if (path === '/v1/targets/starting') {
      return typeof mockState.starting === 'number' ? { error: { code: 'X' }, response: new Response(null, { status: mockState.starting }) } : mockOk(mockState.starting);
    }
    // The first call's day (K-990): the server's, never worked out on the phone.
    if (path === '/v1/first-weeks') {
      return typeof mockState.firstCall === 'number'
        ? { error: { code: 'X' }, response: new Response(null, { status: mockState.firstCall }) }
        : mockOk({ week: 1, risk: [], readsRisk: false, training: true, firstCallOn: mockState.firstCall });
    }
    if (path === '/v1/program') {
      return mockState.serverProgram === null ? { error: { code: 'NOT_FOUND' }, response: new Response(null, { status: 404 }) } : mockOk(mockState.serverProgram);
    }
    throw new TypeError('Network request failed');
  }),
};
export const mockReminderListeners = new Set<() => void>();
export const mockTurnOn = jest.fn(async () => {
  mockState.reminderSettings = { enabled: true, cue: '' };
  mockReminderListeners.forEach((listener) => listener());
  return { granted: true, canAskAgain: false };
});
export const mockKeepPreview = jest.fn();
export const mockTurnOnQuietly = jest.fn(async () => {});
export const mockTurnOff = jest.fn(async () => {
  mockState.reminderSettings = { enabled: false, cue: '' };
  mockReminderListeners.forEach((listener) => listener());
});
export const mockQueue = { record: jest.fn(async (_record: unknown) => true), drain: jest.fn(async () => {}) };
/** The server's first call: the Monday after the pinned Wednesday the plan tests finish on; a number: that status. */
export const mockKeepFirstCall = jest.fn(async (_firstCall: unknown) => {});
// What the phone knows of the health data consent (a resumed onboarding reads it; the walk has its own answer).
// Whether the server holds a grant, for taking it back (K-986): what the phone knows, or 'unknown' when it cannot say.
export const mockConsents = {
  remember: jest.fn(async (_kind: string, _status: string) => {}),
  granted: jest.fn(async () => mockState.consentGranted),
  held: jest.fn(async (_kind: string): Promise<boolean | 'unknown'> => mockState.consentHeld),
};
// Like the real service (K-231): a refusal throws by name; what went through leaves the phone's health entries behind.
export const mockWithdrawHealthData = jest.fn(async () => {
  if (mockState.consentStatus !== 200) throw Object.assign(new Error('x'), { name: 'ConsentRefused' });
});
export const mockReport = jest.fn();
/** The store: no plans unless a test gives some, so the offer after the plan (K-1588) is passed over. */
export const mockPurchases = {
  available: true,
  identify: jest.fn(async () => {}),
  forget: jest.fn(async () => {}),
  plans: jest.fn(async (): Promise<Plan[]> => []),
  buy: jest.fn(async () => 'cancelled' as const),
  restore: jest.fn(async () => {}),
  manage: jest.fn(async () => {}),
};
export const mockKeepOnPhone = jest.fn(async (system: 'METRIC' | 'IMPERIAL') => {
  mockState.units = system;
  mockUnitsListeners.forEach((listener) => listener());
});
jest.mock('@/services/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: unknown }) => children,
  useSignedIn: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (listener: () => void) => (mockOnboardingListeners.add(listener), () => mockOnboardingListeners.delete(listener)),
      () => mockState.signedIn,
    ),
  useSubscriptionGate: () => 'open', // the gate after onboarding (K-706) is navigation.test.tsx's
  useAppearance: () => 'light',
  useOnboarding: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (listener: () => void) => (mockOnboardingListeners.add(listener), () => mockOnboardingListeners.delete(listener)),
      () => mockState.onboarding,
    ),
  // Like the real hook: the screen re-renders when the choice changes.
  useUnits: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(
      (listener: () => void) => (mockUnitsListeners.add(listener), () => mockUnitsListeners.delete(listener)),
      () => mockState.units,
    ),
  useAppServices: () => ({
    signInWithApple: mockSignIn,
    appleAvailable: async () => mockState.apple,
    keptAnswers: mockKept,
    purchases: mockPurchases,
    reviewPrompt: { noteFinish: async () => {}, notePaywall: async () => {}, maybeAsk: async () => false },
    trialReminder: { keep: async () => {}, when: async () => null, canRemind: () => true, remind: async () => 'set', forget: async () => {} },
    profile: mockProfile,
    signOut: mockSignOut,
    api: mockApi,
    queue: mockQueue,
    report: mockReport,
    withdrawHealthData: mockWithdrawHealthData,
    consents: mockConsents,
    syncHealth: async () => 0, // Today reads Apple Health's weigh-ins first (K-402); none here
    units: { current: () => mockState.units, keepOnPhone: mockKeepOnPhone },
    // Today hands on the program's week off (ADR-037 › 51b); the plan offers them on Monday morning (K-967).
    reminders: {
      era: () => 0,
      keepRestUntil: async () => {},
      keepWeighInWeek: async () => {},
      keepFirstCall: mockKeepFirstCall,
      current: () => mockState.reminderSettings,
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

export const APP = path.resolve(__dirname, '../../app');
export const THIS_YEAR = new Date().getFullYear();
/** The year the wheel starts on (about_wheel_start). */
export const SUGGESTED_YEAR = THIS_YEAR - onboardingParams.wheelStart.age_years;

/** What the fakes answer, changed by the tests (a `let` cannot be changed from another module). */
export const mockState = {
  signedIn: true,
  apple: false,
  /** The plan worked out before the account (K-1588): the server's answer, a status, or 'offline'. */
  preview: { startingTarget: undefined } as unknown,
  onboarding: 'needed' as OnboardingState,
  units: 'METRIC' as 'METRIC' | 'IMPERIAL',
  consentStatus: 200,
  reps: MOCK_REPS,
  planSeen: 204 as number | 'offline',
  firstCallAfterSeen: null as string | number | null,
  extraMoves: [] as string[],
  trainingDays: [] as string[],
  reminderSettings: { enabled: false, cue: '' },
  serverProgram: null as unknown,
  starting: 404 as unknown,
  firstCall: '2026-10-19' as string | number,
  consentGranted: false,
  consentHeld: false as boolean | 'unknown',
};

// The first render loads the route modules of src/app: about 1.6 s on a laptop, past jest's 5 s on a CI runner, where the file's first
// test timed out. Paid here, once, under a time of its own, so no test is timed with it.
export const WARM_MS = 60_000;
beforeAll(async () => {
  await renderRouter(APP, { initialUrl: '/onboarding' });
  await act(async () => {
    jest.runAllTimers();
  });
  await cleanup();
}, WARM_MS);

beforeEach(() => {
  mockState.signedIn = true;
  mockState.apple = false;
  mockState.preview = {};
  mockKept.draft = null;
  mockSignIn.mockReset().mockResolvedValue({ kind: 'canceled' });
  mockState.onboarding = 'needed';
  mockState.units = 'METRIC';
  // Like the real service: a store hands back the profile; the plan's Continue marks onboarding done.
  mockProfile.store.mockReset().mockImplementation(async (profile) => profile);
  mockProfile.finish.mockReset().mockImplementation(async () => mockBecome('done'));
  mockSignOut.mockClear();
  mockState.consentStatus = 200;
  mockApi.PUT.mockReset().mockImplementation(mockPut);
  mockApi.DELETE.mockReset().mockImplementation(mockDelete);
  mockApi.POST.mockReset().mockImplementation(mockGenerate);
  mockApi.GET.mockClear();
  mockState.trainingDays = [];
  mockState.serverProgram = null;
  mockState.starting = 404;
  mockState.extraMoves = [];
  mockState.firstCall = '2026-10-19';
  mockState.planSeen = 204;
  mockState.firstCallAfterSeen = null;
  mockState.consentGranted = false;
  mockProfile.resumed.mockReset().mockReturnValue(null);
  mockState.reminderSettings = { enabled: false, cue: '' };
  mockTurnOn.mockClear();
  mockTurnOff.mockClear();
  mockQueue.record.mockReset().mockResolvedValue(true);
  mockWithdrawHealthData.mockClear();
  mockConsents.remember.mockClear();
  mockConsents.granted.mockReset().mockImplementation(async () => mockState.consentGranted);
  mockState.consentHeld = false;
  mockConsents.held.mockReset().mockImplementation(async () => mockState.consentHeld);
  mockReport.mockClear();
  mockProfile.refresh.mockReset().mockResolvedValue(undefined);
  mockKeepOnPhone.mockClear();
});

/** The rendered router is itself awaitable, so it is wrapped: returned bare from an async function it would be awaited. */
export async function open(url = '/') {
  const router = renderRouter(APP, { initialUrl: url });
  await router;
  await settle();
  return { getPathname: () => router.getPathname() };
}

export async function settle() {
  await act(async () => {
    jest.runAllTimers();
  });
}

export async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}

/** An answer by the start of its words ("3+ years" read as text, not as a pattern). */
export async function choose(name: string) {
  const start = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${start}`) }));
  await settle();
}

export const wheel = (label: string) => screen.getByRole('adjustable', { name: label });

/** A wheel stepped as VoiceOver steps it: a swipe up or down per step. */
export async function turn(label: string, actionName: 'increment' | 'decrement', times = 1) {
  for (let i = 0; i < times; i++) {
    await fireEvent(wheel(label), 'accessibilityAction', { nativeEvent: { actionName } });
  }
  await settle();
}

/** A wheel's row tapped, counted from the middle one (ADR-150 #2; support/aboutWheels.ts). */
export async function tapRow(label: string, fromMiddle = 0) {
  await tapWheelRow(label, fromMiddle);
  await settle();
}

/** Height and year confirmed on the rows they open on: an untouched wheel is not an answer (ADR-150 #2). */
export async function confirmSuggestions() {
  await confirmAboutWheels();
  await settle();
}

/** A lift's row opened (tapped by its name, whatever it shows) and its wheel brought to rest on a row: 0 is the empty bar (K-1058). */
export async function pickLoad(move: string, row = 0) {
  const lift = t(`exercises.${move}.name`);
  await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${lift}, `) }));
  await settle();
  await fireEvent(screen.getByTestId(`wheel-${lift}`), 'momentumScrollEnd', { nativeEvent: { contentOffset: { y: wheelRow(Dimensions.get('window').fontScale) * row } } });
  await settle();
}

/** Consents recorded or withdrawn through the API. */
export const consentCalls = () => [...mockApi.PUT.mock.calls, ...mockApi.DELETE.mock.calls].filter(([p]) => p === '/v1/consents/{kind}');

export const continueButton = () => screen.getByRole('button', { name: t('onboarding.continue') });

export type Walk = {
  eachStep?: () => void;
  /** The health consent allowed; declined otherwise. */
  allow?: boolean;
  experience?: 'NEW' | 'UNDER_1Y' | 'Y1_3' | 'Y3_PLUS';
  program?: 'build_one_for_me' | 'bring_my_own';
  days?: number;
};

/** Answers every step before `step`, the shortest way (the health consent declined unless `allow`), and stops on it. */
export async function walkTo(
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
  await confirmSuggestions();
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
export async function endWalk(level: 'INACTIVE' | 'LOW_ACTIVE' | 'ACTIVE' | 'VERY_ACTIVE' = 'ACTIVE') {
  await choose(t(`onboarding.activity.${level}`));
  if (screen.queryByRole('header', { name: t('onboarding.weights.title') }) !== null) await press(t('onboarding.weights.skip'));
}

export const startingWeightsSent = () => mockApi.PUT.mock.calls.filter(([path]) => path === '/v1/program/starting-weights');
export const KG = (value: number) => t('units.kg', { value });
export const S = onboardingParams.startingWeightStepper;
