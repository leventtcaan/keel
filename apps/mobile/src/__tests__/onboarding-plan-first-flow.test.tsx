/**
 * The first run (K-1588, ADR-286 #2 and Ek 1 #3): welcome, the 18+ confirmation, one question a screen, the plan, then the account.
 * Four paths are walked from a phone nobody has signed in on: a program built, dumbbells at home, only logging, the health data
 * consent declined. The pure parts are onboarding-plan-first.test.ts.
 */
import { mockApi, mockBecome, mockKept, mockProfile, mockQueue, mockSignIn, mockSignOut, mockSignedInAs, mockState, choose, confirmSuggestions, open, press, settle, turn } from './support/onboardingFlow';

import { cleanup, fireEvent, screen, within } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { t, tp } from '@/copy';
import { type Draft, emptyDraft, withoutHealth } from '@/onboarding/draft';

jest.mock('expo-apple-authentication', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => <Pressable testID="apple-button" onPress={onPress} />,
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
  };
});

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
jest.setTimeout(30_000); // whole walks, on a machine that may be busy

const PLAN = {
  firstWorkout: {
    nameKey: 'programDays.full_body_a.name',
    date: '2026-12-30',
    exercises: ['squat', 'bench_press', 'lat_pulldown', 'biceps_curl', 'plank'].map((exerciseId) => ({ exerciseId, sets: 3, reps: { min: 6, max: 10 }, targetRir: 2 })),
  },
  startingTarget: { targetKcal: 2050, maintenanceKcal: { min: 2300, max: 2600 }, observationDays: 14, proteinG: 160, stepsPerDay: 8000 },
};
/** Every answer given, on the phone from an earlier opening of the app. */
const ANSWERED: Draft = {
  ...emptyDraft,
  planFirst: true, adult: true, goal: 'LOSE_FAT', experience: 'Y1_3', programChoice: 'BUILD_ONE_FOR_ME', equipment: 'FULL_GYM',
  trainingDays: ['MONDAY', 'THURSDAY'], healthConsent: 'granted', height: { cm: '180', feet: '', inches: '' }, birthYear: '1998', sex: 'MALE',
  activityLevel: 'ACTIVE', weight: '84', ids: { weighIn: 'weigh-1', waist: 'waist-1' },
};

beforeEach(() => {
  mockState.signedIn = false;
  mockState.onboarding = 'unknown';
  mockState.apple = true;
  mockState.preview = PLAN;
  mockKept.keep.mockClear();
  alert.mockClear();
});

/** The system's question answered by one of its buttons. */
async function answerAlert(words: string) {
  const buttons = alert.mock.lastCall?.[2] ?? [];
  buttons.find(({ text }) => text === words)?.onPress?.();
  await settle();
}
const row = (key: string) => choose(t(`onboarding.first.${key}`));
const posts = (path: string) => mockApi.POST.mock.calls.filter(([to]) => to === path).map(([, init]) => (init as { body: Record<string, unknown> }).body);

async function start() {
  const router = await open('/');
  await press(t('start.go'));
  await answerAlert(t('start.adult.yes'));
  return router;
}
async function body() {
  await confirmSuggestions();
  await turn(t('onboarding.about.weight'), 'increment');
  await press(t('onboarding.about.male'));
  await press(t('onboarding.continue'));
  await choose(t('onboarding.activity.ACTIVE'));
}
/** From welcome to the program question. */
async function toProgram() {
  const router = await start();
  await choose(t('onboarding.goal.build_muscle.title'));
  await choose(t('onboarding.experience.Y1_3'));
  return router;
}
async function signIn() {
  mockSignIn.mockImplementationOnce(async () => {
    mockSignedInAs('unknown');
    mockBecome('needed');
    return { kind: 'signedIn', newAccount: true, owner: 'o' };
  });
  await fireEvent.press(screen.getByTestId('apple-button'));
  await settle();
  await settle();
}

describe('welcome', () => {
  test.each(['/', '/train', '/onboarding', '/onboarding/ready', '/onboarding/saving', '/account', '/sign-in', '/demo-call'])('signed out, the app opens on it, even from %s', async (url) => {
    const router = await open(url);
    expect(router.getPathname()).toBe('/welcome');
    expect(screen.getByRole('header', { name: t('start.title') })).toBeOnTheScreen();
  });

  test('the two ways on are not in what scrolls: a large text never pushes them out of sight', async () => {
    await open('/');
    const scrolled = within(screen.getByTestId('welcome-scroll'));
    expect(scrolled.getByRole('header', { name: t('start.title') })).toBeOnTheScreen();
    for (const key of ['start.go', 'start.account'] as const) {
      expect(screen.getByRole('button', { name: t(key) })).toBeOnTheScreen();
      expect(scrolled.queryByRole('button', { name: t(key) })).toBeNull();
    }
  });

  test('no question is asked before the person says they are 18 or older (ADR-286 Ek 1 #3)', async () => {
    const router = await open('/');
    await press(t('start.go'));
    expect(router.getPathname()).toBe('/welcome');
    await answerAlert(t('start.adult.no'));
    expect(router.getPathname()).toBe('/welcome');
    expect(screen.getByText(t('start.adult.refused'))).toBeOnTheScreen();
    expect(mockKept.keep).not.toHaveBeenCalled();
    await press(t('start.go'));
    await answerAlert(t('start.adult.yes'));
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.getByRole('header', { name: t('onboarding.first.goal.title') })).toBeOnTheScreen();
  });

  test('"I have an account" asks the same, then opens the sign-in', async () => {
    const router = await open('/');
    await press(t('start.account'));
    expect(router.getPathname()).toBe('/welcome');
    await answerAlert(t('start.adult.yes'));
    expect(router.getPathname()).toBe('/account');
    expect(screen.getByTestId('apple-button')).toBeOnTheScreen();
  });

  test('confirmed once, it is not asked again', async () => {
    mockKept.draft = { ...emptyDraft, planFirst: true, adult: true };
    const router = await open('/');
    await press(t('start.go'));
    expect(alert).not.toHaveBeenCalled();
    expect(router.getPathname()).toBe('/onboarding');
    await press(t('onboarding.back'));
    expect(router.getPathname()).toBe('/welcome');
  });
});

describe('the four paths, with no account until the plan is on the screen', () => {
  test('a program built: eight questions, the plan, sign in, saved', async () => {
    const router = await toProgram();
    await row('program.build.title');
    expect(router.getPathname()).toBe('/onboarding/equipment');
    await row('equipment.gym');
    await choose(t('onboarding.days.label', { count: 4 }));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    await press(t('onboarding.healthData.allow'));
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByLabelText(t('onboarding.about.waist.centimetres'))).toBeNull();
    await body();

    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(screen.getByRole('header', { name: t('onboarding.first.ready.title') })).toBeOnTheScreen();
    for (const words of [t('exercises.squat.name'), t('exercises.bench_press.name'), t('exercises.lat_pulldown.name'), tp('onboarding.first.ready.more', 2), '2,050', '160']) {
      expect(screen.getByText(words)).toBeOnTheScreen();
    }
    expect(screen.queryByText(t('exercises.plank.name'))).toBeNull();
    // Nothing reached an account: there is none. The one request is the plan's.
    expect(mockApi.PUT).not.toHaveBeenCalled();
    expect(mockApi.POST.mock.calls.map(([path]) => path)).toEqual(['/v1/auth/plan-preview']);
    expect(mockProfile.store).not.toHaveBeenCalled();

    await signIn();
    expect(mockApi.PUT.mock.calls[0][0]).toBe('/v1/consents/{kind}');
    expect(mockProfile.store).toHaveBeenCalledWith(expect.objectContaining({ goal: 'BUILD_MUSCLE', programChoice: 'BUILD_ONE_FOR_ME', sex: 'MALE' }));
    expect(posts('/v1/program/generate')).toEqual([expect.objectContaining({ equipment: 'FULL_GYM' })]);
    expect(mockProfile.finish).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/');
  });

  test.each([['yes', 'DUMBBELLS_AND_BENCH'], ['no', 'DUMBBELLS']])('dumbbells at home: the bench is asked on the same screen; %s is %s', async (answer, equipment) => {
    const router = await toProgram();
    await row('program.build.title');
    expect(screen.queryByText(t('onboarding.first.equipment.bench'))).toBeNull();
    await row('equipment.home');
    expect(router.getPathname()).toBe('/onboarding/equipment');
    expect(screen.getByText(t('onboarding.first.equipment.bench'))).toBeOnTheScreen();
    // The whole name: "No" is the start of "No equipment" too.
    await fireEvent.press(screen.getByRole('radio', { name: t(`onboarding.first.equipment.${answer}`) }));
    await settle();
    expect(router.getPathname()).toBe('/onboarding/days');
    expect(mockKept.draft?.equipment).toBe(equipment);
  });

  test('nothing but the body (K-1593): what it leaves out is said on the row, and the plan and the program are for it', async () => {
    const router = await toProgram();
    await row('program.build.title');
    expect(screen.getByText(t('onboarding.first.equipment.bodyNote'))).toBeOnTheScreen();
    await row('equipment.body');
    expect(router.getPathname()).toBe('/onboarding/days');
    await choose(t('onboarding.days.label', { count: 3 }));
    await press(t('onboarding.healthData.notNow'));
    expect(posts('/v1/auth/plan-preview')).toEqual([expect.objectContaining({ equipment: 'BODYWEIGHT' })]);
    await signIn();
    expect(posts('/v1/program/generate')).toEqual([expect.objectContaining({ equipment: 'BODYWEIGHT' })]);
  });

  test('only logging: no question about a program, and none is built', async () => {
    mockState.preview = { startingTarget: PLAN.startingTarget };
    const router = await toProgram();
    await row('program.log.title');
    expect(router.getPathname()).toBe('/onboarding/health-data');
    await press(t('onboarding.healthData.allow'));
    await body();
    expect(screen.getByText('2,050')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.first.ready.log'))).toBeOnTheScreen();
    expect(posts('/v1/auth/plan-preview')[0]).not.toHaveProperty('trainingDays');
    await signIn();
    expect(posts('/v1/program/generate')).toEqual([]);
    expect(router.getPathname()).toBe('/');
  });

  test('the consent declined: nothing about the body is asked or sent', async () => {
    mockState.preview = { firstWorkout: PLAN.firstWorkout };
    const router = await toProgram();
    await row('program.build.title');
    await row('equipment.gym');
    await choose(t('onboarding.days.label', { count: 3 }));
    await press(t('onboarding.healthData.notNow'));
    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(screen.getByText(t('exercises.squat.name'))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.first.ready.food'))).toBeNull();
    await signIn();
    expect(router.getPathname()).toBe('/');
    const sent = JSON.stringify([...mockApi.PUT.mock.calls, ...mockApi.POST.mock.calls, ...mockProfile.store.mock.calls]);
    expect(sent).not.toMatch(/heightCm|birthYear|"sex"|weightKg|"kg"|activityLevel|HEALTH_DATA/);
    expect(mockQueue.record).not.toHaveBeenCalled();
  });

  test('only logging with the consent declined: there is no plan to work out, nothing is asked of the server and no number is made up', async () => {
    const router = await toProgram();
    await row('program.log.title');
    await press(t('onboarding.healthData.notNow'));
    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(screen.getByRole('header', { name: t('onboarding.first.ready.plain') })).toBeOnTheScreen();
    expect(mockApi.POST).not.toHaveBeenCalled();
  });

  test('allowed, then declined on the way back: the body answers leave the phone', async () => {
    mockKept.draft = { ...ANSWERED, programChoice: 'BRING_MY_OWN', justLog: true, equipment: null };
    const router = await open('/');
    await press(t('start.go'));
    await press(t('onboarding.first.ready.change'));
    expect(router.getPathname()).toBe('/onboarding');
    await choose(t('onboarding.goal.build_muscle.title'));
    await choose(t('onboarding.experience.NEW'));
    await row('program.log.title');
    await press(t('onboarding.healthData.notNow'));
    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(mockKept.draft).toMatchObject({ ...withoutHealth, goal: 'BUILD_MUSCLE', healthConsent: 'declined' });
  });
});

describe('a program of their own', () => {
  test('brought in after the account, or set aside for later', async () => {
    const router = await toProgram();
    await row('program.own.title');
    await press(t('onboarding.healthData.notNow'));
    expect(screen.getByText(t('onboarding.first.ready.own'))).toBeOnTheScreen();
    await signIn();
    expect(router.getPathname()).toBe('/onboarding/own-program');
    expect(mockProfile.finish).not.toHaveBeenCalled();
    await press(t('onboarding.first.ownLater'));
    expect(mockProfile.finish).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/');
  });
});

describe('nothing answered is lost', () => {
  test('the app closed on the plan and opened again: Get started goes back to the plan', async () => {
    mockKept.draft = ANSWERED;
    const router = await open('/');
    await press(t('start.go'));
    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(screen.getByText('2,050')).toBeOnTheScreen();
  });

  test('closed half way: the answers so far are still chosen', async () => {
    mockKept.draft = { ...ANSWERED, healthConsent: null };
    await open('/');
    await press(t('start.go'));
    expect(screen.getByRole('radio', { name: t('onboarding.goal.lose_fat.title') })).toBeChecked();
  });

  test.each([
    [{ kind: 'canceled' as const }, null],
    [{ kind: 'failed' as const, reason: 'NO_ANSWER' as const }, 'signIn.offline'],
    [{ kind: 'failed' as const, reason: 'REFUSED' as const }, 'signIn.failed'],
  ])('a sign-in that ends in %o leaves the plan and the answers where they are', async (result, words) => {
    mockKept.draft = ANSWERED;
    const router = await open('/');
    await press(t('start.go'));
    mockSignIn.mockResolvedValueOnce(result);
    await fireEvent.press(screen.getByTestId('apple-button'));
    await settle();
    expect(router.getPathname()).toBe('/onboarding/ready');
    expect(mockKept.draft).toEqual(ANSWERED);
    if (words !== null) expect(screen.getByText(t(words))).toBeOnTheScreen();
  });

  test.each([['offline', 'offline'], [503, 'failed']])('the plan not worked out (%s): said, tried again, and the way to an account stays open', async (preview, words) => {
    mockKept.draft = ANSWERED;
    mockState.preview = preview;
    await open('/');
    await press(t('start.go'));
    expect(screen.getByText(t(`onboarding.first.ready.${words}`))).toBeOnTheScreen();
    expect(screen.getByTestId('apple-button')).toBeOnTheScreen();
    mockState.preview = PLAN;
    await press(t('onboarding.tryAgain'));
    expect(screen.getByText('2,050')).toBeOnTheScreen();
  });

  test('signed in, the save fails: said, tried again with the same answers', async () => {
    mockKept.draft = ANSWERED;
    mockState.signedIn = true;
    mockState.onboarding = 'needed';
    mockProfile.store.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoConnection' }));
    const router = await open('/');
    expect(router.getPathname()).toBe('/onboarding/saving');
    expect(screen.getByText(t('onboarding.saveFailed'))).toBeOnTheScreen();
    await press(t('onboarding.tryAgain'));
    expect(mockProfile.store).toHaveBeenCalledTimes(2);
    expect(router.getPathname()).toBe('/');
  });

  test('closed while it was being saved: the next opening goes on saving', async () => {
    mockKept.draft = ANSWERED;
    mockState.signedIn = true;
    mockState.onboarding = 'resume';
    const router = await open('/');
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/');
  });

  test('signing out while it cannot be saved leads to welcome, with the answers gone', async () => {
    mockKept.draft = ANSWERED;
    mockState.signedIn = true;
    mockState.onboarding = 'needed';
    mockProfile.store.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'ProfileSaveFailed' }));
    mockSignOut.mockImplementationOnce(async () => {
      mockKept.draft = null;
      mockState.signedIn = false;
      mockBecome('unknown');
    });
    const router = await open('/');
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    await press(t('onboarding.signOut'));
    expect(router.getPathname()).toBe('/welcome');
  });
});

describe('a link into the middle of it', () => {
  // The older walk's screens save the profile as they open: with these answers they would send health data with no account and no
  // consent recorded, and leave a mark that later saved them over the profile of whoever signed in.
  test.each(['preparing', 'plan', 'own-program', 'program-import', 'program-type', 'program-document', 'review', 'weights', 'saving'])(
    'signed out with every answer given, /onboarding/%s sends nothing and shows the plan',
    async (screenName) => {
      mockKept.draft = ANSWERED;
      const router = await open(`/onboarding/${screenName}`);
      expect(mockProfile.store).not.toHaveBeenCalled();
      expect(mockApi.PUT).not.toHaveBeenCalled();
      expect(mockApi.POST.mock.calls.every(([path]) => path === '/v1/auth/plan-preview')).toBe(true);
      expect(['/onboarding/ready', '/welcome']).toContain(router.getPathname());
    },
  );

  test.each([['about', null], ['activity', null], ['about', 'declined'], ['activity', 'declined']] as const)('/onboarding/%s with the consent %s: the consent, not the body questions', async (screenName, healthConsent) => {
    mockKept.draft = { ...ANSWERED, ...withoutHealth, healthConsent };
    const router = await open(`/onboarding/${screenName}`);
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });
});

test('an account that has its profile: the tabs, no question, and nothing written over it', async () => {
  mockKept.draft = { ...emptyDraft, planFirst: true, adult: true };
  const router = await open('/');
  await press(t('start.account'));
  mockSignIn.mockImplementationOnce(async () => {
    mockSignedInAs('done');
    return { kind: 'signedIn', newAccount: false, owner: 'o' };
  });
  await fireEvent.press(screen.getByTestId('apple-button'));
  await settle();
  expect(router.getPathname()).toBe('/');
  expect(mockProfile.store).not.toHaveBeenCalled();
  expect(mockApi.PUT).not.toHaveBeenCalled();
});

test('the walk of eight fills eight segments, and none is said twice', async () => {
  await toProgram();
  expect(screen.getAllByTestId('onboarding-segment')).toHaveLength(8);
  expect(screen.getByLabelText(t('onboarding.progress', { step: 3, total: 8 }))).toBeOnTheScreen();
  await cleanup();
});

test('no screen of the first run says a word the app no longer uses (ADR-286 #1)', () => {
  const words = JSON.stringify([jest.requireActual<Record<string, unknown>>('../../../../data/copy/en.json').start, jest.requireActual<{ onboarding: { first: unknown } }>('../../../../data/copy/en.json').onboarding.first]).replace(/Next Call/g, '');
  expect(words).not.toMatch(/\b(calls?|check-ins?|ledger|floor|signals?)\b/i);
});
