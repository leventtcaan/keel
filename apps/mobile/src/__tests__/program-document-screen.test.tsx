/**
 * A program read from a PDF or a photo, on one screen (K-1283, ADR-099 Ek 2-3): from #ob-own's third card and from Edit
 * program, the user picks a file or a screenshot; it is read on this phone (the local module is faked here as the words it
 * gives) straight into the program: a chip per day, the day's rows with their sets and reps to change, a row moved up,
 * down or to another day, an own move for a name the catalog lacks, a note where a line was no move; the strip says how
 * many moves, how many to look at, how many to fill; only what is missing holds "Use this program", which sends the own
 * moves and then the program (PUT /v1/program). Routes are rendered from the real src/app folder; the services are faked.
 */
import * as path from 'node:path';

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { PickedDocument } from '@/import/documentFile';
import { workoutParams } from '@/train/params';
import { createTrainingCache, type Move } from '@/train/trainData';
import type { KeyValue } from '@/units/preference';

import { LIST, line } from './support/documentWords';
import { confirmAboutWheels } from './support/aboutWheels';

type Schemas = components['schemas'];

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const move = (id: string, equipment: Schemas['Equipment']): Move => ({
  id,
  nameKey: `exercises.${id}.name`,
  kind: 'COMPOUND',
  muscles: [],
  alternatives: [],
  load: 'EXTERNAL',
  equipment,
  unilateral: false,
  setupFields: [],
});
const mockCatalog = [move('bench_press', 'BARBELL'), move('barbell_row', 'BARBELL'), move('squat', 'BARBELL'), move('romanian_deadlift', 'BARBELL')];

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number) => ({ error: { code: 'VALIDATION_FAILED' }, response: new Response(null, { status }) });

/** The server keeps the program it is sent (PUT /v1/program), reviewed with nothing to suggest. */
const kept = (body: Schemas['OwnProgram']): Schemas['Program'] => ({
  review: { id: 'r1', notReviewedMoves: 0, suggestions: [], applied: [] },
  id: 'p1',
  source: 'OWN',
  days: body.days.map((day, i) => ({
    id: `d${i}`,
    name: day.name,
    ...(day.weekday === undefined ? {} : { weekday: day.weekday }),
    exercises: day.exercises.map((e) => ({ exerciseId: e.exerciseId, baseSets: e.sets, sets: e.sets, reps: e.reps, targetRir: 1 })),
  })),
});
let mockServerProgram: Schemas['Program'] | null = null;
const mockAnswer = async (route: string, init: { body?: unknown }): Promise<unknown> => {
  if (route === '/v1/program') return ok((mockServerProgram = kept(init.body as Schemas['OwnProgram'])));
  if (route === '/v1/custom-exercises') {
    const own = init.body as Schemas['NewCustomExercise'];
    return ok({ ...own, id: `custom:${own.name}` });
  }
  if (route === '/v1/program/review') return ok(mockServerProgram?.review);
  return ok({ status: 'GRANTED' });
};
const mockRead = async (route: string): Promise<unknown> => {
  if (route === '/v1/program') return mockServerProgram === null ? refused(404) : ok(mockServerProgram);
  if (route === '/v1/exercises') return ok(mockCatalog);
  if (route === '/v1/custom-exercises') return ok([]);
  if (route === '/v1/targets/starting') return refused(404);
  return mockAnswer(route, {});
};
const mockApi = { GET: jest.fn(mockRead), PUT: jest.fn(mockAnswer), POST: jest.fn(mockAnswer), DELETE: jest.fn(mockAnswer), PATCH: jest.fn(mockAnswer) };
let mockPicked: PickedDocument = LIST;
const mockPickDocument = jest.fn(async (_from: 'file' | 'photo') => mockPicked);
const mockProfile = { store: jest.fn(async (profile: unknown) => profile), finish: jest.fn(async () => {}), resumed: () => null, refresh: jest.fn(async () => {}) };
const mockReminderSettings = { enabled: false, cue: '' };
const mockStore = new Map<string, string>();
const mockKv: KeyValue = {
  getItemAsync: async (key) => mockStore.get(key) ?? null,
  setItemAsync: async (key, value) => void mockStore.set(key, value),
  removeItemAsync: async (key) => void mockStore.delete(key),
};
const mockCache = createTrainingCache(mockKv);
const mockServices = {
  keptAnswers: { current: () => null, keep: async () => {}, forget: async () => {} },
  profile: mockProfile,
  signOut: jest.fn(),
  api: mockApi,
  queue: { record: jest.fn(async () => true), drain: jest.fn(async () => {}) },
  report: jest.fn(),
  withdrawHealthData: jest.fn(async () => {}),
  consents: { remember: jest.fn(async () => {}), granted: jest.fn(async () => false), held: jest.fn(async () => false) },
  planPreviews: { keep: jest.fn() },
  guide: { seen: async () => true, markSeen: async () => {}, forget: async () => {} },
  reminders: { current: () => mockReminderSettings, subscribe: () => () => {}, turnOn: jest.fn(), turnOff: jest.fn(), keepFirstCall: async () => {} },
  units: { current: () => 'METRIC', keepOnPhone: jest.fn(async () => {}) },
  importFile: { pick: jest.fn(async () => null) },
  // Train opens after a save from Edit program: it reads the records and the state it keeps (K-518, K-528).
  workoutRecords: async () => [],
  state: { keep: async () => {}, current: async () => null },
  readDocument: { pick: mockPickDocument },
  training: {
    read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: mockCatalog }, kept: false }),
    own: async () => [] as Move[],
    saved: jest.fn((m: Schemas['CustomExercise']) => mockCache.saved(m)),
  },
};
jest.mock('@/services/ServicesProvider', () => ({
  ServicesProvider: ({ children }: { children: unknown }) => children,
  useSignedIn: () => true,
  useSubscriptionGate: () => 'open',
  useAppearance: () => 'light',
  useOnboarding: () => mockOnboarding,
  useUnits: () => 'METRIC',
  useAppServices: () => mockServices,
}));

const APP = path.resolve(__dirname, '../app');
/** Onboarding not finished for the walk; finished for Edit program, whose routes are a finished account's. */
let mockOnboarding: 'needed' | 'done' = 'needed';

beforeEach(() => {
  jest.clearAllMocks();
  mockPicked = LIST;
  mockOnboarding = 'needed';
  mockServerProgram = null;
  mockStore.clear();
});

async function settle() {
  await act(async () => {
    jest.runAllTimers();
  });
}
async function press(name: string | RegExp) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}
async function choose(name: string) {
  const start = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${start}`) }));
  await settle();
}

/** Signed in without a profile: goal, experience, "I have my own", "From a PDF or a photo". */
async function toDocument() {
  const router = renderRouter(APP, { initialUrl: '/' });
  await router;
  await settle();
  await choose(t('onboarding.goal.lose_fat.title'));
  await choose(t('onboarding.experience.Y3_PLUS'));
  await choose(t('onboarding.program.bring_my_own.title'));
  await choose(t('onboarding.own.document.title'));
  return { getPathname: () => router.getPathname() };
}
/** The document picked and read: the program on the screen. */
async function toProgram() {
  const router = await toDocument();
  await press(t('programDocument.chooseFile'));
  return router;
}
const programPuts = () => mockApi.PUT.mock.calls.filter(([route]) => route === '/v1/program');
const name = (id: string) => t(`exercises.${id}.name`);
const oneDay = (...texts: string[]): PickedDocument => ({ pages: [{ width: 600, height: 1200, words: texts.flatMap((text, i) => line(text, 40, 100 + i * 30)) }] });
const UPPER = 'Day 1 - Upper';
const LOWER = 'Day 2 - Lower';
/** The LIST document as the program it is: Face pull is the user's own (cable, one joint, both sides), made first. */
const AS_READ: Schemas['OwnProgram'] = {
  days: [
    {
      name: UPPER,
      exercises: [
        { exerciseId: 'bench_press', sets: 4, reps: { min: 6, max: 8 } },
        { exerciseId: 'barbell_row', sets: 3, reps: { min: 8, max: 8 } },
        { exerciseId: 'custom:Face pull', sets: 3, reps: { min: 15, max: 15 } },
      ],
    },
    {
      name: LOWER,
      exercises: [
        { exerciseId: 'squat', sets: 5, reps: { min: 5, max: 5 } },
        { exerciseId: 'romanian_deadlift', sets: 3, reps: { min: 8, max: 10 } },
      ],
    },
  ],
};
const ownPosts = () => mockApi.POST.mock.calls.filter(([route]) => route === '/v1/custom-exercises');

describe('the way in', () => {
  test('#ob-own offers it beside the import and typing it in; what happens to the file is said before one is picked', async () => {
    const router = await toDocument();
    expect(router.getPathname()).toBe('/onboarding/program-document');
    expect(screen.getByText(t('programDocument.privacy'))).toBeOnTheScreen();
    expect(mockPickDocument).not.toHaveBeenCalled();
  });

  test('a screenshot or a photo from the photo library, a PDF or an image from Files', async () => {
    await toDocument();
    await press(t('programDocument.choosePhoto'));
    expect(mockPickDocument).toHaveBeenLastCalledWith('photo');
  });
});

describe('the program as read, on one screen', () => {
  test('the strip, a chip per day, the first day open with its moves, sets and reps; nothing sent yet', async () => {
    await toProgram();
    expect(screen.getByText(t('programDocument.strip', { moves: 5, check: 1, missing: 0 }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('programDocument.dayChipLabel', { day: UPPER, moves: t('programEditor.moves.other', { count: 3 }) }) })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('programDocument.dayChipLabel', { day: LOWER, moves: t('programEditor.moves.other', { count: 2 }) }) })).toBeOnTheScreen();
    expect(screen.getByText(name('bench_press'))).toBeOnTheScreen();
    expect(screen.getByText(name('barbell_row'))).toBeOnTheScreen();
    expect(screen.queryByText(name('squat'))).toBeNull();
    expect(mockApi.PUT).not.toHaveBeenCalled();
    expect(mockApi.POST).not.toHaveBeenCalled();
  });

  test('a name the catalog lacks is the user\'s own, said beside it; the effort read is shown, and what becomes of it', async () => {
    await toProgram();
    expect(screen.getByText('Face pull')).toBeOnTheScreen();
    expect(screen.getByText(t('programDocument.ownTag'))).toBeOnTheScreen();
    expect(screen.getByText(t('programDocument.effortNote'))).toBeOnTheScreen();
  });

  test('another day by its chip; a line that is no move is a note where it stood, and can be made a move', async () => {
    await toProgram();
    await press(t('programDocument.dayChipLabel', { day: LOWER, moves: t('programEditor.moves.other', { count: 2 }) }));
    expect(screen.getByText(name('squat'))).toBeOnTheScreen();
    expect(screen.getByText('Rest 2-3 min between sets')).toBeOnTheScreen();
    await press(t('programDocument.addAsMoveLabel', { text: 'Rest 2-3 min between sets' }));
    expect(screen.getByText(t('programDocument.strip', { moves: 6, check: 1, missing: 1 }))).toBeOnTheScreen();
  });
});

describe('changing it', () => {
  test('sets and reps stepped; a row moved down; a row moved to another day; then sent as left', async () => {
    const router = await toProgram();
    const bench = name('bench_press');
    await press(t('programDocument.stepUp', { field: t('programEditor.sets'), move: bench }));
    await press(t('programDocument.stepDown', { field: t('programEditor.repsMax'), move: bench }));
    await press(t('programDocument.moveDownLabel', { move: bench }));
    await press(t('programDocument.moveToLabel', { move: 'Face pull' }));
    await press(t('programDocument.moveToDay', { day: LOWER }));
    await press(t('programDocument.confirm'));
    expect(ownPosts()).toHaveLength(1);
    expect(ownPosts()[0][1]).toMatchObject({ body: { name: 'Face pull', kind: 'ISOLATION', load: 'EXTERNAL', equipment: 'CABLE', unilateral: false } });
    expect(programPuts()[0][1]).toEqual({
      body: {
        days: [
          {
            name: UPPER,
            exercises: [
              { exerciseId: 'barbell_row', sets: 3, reps: { min: 8, max: 8 } },
              { exerciseId: 'bench_press', sets: 5, reps: { min: 6, max: 7 } },
            ],
          },
          { name: LOWER, exercises: [...AS_READ.days[1].exercises, { exerciseId: 'custom:Face pull', sets: 3, reps: { min: 15, max: 15 } }] },
        ],
      },
    });
    expect(router.getPathname()).toBe('/onboarding/review');
  });

  test('used as read: the own move made first, then the program as the document has it; the walk goes on to its review', async () => {
    const router = await toProgram();
    await press(t('programDocument.confirm'));
    expect(programPuts()).toHaveLength(1);
    expect(programPuts()[0][1]).toEqual({ body: AS_READ });
    expect(router.getPathname()).toBe('/onboarding/review');
  });

  test('the weights use the document days and include a move outside the template', async () => {
    const router = await toProgram();
    await press(t('programDocument.confirm'));
    await press(t('onboarding.review.keep'));
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    await confirmAboutWheels();
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await choose(t('onboarding.activity.ACTIVE'));
    expect(router.getPathname()).toBe('/onboarding/weights');
    expect(screen.getByRole('header', { name: UPPER })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: LOWER })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: `${name('barbell_row')}, ${t('onboarding.weights.unset')}` })).toBeOnTheScreen();
  });
});

describe('the days themselves', () => {
  test('renamed, put on a weekday, a move added from the catalog; a day added and taken away; sent as left', async () => {
    await toProgram();
    await fireEvent.changeText(screen.getByLabelText(t('programEditor.dayName')), 'Upper');
    await settle();
    await press(t('programDocument.weekdayPick', { day: 'Upper' }));
    await press(t('programEditor.weekdayName.MONDAY'));
    await press(t('programEditor.addMove'));
    await fireEvent.changeText(screen.getByLabelText(t('programEditor.search')), 'squ');
    await settle();
    await press(t('programDocument.addLabel', { move: name('squat'), day: 'Upper' }));
    await press(t('programEditor.addDay'));
    await press(t('programEditor.removeDayLabel', { day: t('programEditor.defaultName', { number: 3 }) }));
    await press(t('programDocument.confirm'));
    expect(programPuts()[0][1]).toEqual({
      body: {
        days: [
          {
            name: 'Upper',
            weekday: 'MONDAY',
            exercises: [
              ...AS_READ.days[0].exercises,
              { exerciseId: 'squat', sets: workoutParams.programNewMoveSets, reps: { ...workoutParams.programNewMoveReps.COMPOUND } },
            ],
          },
          AS_READ.days[1],
        ],
      },
    });
  });

  test("a loose reading's mark is said, not only seen; an own move goes with a UUID the server takes", async () => {
    await toProgram();
    expect(screen.getAllByLabelText(t('programDocument.lookAt')).length).toBeGreaterThan(0);
    await press(t('programDocument.confirm'));
    expect((ownPosts()[0][1] as { body: { clientId: string } }).body.clientId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  });
});

describe('what is missing holds it', () => {
  test('a move line without its sets: marked, the strip counts it, "Use this program" waits; filled, it goes', async () => {
    mockPicked = oneDay('Day 1', 'Bench press 3x8', 'Squat 3x');
    await toProgram();
    expect(screen.getByText(t('programDocument.strip', { moves: 2, check: 0, missing: 1 }))).toBeOnTheScreen();
    expect(screen.getByText(t('programDocument.fillFirst'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('programDocument.confirm') })).toBeDisabled();
    await press(t('programDocument.fillLabel', { move: name('squat') }));
    expect(screen.getByRole('button', { name: t('programDocument.confirm') })).toBeEnabled();
  });

  test("an own move's question no word answered is asked on its row; answered, it goes", async () => {
    mockPicked = oneDay('Day 1', 'Bench press 3x8', 'Zercher carry 3x8');
    await toProgram();
    expect(screen.getByRole('button', { name: t('programDocument.confirm') })).toBeDisabled();
    // K-1383: the two plain questions, nothing technical.
    await press(`${t('addMove.own.where')} ${t('addMove.own.region.back')}`);
    await press(`${t('addMove.own.with')} ${t('addMove.own.moveWith.free')}`);
    expect(screen.getByRole('button', { name: t('programDocument.confirm') })).toBeEnabled();
    await press(t('programDocument.confirm'));
    expect(ownPosts()[0][1]).toMatchObject({ body: { name: 'Zercher carry', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'DUMBBELL', unilateral: false, muscles: ['upper_back', 'lats', 'biceps'] } });
  });
});

describe('what the phone could not do', () => {
  test.each([
    ['unavailable' as const, 'programDocument.unavailable'],
    ['unreadable' as const, 'programDocument.unreadable'],
  ])('%s: said, and another can be picked', async (answer, key) => {
    mockPicked = answer;
    await toProgram();
    expect(screen.getByText(t(key))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('onboarding.programImport.chooseAnother') })).toBeEnabled();
  });

  test('a document with no move in it: said, and typing it in offered', async () => {
    mockPicked = oneDay('Groceries');
    const router = await toProgram();
    expect(screen.getByText(t('programDocument.nothing'))).toBeOnTheScreen();
    await press(t('onboarding.own.type.title'));
    expect(router.getPathname()).toBe('/onboarding/program-type');
  });

  test('another file that cannot be read while a program is open: said, the program kept', async () => {
    await toProgram();
    mockPicked = 'unreadable';
    await press(t('onboarding.programImport.chooseAnother'));
    expect(screen.getByText(t('programDocument.unreadable'))).toBeOnTheScreen();
    expect(screen.getByText(name('bench_press'))).toBeOnTheScreen();
  });

  test('nothing picked: nothing changes', async () => {
    mockPicked = null;
    await toProgram();
    // K1 (K-1517): was "expect programDocument.intro on the screen". The intro is now its numbered steps in the How it works card; the first one is the strict check.
    expect(screen.getByText(t('programDocument.step1'))).toBeOnTheScreen();
  });
});

describe('from Edit program', () => {
  test('the screen says the program read replaces the current one; used, it is sent and Train opens', async () => {
    mockOnboarding = 'done';
    mockServerProgram = kept({ days: [{ name: 'Old', exercises: [{ exerciseId: 'squat', sets: 3, reps: { min: 5, max: 5 } }] }] });
    const router = renderRouter(APP, { initialUrl: '/program-document' });
    await router;
    await settle();
    expect(screen.getByText(t('programDocument.replaces'))).toBeOnTheScreen();
    await press(t('programDocument.chooseFile'));
    await press(t('programDocument.confirm'));
    expect(programPuts()[0][1]).toEqual({ body: AS_READ });
    expect(router.getPathname()).toBe('/train');
  });
});
