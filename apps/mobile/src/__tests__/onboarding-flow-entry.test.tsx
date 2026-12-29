/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import { mockState, mockBecome, mockProfile, mockSignOut, mockReport, SUGGESTED_YEAR, open, settle, press, choose, wheel, turn, continueButton, walkTo, endWalk, tapRow, confirmSuggestions } from './support/onboardingFlow';

import { router as appRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { t } from '@/copy';
import { tokens } from '@/theme/tokens';
import { defaultTrainingDays, onboardingParams } from '@/onboarding/params';

describe('who sees onboarding', () => {
  test.each(['/', '/train', '/coach'])('signed in without a profile: onboarding opens, even from %s', async (url) => {
    const router = await open(url);
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.queryByRole('button', { name: t('coach.entry') })).toBeNull();
  });

  test('signed in with a profile: the tabs, and onboarding is not reachable', async () => {
    mockState.onboarding = 'done';
    const router = await open('/onboarding');
    expect(router.getPathname()).toBe('/');
  });

  test('signed out: welcome, never a question before the 18+ confirmation (K-1588)', async () => {
    mockState.signedIn = false;
    const router = await open('/onboarding');
    expect(router.getPathname()).toBe('/welcome');
  });

  const named = (name: string) => Object.assign(new Error(name), { name });

  test('not known yet (the first start offline): a screen that asks the server, and can try again', async () => {
    mockState.onboarding = 'unknown';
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
    mockState.onboarding = 'unknown';
    mockProfile.refresh.mockRejectedValueOnce(named('NoConnection')).mockImplementationOnce(async () => mockBecome('needed'));
    const router = await open('/');
    await press(t('onboarding.checking.retry'));
    expect(router.getPathname()).toBe('/onboarding');
  });

  test('a server that answers with an error is not called "no connection"', async () => {
    mockState.onboarding = 'unknown';
    mockProfile.refresh.mockRejectedValue(named('ProfileReadFailed'));
    await open('/');
    expect(screen.getByText(t('onboarding.checking.serverError'))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.checking.offline'))).toBeNull();
  });

  test('stuck on the checking screen, the user can still sign out', async () => {
    mockState.onboarding = 'unknown';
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
    // K1 (K-1586, ADR-286): the food page's day is the same word now, and the tabs are all mounted: looked for on Today's own page.
    expect(within(screen.getByTestId('this-week-scroll')).getByRole('header', { name: t('screens.today.title') })).toBeOnTheScreen();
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
    await press(t('settings.units.imperial'));
    await confirmSuggestions();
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
    await tapRow(t('onboarding.about.born'));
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

describe('a link to a screen that is not there never opens an empty page (K-1591)', () => {
  test.each([
    ['needed', true, '/onboarding'],
    ['resume', true, '/onboarding'],
    ['unknown', true, '/checking'],
    ['done', true, '/'],
    ['needed', false, '/welcome'],
  ] as const)('onboarding %s, signed in %s: %s', async (onboarding, signedIn, lands) => {
    mockState.onboarding = onboarding;
    mockState.signedIn = signedIn;
    if (onboarding === 'unknown') mockProfile.refresh.mockRejectedValue(new Error('offline'));
    const router = await open('/not-a-screen');
    expect(router.getPathname()).toBe(lands);
  });
});

describe('the steps that are gone (ADR-286 #4)', () => {
  test.each(['/onboarding/photos', '/onboarding/expectations', '/onboarding/apple-health'])(
    'nothing leads to %s, a link neither: it lands on the first question',
    async (url) => {
      const router = await open(url);
      expect(router.getPathname()).toBe('/onboarding');
      expect(screen.getByRole('header', { name: t('onboarding.goal.title') })).toBeOnTheScreen();
    },
  );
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
  });

  // K-1558 (F8): was "no Continue". Three is chosen as the step opens, and tapping a chosen box again was the only way on.
  test('Continue takes the three chosen as it opens, in one tap', async () => {
    const router = await walkTo('days');
    await press(t('onboarding.continue'));
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });

  test('three is chosen when the question opens (prototype #ob-days); a tap on a box is a way on too', async () => {
    const router = await walkTo('days');
    expect(screen.getByRole('radio', { name: t('onboarding.days.label', { count: 3 }) })).toBeChecked();
    for (const count of [2, 4, 5]) expect(screen.getByRole('radio', { name: t('onboarding.days.label', { count }) })).not.toBeChecked();
    // Tapping the one chosen confirms it, as before.
    await choose(t('onboarding.days.label', { count: 3 }));
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });

  test('another box replaces the three, and the days sent are that count\'s', async () => {
    await walkTo('days');
    await choose(t('onboarding.days.label', { count: 5 }));
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    await confirmSuggestions();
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
