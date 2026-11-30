/**
 * The onboarding's route (ADR-072 #2-#4): one question per screen, in an order that branches on two answers: the new
 * lifter, the experienced one and the one who brings a program walk different questions. Pure, so every branch is
 * checked here; the onboarding-flow-*.test.tsx files walk the screens themselves.
 */
import { type Answers, RETIRED_STEPS, SCREENS, SEGMENTS, branchOf, filledSegments, nextStep, questionsOf, walk } from '@/onboarding/flow';

const answers = (overrides: Partial<Answers> = {}): Answers => ({ experience: null, programChoice: null, ...overrides });

describe('the branch: decided by the experience and the program answers', () => {
  test('before either is answered, and for someone just starting: the new lifter', () => {
    expect(branchOf(answers())).toBe('newLifter');
    expect(branchOf(answers({ experience: 'NEW', programChoice: 'BUILD_ONE_FOR_ME' }))).toBe('newLifter');
  });

  test.each(['UNDER_1Y', 'Y1_3', 'Y3_PLUS'] as const)('%s with a program built for them: experienced', (experience) => {
    expect(branchOf(answers({ experience, programChoice: 'BUILD_ONE_FOR_ME' }))).toBe('experienced');
  });

  test.each(['NEW', 'UNDER_1Y', 'Y1_3', 'Y3_PLUS', null] as const)('bringing a program, whatever the experience (%s): own program', (experience) => {
    expect(branchOf(answers({ experience, programChoice: 'BRING_MY_OWN' }))).toBe('ownProgram');
  });
});

describe('the questions of each branch (ADR-072 #2)', () => {
  test('the new lifter: days, then the consent and the questions for the energy math; no starting weights (#3)', () => {
    expect(questionsOf('newLifter')).toEqual(['goal', 'experience', 'program', 'days', 'consent', 'about', 'activity']);
  });

  test('the experienced lifter: the same, then the starting weights (#3, #5)', () => {
    expect(questionsOf('experienced')).toEqual(['goal', 'experience', 'program', 'days', 'consent', 'about', 'activity', 'weights']);
  });

  test('the own program: brought in and reviewed in place of the days (ADR-073), then the starting weights', () => {
    expect(questionsOf('ownProgram')).toEqual([
      'goal', 'experience', 'program', 'ownProgram', 'review', 'consent', 'about', 'activity', 'weights',
    ]);
  });

  test('the longest branch with the screens after it (preparing, plan, paywall) stays within 12 screens (I1 F1)', () => {
    const longest = Math.max(...(['newLifter', 'experienced', 'ownProgram'] as const).map((branch) => questionsOf(branch).length));
    expect(longest + 3).toBeLessThanOrEqual(12);
  });
});

describe('the walk: the screens a user goes through today', () => {
  test('the new lifter walks every question of the branch, and it ends there: the plan is prepared after it (K-967)', () => {
    expect(walk(answers({ experience: 'NEW', programChoice: 'BUILD_ONE_FOR_ME' }))).toEqual([
      'goal', 'experience', 'program', 'days', 'consent', 'about', 'activity',
    ]);
  });

  test('the experienced lifter: the starting weights, last (K-967)', () => {
    expect(walk(answers({ experience: 'Y3_PLUS', programChoice: 'BUILD_ONE_FOR_ME' }))).toEqual([
      'goal', 'experience', 'program', 'days', 'consent', 'about', 'activity', 'weights',
    ]);
  });

  test('the own program: brought in and reviewed in place of the days (K-968), then the starting weights it has moves for (K-967)', () => {
    expect(walk(answers({ experience: 'Y1_3', programChoice: 'BRING_MY_OWN' }))).toEqual([
      'goal', 'experience', 'program', 'ownProgram', 'review', 'consent', 'about', 'activity', 'weights',
    ]);
  });

  describe('the own program\'s starting weights (K-1284)', () => {
    const ownProgramCatalog = [
      { id: 'bench_press', kind: 'COMPOUND', load: 'EXTERNAL' },
      { id: 'lat_pulldown', kind: 'COMPOUND', load: 'EXTERNAL' },
      { id: 'push_up', kind: 'COMPOUND', load: 'BODYWEIGHT' },
      { id: 'barbell_curl', kind: 'ISOLATION', load: 'EXTERNAL' },
    ] as const;
    const own = (ids: string[]): NonNullable<Answers['ownProgram']> => ({
      id: 'p',
      source: 'OWN',
      days: [{ id: 'd', name: 'A', exercises: ids.map((exerciseId) => ({ exerciseId, baseSets: 3, sets: 3, reps: { min: 5, max: 8 }, targetRir: 1 })) }],
    });

    test('brought in with one of the moves asked about: the weights are asked, last', () => {
      expect(walk(answers({ experience: 'Y1_3', programChoice: 'BRING_MY_OWN', ownProgram: own(['bench_press', 'custom:a']), ownProgramCatalog })).at(-1)).toBe('weights');
    });

    test('an eligible catalog move outside the template still opens the weights step', () => {
      const walked = walk(answers({ experience: 'Y1_3', programChoice: 'BRING_MY_OWN', ownProgram: own(['lat_pulldown']), ownProgramCatalog }));
      expect(walked.at(-1)).toBe('weights');
      expect(walked).toHaveLength(9);
    });

    test('only bodyweight, isolation, and non-catalog moves: no weights step (9 → 8)', () => {
      const walked = walk(answers({ experience: 'Y1_3', programChoice: 'BRING_MY_OWN', ownProgram: own(['push_up', 'barbell_curl', 'custom:a']), ownProgramCatalog }));
      expect(walked).not.toContain('weights');
      expect(walked).toHaveLength(8);
    });

    test('a built program is never looked at: the experienced lifter is asked whatever a program brought in earlier had', () => {
      expect(walk(answers({ experience: 'Y1_3', programChoice: 'BUILD_ONE_FOR_ME', ownProgram: own(['lat_pulldown']) })).at(-1)).toBe('weights');
    });
  });

  // The step indicator's totals, written out (K-966 review): a walk that grew or shrank must be seen here, not followed.
  test.each([
    ['a new lifter', 'NEW', 'BUILD_ONE_FOR_ME', 7],
    ['an experienced lifter', 'UNDER_1Y', 'BUILD_ONE_FOR_ME', 8],
    ['an own program, starting out', 'NEW', 'BRING_MY_OWN', 9],
    ['an own program, experienced', 'Y3_PLUS', 'BRING_MY_OWN', 9],
  ] as const)('%s (%s, %s): %i steps', (_, experience, programChoice, steps) => {
    expect(walk(answers({ experience, programChoice }))).toHaveLength(steps);
  });

  test('the own program, the longest walk: 9 questions, then preparing, the plan and the paywall: 12 screens (I1 F1)', () => {
    const own = walk(answers({ experience: 'Y3_PLUS', programChoice: 'BRING_MY_OWN' }));
    expect(own).toHaveLength(9);
    expect([...own, 'preparing', 'plan', 'paywall']).toHaveLength(12);
  });

  test('every step walked has a screen, and every screen is walked by someone', () => {
    const walked = new Set(
      (['NEW', 'Y3_PLUS'] as const).flatMap((experience) =>
        (['BUILD_ONE_FOR_ME', 'BRING_MY_OWN'] as const).flatMap((programChoice) => walk(answers({ experience, programChoice }))),
      ),
    );
    expect([...walked].sort()).toEqual([...SCREENS].sort());
  });

  test('photos, what to expect and Apple Health are off every walk (ADR-069 #3, ADR-072 #8); the foods to avoid went (ADR-130)', () => {
    expect(RETIRED_STEPS).toEqual(['photos', 'expectations', 'appleHealth']);
    for (const step of RETIRED_STEPS) expect(SCREENS as readonly string[]).not.toContain(step);
  });
});

describe('the next step', () => {
  test('follows the walk', () => {
    expect(nextStep('goal', answers())).toBe('experience');
    expect(nextStep('program', answers({ programChoice: 'BRING_MY_OWN' }))).toBe('ownProgram');
    expect(nextStep('ownProgram', answers({ programChoice: 'BRING_MY_OWN' }))).toBe('review');
    expect(nextStep('review', answers({ programChoice: 'BRING_MY_OWN' }))).toBe('consent');
    expect(nextStep('consent', answers())).toBe('about');
  });

  test('after activity: the starting weights for the experienced and an own program, none for the new lifter', () => {
    expect(nextStep('activity', answers({ experience: 'Y1_3', programChoice: 'BUILD_ONE_FOR_ME' }))).toBe('weights');
    expect(nextStep('activity', answers({ experience: 'NEW', programChoice: 'BRING_MY_OWN' }))).toBe('weights');
    expect(nextStep('activity', answers({ experience: 'NEW', programChoice: 'BUILD_ONE_FOR_ME' }))).toBeNull();
  });

  test('none after the last step, and none from a step off the walk', () => {
    expect(nextStep('activity', answers())).toBeNull();
    expect(nextStep('weights', answers({ experience: 'Y3_PLUS', programChoice: 'BUILD_ONE_FOR_ME' }))).toBeNull();
    for (const step of RETIRED_STEPS) expect(nextStep(step, answers())).toBeNull();
  });
});

describe('the segments of the step indicator (K-1057 #10): the count is the longest walk from the first screen, the fill follows the walk', () => {
  test('as many as the longest branch has questions: 9, whatever has been answered', () => {
    expect(SEGMENTS).toBe(9);
    expect(SEGMENTS).toBe(Math.max(...(['newLifter', 'experienced', 'ownProgram'] as const).map((branch) => questionsOf(branch).length)));
  });

  test('the first screen fills some of them, the last one of any walk fills all of them', () => {
    for (const experience of ['NEW', 'Y3_PLUS'] as const) {
      const steps = walk(answers({ experience, programChoice: 'BUILD_ONE_FOR_ME' })).length;
      expect(filledSegments(0, steps)).toBeGreaterThan(0);
      expect(filledSegments(steps - 1, steps)).toBe(SEGMENTS);
    }
    const own = walk(answers({ experience: 'Y1_3', programChoice: 'BRING_MY_OWN' })).length;
    expect(filledSegments(own - 1, own)).toBe(SEGMENTS);
  });

  test('never backwards on a walk, and a step off the walk fills none', () => {
    for (const length of [7, 8, 9]) {
      const fills = Array.from({ length }, (_, index) => filledSegments(index, length));
      expect(fills).toEqual([...fills].sort((a, b) => a - b));
    }
    expect(filledSegments(-1, 7)).toBe(0);
  });
});
