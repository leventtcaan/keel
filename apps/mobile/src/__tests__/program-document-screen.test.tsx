/**
 * A program read from a PDF or a photo (K-1283, ADR-099 #1, #4-#5): from #ob-own's "From a PDF or a photo" and from Edit
 * program, the user picks a file or a screenshot; it is read on this phone (the local module is faked here as the words it
 * gives); each move's name is checked (taken, picked, made their own or left out), every line not read is shown as written,
 * then the days are corrected in the program editor and only "Use this program" sends anything (PUT /v1/program). Routes
 * are rendered from the real src/app folder; the services are faked.
 */
import * as path from 'node:path';

import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { PickedDocument } from '@/import/documentFile';
import { createTrainingCache, type Move } from '@/train/trainData';
import type { KeyValue } from '@/units/preference';

import { LIST } from './support/documentWords';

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
/** The document picked and read: the moves to check. */
async function toMoves() {
  const router = await toDocument();
  await press(t('programDocument.chooseFile'));
  return router;
}
const programPuts = () => mockApi.PUT.mock.calls.filter(([route]) => route === '/v1/program');
const LOWER_AND_UPPER: Schemas['OwnProgram'] = {
  days: [
    {
      name: 'Day 1 - Upper',
      exercises: [
        { exerciseId: 'bench_press', sets: 4, reps: { min: 6, max: 8 } },
        { exerciseId: 'barbell_row', sets: 3, reps: { min: 8, max: 8 } },
      ],
    },
    {
      name: 'Day 2 - Lower',
      exercises: [
        { exerciseId: 'squat', sets: 5, reps: { min: 5, max: 5 } },
        { exerciseId: 'romanian_deadlift', sets: 3, reps: { min: 8, max: 10 } },
      ],
    },
  ],
};

describe('the way in', () => {
  test('#ob-own offers it beside the import and typing it in; what happens to the file is said before one is picked', async () => {
    const router = await toDocument();
    expect(router.getPathname()).toBe('/onboarding/program-document');
    expect(screen.getByText(t('programDocument.privacy'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('programDocument.chooseFile') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('programDocument.choosePhoto') })).toBeOnTheScreen();
    expect(mockPickDocument).not.toHaveBeenCalled();
  });

  test('a screenshot or a photo is picked from the photo library, a PDF or an image from Files', async () => {
    await toDocument();
    await press(t('programDocument.choosePhoto'));
    expect(mockPickDocument).toHaveBeenLastCalledWith('photo');
    await press(t('onboarding.programImport.chooseAnother'));
    expect(mockPickDocument).toHaveBeenLastCalledWith('file');
  });
});

describe('the moves read', () => {
  test('how much was read; each name with what it was read as, the sure ones taken; nothing sent yet', async () => {
    await toMoves();
    expect(screen.getByText(t('programDocument.summary', { days: 2, moves: 5 }))).toBeOnTheScreen();
    expect(screen.getByText('Bench press')).toBeOnTheScreen();
    expect(screen.getAllByText(t('import.matched', { move: t('exercises.bench_press.name') })).length).toBeGreaterThan(0);
    expect(screen.getByText('Face pull')).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.programImport.unmatched'))).toBeOnTheScreen();
    // What effort was read is said, and what becomes of it.
    expect(screen.getByText(t('programDocument.effortNote'))).toBeOnTheScreen();
    expect(mockApi.PUT).not.toHaveBeenCalled();
    expect(mockApi.POST).not.toHaveBeenCalled();
  });

  test('the names still to be picked come first, before those taken', async () => {
    await toMoves();
    const names = screen.getAllByText(/^(Bench press|Barbell row|Face pull|Squat|Romanian deadlift)$/).map((node) => node.props.children);
    expect(names[0]).toBe('Face pull');
  });

  test('a line not read is shown as written, under its heading, never guessed into a move', async () => {
    await toMoves();
    expect(screen.getByText(t('programDocument.unreadTitle'))).toBeOnTheScreen();
    expect(screen.getByText('Rest 2-3 min between sets')).toBeOnTheScreen();
  });

  test('the next step waits until every name is a move or left out', async () => {
    await toMoves();
    expect(screen.getByRole('button', { name: t('programDocument.next') })).toBeDisabled();
    expect(screen.getByText(t('programDocument.waiting'))).toBeOnTheScreen();
    await press(t('onboarding.programImport.leaveOutLabel', { name: 'Face pull' }));
    expect(screen.getByRole('button', { name: t('programDocument.next') })).toBeEnabled();
  });
});

describe('the days corrected, then used', () => {
  async function toEditor() {
    const router = await toMoves();
    await press(t('onboarding.programImport.leaveOutLabel', { name: 'Face pull' }));
    await press(t('programDocument.next'));
    return router;
  }

  test('the program editor opens on the days as read: the first day by its heading', async () => {
    await toEditor();
    expect(screen.getByText(t('programDocument.editTitle'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('programEditor.dayName'))).toHaveProp('value', 'Day 1 - Upper');
    expect(mockApi.PUT).not.toHaveBeenCalled();
  });

  test('back to the moves keeps the choices made', async () => {
    await toEditor();
    await press(t('programDocument.backToMoves'));
    expect(screen.queryByText('Face pull')).toBeNull();
    expect(screen.getByRole('button', { name: t('programDocument.next') })).toBeEnabled();
  });

  test('"Use this program" sends the program as read and corrected, once; the walk goes on to its review', async () => {
    const router = await toEditor();
    await press(t('programDocument.confirm'));
    expect(programPuts()).toHaveLength(1);
    expect(programPuts()[0][1]).toEqual({ body: LOWER_AND_UPPER });
    expect(router.getPathname()).toBe('/onboarding/review');
  });
});

describe('what the phone could not do', () => {
  test.each([
    ['unavailable' as const, 'programDocument.unavailable'],
    ['unreadable' as const, 'programDocument.unreadable'],
  ])('%s: said, and another can be picked', async (answer, key) => {
    mockPicked = answer;
    await toMoves();
    expect(screen.getByText(t(key))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('onboarding.programImport.chooseAnother') })).toBeEnabled();
  });

  test('a document with no move in it: said, and typing it in offered', async () => {
    mockPicked = { pages: [{ width: 600, height: 800, words: [{ text: 'Groceries', x: 40, y: 40, width: 70, height: 17.6 }] }] };
    const router = await toMoves();
    expect(screen.getByText(t('programDocument.nothing'))).toBeOnTheScreen();
    await press(t('onboarding.own.type.title'));
    expect(router.getPathname()).toBe('/onboarding/program-type');
  });

  test('nothing picked: nothing changes', async () => {
    mockPicked = null;
    await toMoves();
    expect(screen.getByText(t('programDocument.intro'))).toBeOnTheScreen();
    expect(screen.queryByText(t('programDocument.unreadable'))).toBeNull();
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
    await press(t('onboarding.programImport.leaveOutLabel', { name: 'Face pull' }));
    await press(t('programDocument.next'));
    await press(t('programDocument.confirm'));
    expect(programPuts()).toHaveLength(1);
    expect(programPuts()[0][1]).toEqual({ body: LOWER_AND_UPPER });
    expect(router.getPathname()).toBe('/train');
  });
});
