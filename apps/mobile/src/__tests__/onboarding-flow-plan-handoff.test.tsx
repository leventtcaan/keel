/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import { mockState, mockProfile, mockApi, mockTurnOn, mockKeepPreview, mockTurnOnQuietly, mockTurnOff, mockKeepFirstCall, mockReport, settle, press, choose, pickLoad, Walk, walkTo } from './support/onboardingFlow';

import { router as appRouter } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { t } from '@/copy';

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

  test('allowed, with a starting target: "Food to start", one number, and the days the scale corrects it in — the server\'s, not 14', async () => {
    mockState.starting = { targetKcal: 1850, maintenanceKcal: { low: 2050, high: 2400 }, observationDays: 28, proteinG: 150, stepsPerDay: 7000 };
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText(t('onboarding.plan.food'))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.foodKcal', { kcal: '1,850' }))).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.foodNote', { days: 28 }))).toBeOnTheScreen();
    // Never the estimate's range as a promise, never a number for Monday.
    expect(screen.queryByText(/2,050|2,400/)).toBeNull();
  });

  test.each([403, 404, 409])('allowed, the server answering %i for the starting target: no food row, the plan as before', async (status) => {
    mockState.starting = status;
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.queryByText(t('onboarding.plan.food'))).toBeNull();
    expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
  });

  test('declined: the starting target is not asked for, and there is no food row', async () => {
    mockState.starting = { targetKcal: 1850, maintenanceKcal: { low: 2050, high: 2400 }, observationDays: 14, proteinG: 150, stepsPerDay: 7000 };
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
    mockState.starting = { targetKcal: 2440, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 175, stepsPerDay: 7000 };
    mockState.extraMoves = ['leg_press', 'seated_row'];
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
    mockState.firstCall = 404;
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
      mockState.firstCallAfterSeen = '2026-10-26';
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
      mockState.planSeen = 500;
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(seenCalls()).toHaveLength(1);
      expect(firstWeeksReads()).toBe(1);
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.finishFailed'))).toBeNull();
      expect(mockReport).toHaveBeenCalledWith({ name: 'ServerError' });
      expect(screen.getByRole('button', { name: t('onboarding.continue') })).toBeEnabled();
      mockState.planSeen = 204;
      await act(async () => appRouter.replace('/onboarding/preparing'));
      await settle();
      await press(t('onboarding.preparing.see'));
      expect(seenCalls()).toHaveLength(2);
      await press(t('onboarding.continue'));
      expect(router.getPathname()).toBe('/');
    });

    test('offline: the plan goes on, Continue works, the first call stays the one already read', async () => {
      mockState.planSeen = 'offline';
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(mockReport).toHaveBeenCalledWith({ name: 'NoConnection' });
      expect(firstWeeksReads()).toBe(1);
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      await press(t('onboarding.continue'));
      expect(router.getPathname()).toBe('/');
    });

    test('said, but the first call cannot be read again: the plan is kept as seen (not said again), the day stays, nothing said to the user', async () => {
      mockState.firstCallAfterSeen = 500;
      const router = await toPlan({ experience: 'NEW', allow: true });
      expect(mockReport).toHaveBeenCalledWith({ name: 'ServerError' });
      expect(screen.getByText('Mon, Oct 19')).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.finishFailed'))).toBeNull();
      await act(async () => appRouter.replace('/onboarding/preparing'));
      await settle();
      mockState.firstCall = '2026-10-19';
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
