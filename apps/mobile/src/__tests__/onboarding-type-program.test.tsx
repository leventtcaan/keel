/**
 * "Type it in" (K-968, ADR-073 #1b): #ob-own's other way in. The program editor (train/ProgramEditor, K-970 reuses it):
 * days with a name and, if the user wants, a weekday; moves from the catalog by search or the user's own (OwnMoveQuestions);
 * sets and a rep range each, within the contract's OwnProgram. "Use this program" sends it (PUT /v1/program) and the walk
 * goes on to its review (#ob-review), as from the import. Routes are rendered from the real src/app folder; the services are faked.
 */
import * as path from 'node:path';

import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { workoutParams } from '@/train/params';
import { repsText } from '@/train/reps';
import type { Move } from '@/train/trainData';
import { answerAlert, answerSheet } from './support/systemChoices';
import { confirmAboutWheels } from './support/aboutWheels';

type Schemas = components['schemas'];

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

const move = (id: string, kind: Schemas['Exercise']['kind']): Move => ({
  id,
  nameKey: `exercises.${id}.name`,
  kind,
  muscles: [],
  alternatives: [],
  load: 'EXTERNAL',
  equipment: 'BARBELL',
  unilateral: false,
  setupFields: [],
});
const mockCatalog = [
  move('squat', 'COMPOUND'), move('bench_press', 'COMPOUND'), move('barbell_curl', 'ISOLATION'),
  { ...move('lat_pulldown', 'COMPOUND'), equipment: 'CABLE' as const },
  { ...move('push_up', 'COMPOUND'), load: 'BODYWEIGHT' as const, equipment: 'BODYWEIGHT' as const },
  { ...move('pull_up', 'COMPOUND'), load: 'BODYWEIGHT_PLUS_EXTERNAL' as const, equipment: 'BODYWEIGHT' as const },
];

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
/** The server keeps the program it is sent, each day with an id (PUT /v1/program). */
const kept = (body: Schemas['OwnProgram']): Schemas['Program'] => ({
  id: 'p1',
  source: 'OWN',
  days: body.days.map((day, i) => ({
    id: `d${i}`,
    name: day.name,
    ...(day.weekday === undefined ? {} : { weekday: day.weekday }),
    exercises: day.exercises.map((e) => ({ exerciseId: e.exerciseId, baseSets: e.sets, sets: e.sets, reps: e.reps, targetRir: 1 })),
  })),
});
const mockAnswer = async (route: string, init: { body?: unknown }): Promise<unknown> => {
  if (route === '/v1/program') return ok(kept(init.body as Schemas['OwnProgram']));
  if (route === '/v1/custom-exercises') return ok({ ...(init.body as object), id: 'custom:8a1d' });
  return ok({ status: 'GRANTED' });
};
const mockApi = { PUT: jest.fn(mockAnswer), POST: jest.fn(mockAnswer), DELETE: jest.fn(mockAnswer) };
const mockProfile = { save: jest.fn(async (_profile: unknown) => {}), refresh: jest.fn(async () => {}) };
const mockSaved = jest.fn(async (_move: unknown) => {});
// One object, as the real provider gives: a screen that reads on its services' change reads once.
const mockServices = {
  keptAnswers: { current: () => null, keep: async () => {}, forget: async () => {} },
  profile: mockProfile,
  signOut: jest.fn(),
  api: mockApi,
  queue: { record: jest.fn(async () => true), drain: jest.fn(async () => {}) },
  report: jest.fn(),
  withdrawHealthData: jest.fn(async () => {}),
  consents: { remember: jest.fn(async () => {}), held: jest.fn(async () => false) },
  units: { current: () => 'METRIC', keepOnPhone: jest.fn(async () => {}) },
  importFile: { pick: jest.fn(async () => null) },
  training: {
    read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: mockCatalog }, kept: false }),
    own: async () => [] as Move[],
    saved: mockSaved,
  },
};
jest.mock('@/services/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: unknown }) => children,
  useSignedIn: () => true,
  useSubscriptionGate: () => 'open',
  useAppearance: () => 'light',
  useOnboarding: () => 'needed',
  useUnits: () => 'METRIC',
  useAppServices: () => mockServices,
}));

const APP = path.resolve(__dirname, '../app');
const { programNewMoveSets: SETS, programNewMoveReps: REPS } = workoutParams;

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.PUT.mockImplementation(mockAnswer);
  mockApi.POST.mockImplementation(mockAnswer);
});

async function settle() {
  await act(async () => {
    jest.runAllTimers();
  });
}
async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}
async function choose(name: string) {
  const start = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${start}`) }));
  await settle();
}
const name = (id: string) => t(`exercises.${id}.name`);
const day = (number: number) => t('programEditor.defaultName', { number });
/** A search result as VoiceOver says it: the move and the range it starts from. */
const pick = (id: string) => {
  const kind = mockCatalog.find((m) => m.id === id)?.kind ?? 'COMPOUND';
  return t('programEditor.pickLabel', { name: name(id), range: repsText(workoutParams.programNewMoveReps[kind]) });
};

/** Signed in without a profile: goal, experience, "I have my own", "Type it in". */
async function toEditor() {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await settle();
  await choose(t('onboarding.goal.lose_fat.title'));
  await choose(t('onboarding.experience.Y3_PLUS'));
  await choose(t('onboarding.program.bring_my_own.title'));
  await choose(t('onboarding.own.type.title'));
  return { getPathname: () => router.getPathname() };
}

/** A move taken out of its day through the row's options (the system's action sheet), the red choice. */
async function removeMove(move: string, dayTitle = day(1)) {
  answerSheet(t('programEditor.removeFrom', { day: dayTitle }));
  await press(t('programEditor.moveOptionsLabel', { move }));
}
/** A day removed: the system's alert asks first (ADR-087 #1); answered with the destructive choice. */
async function removeDay(title: string) {
  answerAlert('confirm');
  await press(t('programEditor.removeDayLabel', { day: title }));
}

/** A move added to a day (the n-th "Add a move"), found by what was typed. */
async function addMove(typed: string, id: string, at = 0) {
  await fireEvent.press(screen.getAllByRole('button', { name: t('programEditor.addMove') })[at]);
  await settle();
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.search')), typed);
  await press(pick(id));
}
async function step(label: string, actionName: 'increment' | 'decrement', times = 1) {
  for (let i = 0; i < times; i++) await fireEvent(screen.getByRole('adjustable', { name: label }), 'accessibilityAction', { nativeEvent: { actionName } });
  await settle();
}
const puts = () => mockApi.PUT.mock.calls.filter(([route]) => route === '/v1/program');
const confirm = () => screen.getByRole('button', { name: t('onboarding.typeProgram.confirm') });

// Seven moves typed in, the review and the whole onboarding to the weights: about 4 s on a laptop, past jest's 5 s default on a CI
// runner (#912's run, 30 Nov). The time it is given, not what it checks.
const WALK_MS = 20_000;

test('working weights follow the program order, once per loaded move under its first day', async () => {
  mockApi.PUT.mockImplementationOnce(async (_route, init) => {
    const program = kept(init.body as Schemas['OwnProgram']);
    const [upper, lower, ...rest] = program.days;
    return ok({
      ...program,
      days: [upper, { ...lower, name: undefined }, ...rest],
      review: { id: 'r1', notReviewedMoves: 0, suggestions: [], applied: [] },
    });
  });
  const router = await toEditor();
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.dayName')), 'Upper');
  await addMove('lat pulldown', 'lat_pulldown');
  await addMove('bench press', 'bench_press');
  await addMove('push-up', 'push_up');
  await addMove('barbell curl', 'barbell_curl');
  await press(t('programEditor.addDay'));
  await addMove('bench press', 'bench_press');
  await addMove('pull-up', 'pull_up');
  await press(t('programEditor.addDay'));
  await addMove('bench press', 'bench_press');
  await press(t('onboarding.typeProgram.confirm'));
  await press(t('onboarding.review.keep'));
  await press(t('onboarding.healthData.notNow'));
  await press(t('onboarding.consent.continueWithout'));
  await confirmAboutWheels();
  await press(t('onboarding.about.male'));
  await press(t('onboarding.continue'));
  await choose(t('onboarding.activity.ACTIVE'));

  expect(router.getPathname()).toBe('/onboarding/weights');
  expect(screen.getByRole('header', { name: t('onboarding.weights.title') })).toBeOnTheScreen();
  expect(screen.getAllByRole('header').slice(1).map((header) => header.props.children)).toEqual(['Upper', day(2)]);
  const unset = (id: string) => `${name(id)}, ${t('onboarding.weights.unset')}`;
  const labelsIn = (id: string) => within(screen.getByTestId(`weights-day-${id}`)).getAllByRole('button').map((node) => node.props.accessibilityLabel);
  expect(labelsIn('d0')).toEqual([unset('lat_pulldown'), unset('bench_press')]);
  expect(labelsIn('d1')).toEqual([unset('pull_up')]);
}, WALK_MS);

test('#ob-own offers typing it in beside the import; it opens the editor with one empty day', async () => {
  const router = await toEditor();
  expect(router.getPathname()).toBe('/onboarding/program-type');
  expect(screen.getByRole('header', { name: t('onboarding.typeProgram.title') })).toBeOnTheScreen();
  expect(screen.getByLabelText(t('programEditor.dayName'))).toHaveProp('value', day(1));
  expect(confirm()).toBeEnabled(); // pressing it with no move says what is missing (evre 7 final pass)
  expect(screen.queryByText(t('programEditor.noMoves'))).toBeNull();
});

test('a move found by name comes in with its starting sets and range; the program sent is what is on the screen', async () => {
  const router = await toEditor();
  await addMove('squ', 'squat');
  expect(screen.getByText(name('squat'))).toBeOnTheScreen();
  await step(t('programEditor.setsLabel', { move: name('squat') }), 'increment');
  await step(t('programEditor.maxLabel', { move: name('squat') }), 'increment', 2);
  await step(t('programEditor.minLabel', { move: name('squat') }), 'decrement');
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.dayName')), 'Legs');
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.WEDNESDAY') }));
  await press(t('onboarding.typeProgram.confirm'));
  expect(puts()).toEqual([
    [
      '/v1/program',
      {
        body: {
          days: [
            { name: 'Legs', weekday: 'WEDNESDAY', exercises: [{ exerciseId: 'squat', sets: SETS + 1, reps: { min: REPS.COMPOUND.min - 1, max: REPS.COMPOUND.max + 2 } }] },
          ],
        },
      },
    ],
  ]);
  expect(router.getPathname()).toBe('/onboarding/review');
});

/** A day's card header (prototype v5 `#ob-type`): its name, its weekday or "Any day", its moves. */
const header = (name: string, weekday: string, moves: number) =>
  t('programEditor.dayHeader', {
    day: name,
    weekday,
    moves: moves === 0 ? t('programEditor.noMovesMeta') : t(moves === 1 ? 'programEditor.moves.one' : 'programEditor.moves.other', { count: moves }),
  });
const anyDay = () => t('programEditor.anyDay');

test('every day is a card, one open at a time: a new day opens, the others close to their header', async () => {
  await toEditor();
  expect(screen.getByRole('button', { name: header(day(1), anyDay(), 0) })).toHaveProp('accessibilityState', expect.objectContaining({ expanded: true }));
  await addMove('squ', 'squat');
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.MONDAY') }));
  expect(screen.getByText(t('programEditor.summary', { days: t('programEditor.days.one'), moves: t('programEditor.moves.one', { count: 1 }) }))).toBeOnTheScreen();
  await press(t('programEditor.addDay'));
  // Day 1 closed to its header; day 2 open with its own fields.
  expect(screen.getByRole('button', { name: header(day(1), t('programEditor.weekdayName.MONDAY'), 1) })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ expanded: false }),
  );
  expect(screen.getAllByLabelText(t('programEditor.dayName'))).toHaveLength(1);
  expect(screen.getByLabelText(t('programEditor.dayName'))).toHaveProp('value', day(2));
  expect(screen.getByText(t('programEditor.summary', { days: t('programEditor.days.other', { count: 2 }), moves: t('programEditor.moves.one', { count: 1 }) }))).toBeOnTheScreen();
  await press(header(day(1), t('programEditor.weekdayName.MONDAY'), 1));
  expect(screen.getByLabelText(t('programEditor.dayName'))).toHaveProp('value', day(1));
});

test('days added and removed; a weekday one day has is not offered to another', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.MONDAY') }));
  await press(t('programEditor.addDay'));
  expect(screen.getByRole('button', { name: t('programEditor.weekdayName.MONDAY') })).toBeDisabled();
  await press(t('onboarding.typeProgram.confirm')); // the new day has no move yet: nothing is sent, the line says why
  expect(puts()).toEqual([]);
  expect(screen.getByText(t('programEditor.noMoves'))).toBeOnTheScreen();
  await addMove('curl', 'barbell_curl');
  expect(screen.queryByText(t('programEditor.noMoves'))).toBeNull();
  await press(header(day(1), t('programEditor.weekdayName.MONDAY'), 1));
  await removeDay(day(1));
  await press(t('onboarding.typeProgram.confirm'));
  expect(puts()[0][1]).toEqual({ body: { days: [{ name: day(2), exercises: [{ exerciseId: 'barbell_curl', sets: SETS, reps: REPS.ISOLATION }] }] } });
});

test('a move removed is gone from the day', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await addMove('bench', 'bench_press');
  await removeMove(name('squat'));
  expect(screen.queryByText(name('squat'))).toBeNull();
  await press(t('onboarding.typeProgram.confirm'));
  expect((puts()[0][1].body as Schemas['OwnProgram']).days[0].exercises.map((e) => e.exerciseId)).toEqual(['bench_press']);
});

test("no more days than a program has: Add a day is gone at the contract's most", async () => {
  await toEditor();
  for (let i = 1; i < workoutParams.programDaysMax; i++) await press(t('programEditor.addDay'));
  expect(screen.getAllByRole('button', { expanded: false })).toHaveLength(workoutParams.programDaysMax - 1);
  expect(screen.queryByRole('button', { name: t('programEditor.addDay') })).toBeNull();
});

test('sets never under one: the stepper stops there, its value said as words, its − off', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  const sets = t('programEditor.setsLabel', { move: name('squat') });
  expect(screen.getByRole('adjustable', { name: sets })).toHaveAccessibilityValue({ text: String(SETS) });
  await step(sets, 'decrement', SETS + 3);
  expect(screen.getByRole('adjustable', { name: sets })).toHaveAccessibilityValue({ text: '1' });
  expect(screen.getByRole('button', { name: t('programEditor.lessLabel', { what: sets }) })).toBeDisabled();
  expect(screen.getByRole('button', { name: t('programEditor.moreLabel', { what: sets }) })).toBeEnabled();
});

test('the fewest reps stop at the most (a fixed target, K-991): its + off there, the value said as words', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  const fewest = t('programEditor.minLabel', { move: name('squat') });
  await step(fewest, 'increment', REPS.COMPOUND.max);
  expect(screen.getByRole('adjustable', { name: fewest })).toHaveAccessibilityValue({ text: String(REPS.COMPOUND.max) });
  expect(screen.getByRole('button', { name: t('programEditor.moreLabel', { what: fewest }) })).toBeDisabled();
});

test('"Add at least one move." is said only after "Use this program" was pressed with nothing; nothing is sent; a move takes it away', async () => {
  await toEditor();
  expect(screen.queryByText(t('programEditor.noMoves'))).toBeNull(); // not before any action
  await press(t('onboarding.typeProgram.confirm'));
  expect(screen.getByText(t('programEditor.noMoves'))).toBeOnTheScreen();
  expect(puts()).toEqual([]);
  await addMove('squ', 'squat');
  expect(screen.queryByText(t('programEditor.noMoves'))).toBeNull();
  await press(t('onboarding.typeProgram.confirm'));
  expect(puts()).toHaveLength(1);
});

test('the Sets / Min reps / Max reps labels sit once, over the first move\'s steppers, under its name; none on an empty day', async () => {
  await toEditor();
  const hidden = { includeHiddenElements: true };
  expect(screen.queryByText(t('programEditor.sets'), hidden)).toBeNull();
  await addMove('squ', 'squat');
  await addMove('bench', 'bench_press');
  for (const key of ['sets', 'repsMin', 'repsMax']) expect(screen.getAllByText(t(`programEditor.${key}`), hidden)).toHaveLength(1);
  const texts = screen.getAllByText(/.*/, hidden).map((node) => String(node.props.children));
  expect(texts.indexOf(name('squat'))).toBeLessThan(texts.indexOf(t('programEditor.sets')));
  expect(texts.indexOf(t('programEditor.sets'))).toBeLessThan(texts.indexOf(name('bench_press')));
});

test('removing an empty day needs no question and leaves no Undo bar; a day with moves still asks and can be put back', async () => {
  const sheet = answerAlert('confirm');
  await toEditor();
  await addMove('squ', 'squat');
  await press(t('programEditor.addDay'));
  sheet.mockClear();
  await press(t('programEditor.removeDayLabel', { day: day(2) }));
  expect(sheet).not.toHaveBeenCalled();
  expect(screen.queryByTestId('undo')).toBeNull();
  expect(screen.queryByRole('button', { name: header(day(2), anyDay(), 0) })).toBeNull();
  expect(screen.queryByText(t('programEditor.removed', { name: day(2) }))).toBeNull();
});

test('a day with no weekday says what happens: any day, and how many days the plan then has', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await press(t('programEditor.addDay'));
  expect(screen.getByText(t('programEditor.anyDayNote', { days: t('programEditor.days.other', { count: 2 }) }))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.weekdayName.TUESDAY') }));
  expect(screen.queryByText(/Any day\./)).toBeNull();
});

test("a long day name is whole in the field and in its card's header (wrapped, never cut)", async () => {
  await toEditor();
  const long = 'x'.repeat(workoutParams.programDayNameMaxChars);
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.dayName')), long);
  expect(screen.getByLabelText(t('programEditor.dayName'))).toHaveProp('value', long);
  expect(screen.getByText(long)).not.toHaveProp('numberOfLines');
});

test('the move search does not offer a move the day has', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.addMove') }));
  await settle();
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.search')), 'squ');
  expect(screen.queryByRole('button', { name: pick('squat') })).toBeNull();
});

/**
 * "Landmine press" made the user's own move (ADR-180 #4): its name answers both questions (a press is felt in the chest, a
 * landmine is free weights), so Continue, then the card adds it to the day.
 */
async function makeOwn() {
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.addMove') }));
  await settle();
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.search')), 'Landmine press');
  await press(t('programEditor.addOwn'));
  await press(t('addMove.own.continue'));
  await press(t('addMove.toDay', { day: day(1) }));
}
const ownPosts = () => mockApi.POST.mock.calls.filter(([route]) => route === '/v1/custom-exercises');

// Spec (ADR-073 Ek 2: nothing of a program the user has not confirmed is left behind): the own move's answers wait on
// the phone and go with the program, first, as from the import.
test("the user's own move: in the day at once, sent only with the program, then in it by the server's id", async () => {
  await toEditor();
  await makeOwn();
  expect(screen.getByText('Landmine press')).toBeOnTheScreen();
  expect(mockApi.POST).not.toHaveBeenCalled();
  await press(t('onboarding.typeProgram.confirm'));
  expect(ownPosts()).toEqual([['/v1/custom-exercises', { body: expect.objectContaining({ name: 'Landmine press', kind: 'COMPOUND' }) }]]);
  expect(mockSaved).toHaveBeenCalledTimes(1);
  expect(mockApi.POST.mock.invocationCallOrder[0]).toBeLessThan(mockApi.PUT.mock.invocationCallOrder[0]);
  expect((puts()[0][1].body as Schemas['OwnProgram']).days[0].exercises).toEqual([{ exerciseId: 'custom:8a1d', sets: SETS, reps: REPS.COMPOUND }]);
});

test('an own move removed from the day before sending is never made', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await makeOwn();
  await removeMove('Landmine press');
  await press(t('onboarding.typeProgram.confirm'));
  expect(ownPosts()).toEqual([]);
});

test('a program that did not go goes again with the same own move: one clientId', async () => {
  mockApi.PUT.mockImplementationOnce(async () => {
    throw new TypeError('Network request failed');
  });
  await toEditor();
  await makeOwn();
  await press(t('onboarding.typeProgram.confirm'));
  await press(t('onboarding.typeProgram.confirm'));
  const ids = ownPosts().map(([, init]) => (init as { body: Schemas['NewCustomExercise'] }).body.clientId);
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  expect(puts()).toHaveLength(2);
});

test('a save that fails is said, the walk waits, and the same program goes again', async () => {
  mockApi.PUT.mockImplementationOnce(async () => {
    throw new TypeError('Network request failed');
  });
  const router = await toEditor();
  await addMove('squ', 'squat');
  await press(t('onboarding.typeProgram.confirm'));
  expect(screen.getByText(t('onboarding.programImport.failed.NoConnection'))).toBeOnTheScreen();
  expect(router.getPathname()).toBe('/onboarding/program-type');
  await press(t('onboarding.typeProgram.confirm'));
  expect(puts()).toHaveLength(2);
  expect(puts()[1][1]).toEqual(puts()[0][1]);
  expect(router.getPathname()).toBe('/onboarding/review');
});

test("an export with no routine to read offers typing it in instead", async () => {
  mockServices.importFile.pick.mockResolvedValueOnce('Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n2025-03-15 11:00:00,"Arms",1h,"Bicep Curl (Dumbbell)",1,14,12,0,0,"","",' as never);
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await settle();
  await choose(t('onboarding.goal.lose_fat.title'));
  await choose(t('onboarding.experience.Y3_PLUS'));
  await choose(t('onboarding.program.bring_my_own.title'));
  await choose(t('onboarding.own.import.title'));
  await press(t('onboarding.programImport.choose'));
  expect(screen.getByText(t('onboarding.programImport.noRoutine'))).toBeOnTheScreen();
  await press(t('onboarding.own.type.title'));
  expect(router.getPathname()).toBe('/onboarding/program-type');
});

test('"Add a move" opens a sheet for the open day: search the catalog, each move with the range it starts from', async () => {
  await toEditor();
  await fireEvent.press(screen.getByRole('button', { name: t('programEditor.addMove') }));
  await settle();
  expect(screen.getByRole('header', { name: t('programEditor.addMove') })).toBeOnTheScreen();
  expect(screen.getByText(t('addMove.to', { day: day(1) }))).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText(t('programEditor.search')), 'curl');
  expect(screen.getByText(repsText(REPS.ISOLATION))).toBeOnTheScreen();
  await press(pick('barbell_curl'));
  expect(screen.queryByRole('header', { name: t('programEditor.addMove') })).toBeNull();
  expect(screen.getByText(name('barbell_curl'))).toBeOnTheScreen();
});

test('a move removed can be put back (Undo), where it was', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await addMove('bench', 'bench_press');
  await removeMove(name('squat'));
  expect(screen.getByText(t('programEditor.removed', { name: name('squat') }))).toBeOnTheScreen();
  await press(t('programEditor.undoLabel', { name: name('squat') }));
  expect(screen.queryByText(t('programEditor.removed', { name: name('squat') }))).toBeNull();
  await press(t('onboarding.typeProgram.confirm'));
  expect((puts()[0][1].body as Schemas['OwnProgram']).days[0].exercises.map((e) => e.exerciseId)).toEqual(['squat', 'bench_press']);
});

test('a day removed can be put back (Undo), with its moves', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await press(t('programEditor.addDay'));
  await addMove('curl', 'barbell_curl');
  await removeDay(day(2));
  expect(screen.queryByRole('button', { name: header(day(2), t('programEditor.anyDay'), 1) })).toBeNull();
  await press(t('programEditor.undoLabel', { name: day(2) }));
  expect(screen.getByRole('button', { name: header(day(2), t('programEditor.anyDay'), 1) })).toBeOnTheScreen();
  await press(t('onboarding.typeProgram.confirm'));
  expect((puts()[0][1].body as Schemas['OwnProgram']).days.map((d) => d.name)).toEqual([day(1), day(2)]);
});

test('an empty day says "No moves yet" in its header', async () => {
  await toEditor();
  await press(t('programEditor.addDay'));
  expect(screen.getByRole('button', { name: header(day(1), t('programEditor.anyDay'), 0) })).toBeOnTheScreen();
});

test('a removal is said to VoiceOver, with the way to put it back next to where it was', async () => {
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  try {
    await toEditor();
    await addMove('squ', 'squat');
    await addMove('bench', 'bench_press');
    await removeMove(name('squat'));
    expect(said).toHaveBeenCalledWith(t('programEditor.removed', { name: name('squat') }));
    // In the day's card, where the move was: before the move that stayed.
    const bar = screen.getByTestId('undo');
    const card = screen.getByTestId(`day-card-0`);
    expect(card).toContainElement(bar);
  } finally {
    said.mockRestore();
  }
});

test('Undo that cannot put it back (the move is in the day again) leaves the bar', async () => {
  await toEditor();
  await addMove('squ', 'squat');
  await removeMove(name('squat'));
  await addMove('squ', 'squat');
  await press(t('programEditor.undoLabel', { name: name('squat') }));
  expect(screen.getByTestId('undo')).toBeOnTheScreen();
  expect(screen.getAllByText(name('squat'))).toHaveLength(1);
});
