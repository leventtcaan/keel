/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import { mockApi, mockState, mockProfile, MOCK_REPS, mockKeepPreview, press, choose, pickLoad, Walk, walkTo, KG, S } from './support/onboardingFlow';

import { screen, within } from 'expo-router/testing-library';
import { Alert, StyleSheet } from 'react-native';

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

  describe('the starting call leads (#661, prototype section 11 frame 6)', () => {
    const START = { targetKcal: 2440, maintenanceKcal: { low: 2600, high: 3000 }, observationDays: 14, proteinG: 175, stepsPerDay: 7000 };
    /** Every text on the screen, top to bottom. */
    const texts = () => screen.getAllByText(/.*/).map((node) => String(node.props.children));
    const at = (words: string) => texts().indexOf(words);

    test('Food, Protein and the first call sit in one card, above the first workout and the cardio', async () => {
      mockState.starting = START;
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

    // K-1362: the call sat in a block 24 pt in from the page while the workout card and the cardio row met the page's edge.
    test('one edge: the call has no block of its own, and its rows and the cardio row are one column', async () => {
      mockState.starting = START;
      await toPlan({ experience: 'NEW', allow: true });
      const call = StyleSheet.flatten(screen.getByTestId('starting-call').props.style) as { padding?: number; paddingHorizontal?: number; backgroundColor?: string };
      expect(call.padding).toBeUndefined();
      expect(call.paddingHorizontal).toBeUndefined();
      expect(call.backgroundColor).toBeUndefined();
      const facts = screen.getAllByTestId('plan-fact');
      // Food, Protein, First call and Cardio, each the same row: the label column lines up.
      expect(facts).toHaveLength(4);
      const keyOf = (fact: (typeof facts)[number]) => StyleSheet.flatten(within(fact).getAllByText(/.*/)[0].props.style) as { minWidth?: number };
      for (const fact of facts) expect(keyOf(fact).minWidth).toBe(keyOf(facts[0]).minWidth);
    });

    test('the first call says when, and that the calls then come every check-in day', async () => {
      mockState.starting = START;
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.inDays', { count: 5 }), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('tomorrow is said as such in the same line', async () => {
      mockState.firstCall = '2026-10-15';
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.tomorrow'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('today is said as such in the same line', async () => {
      mockState.firstCall = '2026-10-14';
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.today'), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    });

    test('allowed but no starting target from the server: the card holds the first call alone, no food, no protein', async () => {
      mockState.starting = 404;
      await toPlan({ experience: 'NEW', allow: true });
      expect(screen.getByRole('header', { name: t('onboarding.plan.callTitle') })).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.plan.firstCall'))).toBeOnTheScreen();
      expect(screen.queryByText(t('onboarding.plan.food'))).toBeNull();
      expect(screen.queryByText(t('onboarding.plan.protein'))).toBeNull();
    });

    test('declined: no starting call at all, no food, no protein, no call (there are none); the workout and the cardio stay', async () => {
      mockState.starting = START;
      await toPlan({ experience: 'NEW' });
      expect(screen.queryByText(t('onboarding.plan.callTitle'))).toBeNull();
      expect(screen.queryByText(t('onboarding.plan.protein'))).toBeNull();
      expect(screen.queryByText(/then every/)).toBeNull();
      expect(screen.getByText(t('onboarding.plan.cardio'))).toBeOnTheScreen();
      expect(screen.getByText(t('programDays.full_body_a.name'))).toBeOnTheScreen();
    });

    test('the first workout is cut to its first three moves and says how many more', async () => {
      mockState.extraMoves = ['leg_press', 'seated_row', 'overhead_press', 'face_pull', 'dumbbell_curl', 'triceps_pushdown'];
      await toPlan({ experience: 'NEW' });
      for (const move of ['squat', 'bench_press', 'lat_pulldown']) expect(screen.getByText(t(`exercises.${move}.name`))).toBeOnTheScreen();
      for (const move of mockState.extraMoves) expect(screen.queryByText(t(`exercises.${move}.name`))).toBeNull();
      expect(screen.getByText(t('onboarding.plan.more', { count: 6 }))).toBeOnTheScreen();
      // No weights known: the note on its own line under the count, in the card's quiet voice, not a pill (K-1362).
      expect(screen.getByText(t('onboarding.plan.findsWeights'))).toBeOnTheScreen();
      expect(at(t('onboarding.plan.more', { count: 6 }))).toBeLessThan(at(t('onboarding.plan.findsWeights')));
      const note = StyleSheet.flatten(screen.getByTestId('plan-finds-weights').props.style) as { backgroundColor?: string; borderRadius?: number };
      expect(note.backgroundColor).toBeUndefined();
      expect(note.borderRadius).toBeUndefined();
    });

    test('three moves or fewer: nothing is said to be more; the note is still there when no weight is known', async () => {
      await toPlan({ experience: 'NEW' });
      expect(screen.queryByText(/^and \d+ more$/)).toBeNull();
      expect(screen.getByText(t('onboarding.plan.findsWeights'))).toBeOnTheScreen();
    });

    test('weights known: "and N more", without the note', async () => {
      mockState.extraMoves = ['leg_press', 'seated_row'];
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
    mockState.reps = { min: 5, max: 5 };
    try {
      await toPlan({ experience: 'NEW' });
      expect(screen.getAllByText(t('onboarding.plan.setsReps', { sets: 3, reps: '5' }))).toHaveLength(3);
    } finally {
      mockState.reps = MOCK_REPS;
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

  test('cardio is one tap to say no, and one to have back (ADR-200 #2, #7)', async () => {
    await toPlan({ experience: 'NEW' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    // The row reads the dose to VoiceOver as well as offering the change.
    await press(t('cardio.changePlanLabel', { dose: t('onboarding.plan.cardioDose', { sessions: 3, minutes: 30 }), note: t('onboarding.plan.cardioAfter') }));
    expect(alert).toHaveBeenCalledWith(t('cardio.notForMeAsk'), t('cardio.offNote'), expect.any(Array));
    alert.mockRestore();
    expect(mockApi.PUT).toHaveBeenCalledWith('/v1/program/cardio', { body: { minutes: 30, sessions: [] } });
    expect(await screen.findByText(t('cardio.offValue'))).toBeOnTheScreen();
    expect(screen.getByText(t('cardio.offNote'))).toBeOnTheScreen();
    expect(screen.queryByText(t('onboarding.plan.cardioDose', { sessions: 3, minutes: 30 }))).toBeNull();
    await press(t('cardio.turnOn'));
    expect(mockApi.DELETE).toHaveBeenCalledWith('/v1/program/cardio');
    expect(await screen.findByText(t('onboarding.plan.cardioDose', { sessions: 3, minutes: 30 }))).toBeOnTheScreen();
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
    mockState.firstCall = '2026-10-26';
    await toPlan({ experience: 'NEW', allow: true });
    expect(screen.getByText('Mon, Oct 26')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.plan.callNote', { when: t('onboarding.plan.inDays', { count: 12 }), day: t('onboarding.schedule.dayName.MONDAY') }))).toBeOnTheScreen();
    expect(screen.queryByText('Mon, Oct 19')).toBeNull();
    await press(t('onboarding.continue'));
    expect(mockKeepPreview).toHaveBeenLastCalledWith(expect.objectContaining({ firstCall: '2026-10-26' }));
  });

  test('a first call open today (its day passed while onboarding waited): "Today"', async () => {
    mockState.firstCall = '2026-10-14';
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
});
