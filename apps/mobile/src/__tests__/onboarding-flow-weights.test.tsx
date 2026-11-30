/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import { mockState, mockProfile, mockSignOut, mockProgram, mockGenerate, mockApi, mockWithdrawHealthData, mockReport, open, settle, press, choose, turn, pickLoad, consentCalls, continueButton, walkTo, endWalk, startingWeightsSent, KG, S } from './support/onboardingFlow';

import { StyleSheet } from 'react-native';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { t } from '@/copy';
import { palettes, tokens } from '@/theme/tokens';
import { onboardingParams } from '@/onboarding/params';
import { kgFromWheel } from '@/onboarding/weights';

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
    mockState.units = 'IMPERIAL';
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
    mockState.starting = { targetKcal: 2450, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 150, stepsPerDay: 7000 };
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
    mockState.firstCall = status;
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
    mockState.onboarding = 'resume';
    mockProfile.resumed.mockReturnValue(RESUMED_PROFILE);
  });

  test('(c) the app opened again: the plan is prepared on the saved profile and shown, nothing asked again', async () => {
    mockState.serverProgram = mockProgram(['MONDAY', 'WEDNESDAY', 'FRIDAY'], { squat: 100 });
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

  test('a first call a week away on the same weekday is said by its date, not as a weekday that reads as today (ADR-111 Ek 3 #4)', async () => {
    // Opened on a Monday; the first call is the Monday after.
    jest.useFakeTimers({ now: new Date(2026, 9, 19, 12, 0) });
    mockState.consentGranted = true;
    mockState.firstCall = '2026-10-26';
    await open('/');
    expect(screen.getByText(t('onboarding.preparing.firstCall', { day: 'Mon, Oct 26' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.preparing.firstCall', { day: t('onboarding.schedule.dayName.MONDAY') }))).toBeNull();
  });

  test("(d) resumed after the first call's day went by: the server says today, and so do both screens", async () => {
    // Onboarding saved on a Wednesday, the Monday after passed without a call; opened again on the Wednesday after that.
    jest.useFakeTimers({ now: new Date(2026, 9, 21, 12, 0) });
    mockState.consentGranted = true;
    mockState.firstCall = '2026-10-21';
    await open('/');
    expect(screen.getByText(t('onboarding.preparing.firstCall', { day: t('onboarding.plan.today') }))).toBeOnTheScreen();
    await press(t('onboarding.preparing.see'));
    expect(screen.getByText('Wed, Oct 21')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.today'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
  });

  test('(b) closed after the program was built: not built again, its starting weights kept', async () => {
    mockState.serverProgram = mockProgram(['MONDAY', 'WEDNESDAY', 'FRIDAY'], { squat: 100 });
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
    mockState.consentGranted = true;
    await open('/');
    await press(t('onboarding.preparing.see'));
    expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
  });

  test('the consent, decided before the close, is not asked again: nothing recorded, nothing withdrawn (K-986)', async () => {
    mockState.consentGranted = true;
    const router = await open('/');
    expect(screen.queryByRole('header', { name: t('onboarding.consent.title') })).toBeNull();
    await press(t('onboarding.preparing.see'));
    await press(t('onboarding.continue'));
    expect(router.getPathname()).toBe('/');
    expect(consentCalls()).toEqual([]);
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
  });
});
