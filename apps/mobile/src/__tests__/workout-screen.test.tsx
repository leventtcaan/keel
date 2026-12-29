/**
 * The session (K-405, prototype 2.4, B §6.5): the day's moves, the move under way with its rows — the server's next
 * target faint, last time beside it — and one tap logs the set as suggested, with the RIR picked (0, 1, 2+). A rest
 * timer after each set (G1 K-49: 2-3 min). Finishing asks whether each move's form was clean (G6 K-31). Everything goes
 * through the phone's queue (K-304), so it all works offline.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, Keyboard, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import WorkoutScreen from '@/app/workout';
import type { RestChoice } from '@/train/restBand';
import { NoAnswer, type Outbound, createSyncQueue, recordClientId } from '@/sync/queue';
import { type LocalRecord, openRecordStore } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';
import { workoutParams } from '@/train/params';
import type { SessionExtras } from '@/train/sessionExtras';
import { createSetEdits } from '@/train/setEdits';
import { type Move, type TrainData, ownMove } from '@/train/trainData';
import { formatLoad } from '@/units/units';

import { SessionHeader } from '@/train/SessionHeader';
import { haptics } from '@/train/haptics';
import { countElements } from './support/elementCount';
import { nodeSqlite } from './support/nodeSqlite';
import { WithSaved } from './support/saved';
import { answerAlert } from './support/systemChoices';

type Schemas = components['schemas'];

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: { day?: string; empty?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (...args: unknown[]) => mockPush(...args), replace: (...args: unknown[]) => mockReplace(...args) },
  useRouter: () => ({ back: mockBack }),
  useLocalSearchParams: () => mockParams,
  // Focused while mounted; mockBlur leaves the screen as a pushed one would (its cleanup).
  useFocusEffect: (effect: () => (() => void) | void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(() => {
      const cleanup = effect();
      mockBlur = cleanup ?? null;
      return cleanup;
    }, [effect]);
  },
}));
let mockBlur: (() => void) | null = null;
// The status bar: the session sets none of its own (K-1510); the app's theme holds it as on every screen.
const mockStatusBar = jest.fn();
const mockStatusBars = { mounted: 0 };
jest.mock('expo-status-bar', () => ({
  StatusBar: (props: { style?: string }) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockStatusBar(props);
    useEffect(() => {
      mockStatusBars.mounted += 1;
      return () => {
        mockStatusBars.mounted -= 1;
      };
    }, []);
    return null;
  },
}));

const EXERCISES = [
  { id: 'bench_press', load: 'EXTERNAL', unilateral: false },
  { id: 'one_arm_dumbbell_row', load: 'EXTERNAL', unilateral: true },
] as Schemas['Exercise'][];
const DAY: Schemas['ProgramDay'] = {
  id: 'day-a',
  nameKey: 'programDays.upper_a.name',
  weekday: 'MONDAY',
  exercises: [
    { exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 62.5, nextReps: 6 },
    { exerciseId: 'one_arm_dumbbell_row', baseSets: 2, sets: 2, reps: { min: 8, max: 12 }, targetRir: 1 },
  ],
};
const PROGRAM: Schemas['Program'] = { id: 'p', source: 'GENERATED', days: [DAY] };

let seq = 0;
const record = (kind: string, clientId: string, body: unknown, parentClientId: string | null = null): LocalRecord => ({
  seq: ++seq,
  clientId,
  kind,
  parentClientId,
  body,
  state: 'SYNCED',
  serverId: null,
  serverBody: null,
  errorCode: null,
});
const lastWeek = () => [
  record('workout', 'w0', { clientId: 'w0', startedAt: '2026-09-21T17:00:00Z', programDayId: 'day-a' }),
  record('set', 's0', { clientId: 's0', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 57.5, reps: 8 }, 'w0'),
  record('finish', 'f0', { endedAt: '2026-09-21T18:00:00Z' }, 'w0'),
];

let mockRecords: LocalRecord[] = [];
let mockData: TrainData;
let mockOwn: Move[] = [];
/** The phone's store as the queue writes it: the record kept, pending. */
const keep = async (outbound: Outbound) => {
  const clientId = outbound.kind === 'finish' ? outbound.clientId : outbound.body.clientId;
  const parent = outbound.kind === 'set' || outbound.kind === 'finish' ? outbound.workoutClientId : null;
  // As the queue does: a clientId already saved is not saved twice (false), the first copy stays.
  if (mockRecords.some((r) => r.clientId === clientId)) return false;
  mockRecords =[...mockRecords, { ...record(outbound.kind, clientId, outbound.body, parent), state: 'PENDING' }];
  return true;
};
const mockRecord = jest.fn(keep);
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
let mockRestChoice: RestChoice = { mode: 'RECOMMENDED', custom: { COMPOUND: 120, ISOLATION: 120 } };
let mockRestSound = false;
let mockRestSoundOffer = false;
let mockPause: { workout: string; pause: { pausedAt: number | null; pausedMs: number } } | null = null;
let mockExtras: { session: string; extras: SessionExtras } | null = null;
let mockSkips: { workout: string; skips: Record<string, unknown> } | null = null;
let mockSwaps: { workout: string; swaps: Record<string, string> } | null = null;
let mockLeft: { workout: string; left: string[] } | null = null;
// The planned moves put behind and the moves found taken, kept beside the swaps (Taken, ADR-090 Ek 2).
let mockMore: { workout: string; behind: string[]; taken: string[] } | null = null;
let mockEditFails: Error | null = null;
const mockWorkoutRecords = jest.fn(async () => mockRecords);
let mockSave: (body: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
const mockPOST = jest.fn(async (_path: string, init: { body: unknown }) => mockSave(init.body));
let mockDelete: () => Promise<{ response: Response }> = async () => ({ response: new Response(null, { status: 204 }) });
const mockDELETE = jest.fn(async (_path: string, _init: unknown) => mockDelete());
// PATCH /v1/program (K-1382 "Add to every <day>"): the program as the server answers it, the day with the move added.
let mockPatch: (body: Schemas['ProgramEdit']) => Promise<{ data?: unknown; response: Response }> = async () => ({ response: new Response(null, { status: 500 }) });
const mockPATCH = jest.fn(async (_path: string, init: { body: Schemas['ProgramEdit'] }) => mockPatch(init.body));
let mockAsked: string[] = [];
const mockPUT = jest.fn(async (_path: string, init: { params: { path: { exerciseId: string } }; body: { muscles: string[] } }) => ({
  data: { ...mockOwn.find((m) => m.id === init.params.path.exerciseId), clientId: 'c1', muscles: init.body.muscles },
  response: new Response(null, { status: 200 }),
}));
const mockServices = {
  api: { POST: mockPOST, DELETE: mockDELETE, PATCH: mockPATCH, PUT: mockPUT },
  // K-1384: the own moves already asked where they are felt.
  musclesAsked: { read: jest.fn(async () => mockAsked), mark: jest.fn(async (id: string) => void mockAsked.push(id)) },
  // A set of the session corrected or taken back on the phone (K-972): the store as the phone's.
  // A set corrected or deleted (K-972): the phone's records as setEdits leaves them (its own tests run the real store
  // and queue); `mockEditFails` makes the next change fail as given.
  workoutEdits: {
    change: jest.fn(async (clientId: string, next: unknown) => {
      if (mockEditFails !== null) throw mockEditFails;
      const old = mockRecords.find((r) => r.clientId === clientId) ?? null;
      mockRecords = next === null ? mockRecords.filter((r) => r.clientId !== clientId) : mockRecords.map((r) => (r.clientId === clientId ? { ...r, body: next } : r));
      return old;
    }),
    // A record taken back while it was never sent (K-973: the cardio), as setEdits does it.
    forgetUnsent: jest.fn(async (clientId: string) => {
      const found = mockRecords.find((r) => r.clientId === clientId);
      if (found === undefined || found.state !== 'PENDING' || found.attempted === true) return false;
      mockRecords = mockRecords.filter((r) => r.clientId !== clientId);
      return true;
    }),
    discard: jest.fn(async (workoutClientId: string) => {
      if (mockEditFails !== null) throw mockEditFails;
      mockRecords = mockRecords.filter((r) => r.clientId !== workoutClientId && r.parentClientId !== workoutClientId);
    }),
    restore: jest.fn(async (gone: LocalRecord) => {
      if (mockEditFails !== null) throw mockEditFails;
      mockRecords = [...mockRecords, { ...gone, clientId: `back-${gone.clientId}`, body: { ...(gone.body as object), clientId: `back-${gone.clientId}` } }].sort((x, y) => x.seq - y.seq);
    }),
  },
  training: { read: async () => mockData, own: async () => mockOwn, saved: jest.fn(async () => {}) },
  workoutRecords: () => mockWorkoutRecords(),
  queue: { record: (outbound: Outbound) => mockRecord(outbound) },
  report: jest.fn(),
  // The rest timer's voice in the background (K-411).
  restSound: { offered: jest.fn(async () => {}), set: jest.fn(async (_on: boolean) => {}), turnOn: jest.fn(async () => ({ granted: true, canAskAgain: false })) },
  // Apple Health (K-1443): off unless a test turns it on.
  health: { available: false, readWorkouts: jest.fn(async (_from: Date, _to: Date): Promise<{ start: Date; end: Date; activityType: number; seconds: number }[]> => []), requestWorkouts: jest.fn(async () => {}) },
  consents: { granted: jest.fn(async (_kind: string) => true) },
  cardioClock: { read: jest.fn(async (_day: string): Promise<{ startedAt: number; minutes: number; kind: undefined; effort: undefined } | null> => null), start: jest.fn(async (_day: string, _run: object, _kind: string) => {}), keep: jest.fn(async () => {}), stop: jest.fn(async () => {}), workoutsAnswer: jest.fn(async (): Promise<'yes' | 'no' | null> => null), answerWorkouts: jest.fn(async (_a: 'yes' | 'no') => {}) },
  restAlert: { start: jest.fn(async (_since: number, _low?: number) => {}), stop: jest.fn(async () => {}) },
  // The rest the timer aims for (K-1214): the recommended band unless a test chooses its own.
  restPreference: { current: () => mockRestChoice, subscribe: () => () => {}, set: jest.fn(async () => {}) },
  // What was skipped in the open session, kept with its workout (K-972).
  sessionSkips: {
    read: jest.fn(async (workout: string) => (mockSkips?.workout === workout ? mockSkips.skips : {})),
    keep: jest.fn(async (workout: string, skips: Record<string, unknown>) => {
      mockSkips = { workout, skips };
    }),
    forget: jest.fn(async () => {
      mockSkips = null;
    }),
  },
  // A session begun marks today trained for the reminders (ADR-120 #2).
  reminders: { sessionBegun: jest.fn(async () => undefined) },
  // The moves swapped in the open session, kept with its workout (K-972).
  sessionSwaps: {
    read: jest.fn(async (workout: string) => (mockSwaps?.workout === workout ? mockSwaps.swaps : {})),
    // The moves swapped away from, kept beside the swaps (K-973).
    readLeft: jest.fn(async (workout: string) => (mockLeft?.workout === workout ? mockLeft.left : [])),
    readBehind: jest.fn(async (workout: string) => (mockMore?.workout === workout ? mockMore.behind : [])),
    readTaken: jest.fn(async (workout: string) => (mockMore?.workout === workout ? mockMore.taken : [])),
    keep: jest.fn(async (workout: string, swaps: Record<string, string>, left: string[] = [], more: { behind?: string[]; taken?: string[] } = {}) => {
      mockSwaps = { workout, swaps };
      mockLeft = { workout, left };
      mockMore = { workout, behind: more.behind ?? [], taken: more.taken ?? [] };
    }),
    forget: jest.fn(async () => {
      mockSwaps = null;
      mockLeft = null;
      mockMore = null;
    }),
  },
  // What was added to the open session, kept from before its first set (K-1591).
  sessionExtras: {
    read: jest.fn(async (session: string) => (mockExtras?.session === session ? mockExtras.extras : jest.requireActual<typeof import('@/train/sessionExtras')>('@/train/sessionExtras').NO_EXTRAS)),
    keep: jest.fn(async (session: string, extras: SessionExtras) => {
      mockExtras = { session, extras };
    }),
    forget: jest.fn(async () => {
      mockExtras = null;
    }),
  },
  // The open session's pause, kept with its workout (K-972).
  sessionPause: {
    read: jest.fn(async (workout: string) => (mockPause?.workout === workout ? mockPause.pause : { pausedAt: null, pausedMs: 0 })),
    keep: jest.fn(async (workout: string, pause: { pausedAt: number | null; pausedMs: number }) => {
      mockPause = { workout, pause };
    }),
    forget: jest.fn(async () => {
      mockPause = null;
    }),
  },
  // Apple Health writing (K-412): the switch decides inside; the screen only says a session finished.
  healthWriting: { workoutFinished: jest.fn(async (_workout: unknown) => {}) },
};
// The screen kept awake during a rest with the sound on (K-1449).
const mockTone = { play: jest.fn(async (_kind: string) => {}), inApp: jest.fn(() => true) };
jest.mock('@/train/restTone', () => ({ restTone: { play: (kind: string) => mockTone.play(kind), inApp: () => mockTone.inApp() } }));
const mockAwake = { activate: jest.fn(async (_tag?: string) => {}), deactivate: jest.fn(async (_tag?: string) => {}) };
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: (tag?: string) => mockAwake.activate(tag),
  deactivateKeepAwake: (tag?: string) => mockAwake.deactivate(tag),
}));
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => mockUnits,
  useRestChoice: () => mockRestChoice,
  useRestSound: () => mockRestSound,
  useRestSoundOffer: () => mockRestSoundOffer,
}));
// The session on the lock screen (K-1390): the native side is the port's; the screen is checked by what it tells the port.
type MockLive = { phase: string; move: string; detail: string; count: string; then: string; since: number; endsAt: number; canDone: boolean; canRest: boolean; doneKey: string };
const mockLive = {
  show: jest.fn((_props: MockLive) => {}),
  stop: jest.fn(() => {}),
  // The lock screen's buttons (K-1441): the handler the screen gives, to press as the system would.
  handler: null as ((action: 'done' | 'skip' | 'more', key?: string) => void) | null,
};
jest.mock('@/train/liveSession', () => ({
  liveSession: {
    show: (props: MockLive) => mockLive.show(props),
    stop: () => mockLive.stop(),
    onAction: (handler: (action: 'done' | 'skip' | 'more', key?: string) => void) => {
      mockLive.handler = handler;
      return () => {
        mockLive.handler = null;
      };
    },
  },
}));
const lastLive = () => mockLive.show.mock.calls[mockLive.show.mock.calls.length - 1]?.[0];

function reset() {
  jest.clearAllMocks();
  mockParams = {};
  mockUnits = 'METRIC';
  mockWorkoutRecords.mockImplementation(async () => mockRecords);
  mockRecord.mockImplementation(keep);
  mockPause = null;
  mockRestChoice = { mode: 'RECOMMENDED', custom: { COMPOUND: 120, ISOLATION: 120 } };
  mockRestSound = false;
  mockRestSoundOffer = false;
  mockSkips = null;
  mockExtras = null;
  mockSwaps = null;
  mockMore = null;
  mockLeft = null;
  mockEditFails = null;
  mockDelete = async () => ({ response: new Response(null, { status: 204 }) });
  mockData = { program: { state: 'ready', value: PROGRAM }, exercises: { state: 'ready', value: EXERCISES }, kept: false };
  mockOwn = [];
  mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
}
beforeEach(reset);
// Finishing early with moves left asks once with the system alert (Evre 7 C2); the tests that finish answer it with Finish unless they test the question.
beforeEach(() => {
  answerAlert('confirm');
});

const show = () =>
  render(
    <ThemeProvider>
      <WorkoutScreen />
    </ThemeProvider>,
  );

// The screen's first render loads and compiles what it draws: ~2 s locally with two workers and no cache, past Jest's 5 s
// on CI's runner (three runs, 4 Oct). Paid once here, under its own budget, so no test carries it; each test still has 5 s.
const COLD_START_MS = 30_000;
beforeAll(async () => {
  reset();
  await (await show()).unmount();
}, COLD_START_MS);
const sets = () => mockRecord.mock.calls.map(([outbound]) => outbound).filter((o) => o.kind === 'set');
/**
 * End, then "Finish and save" (K-972: End offers three ways out; a session with nothing kept closes at once, with no
 * choice to make).
 */
/** End, with sets left: its one sheet (K1, K-1585: Finish and save on it is the finish, there is no second sheet). */
const openEnd = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.endLabel') }));
const saveFromEnd = async () => fireEvent.press(within(await screen.findByTestId('end-sheet')).getByRole('button', { name: new RegExp(`^${t('workout.ending.finish')}`) }));
const endAndFinish = async () => {
  await fireEvent.press(await screen.findByRole('button', { name: t('workout.endLabel') }));
  const finish = screen.queryByRole('button', { name: new RegExp(`^${t('workout.ending.finish')}`) });
  if (finish !== null) await fireEvent.press(finish);
};
/** A move picked by its dot (K-971: the moves are dots, each said by its name and status). */
const pickMove = async (name: string) =>
  fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `) }));

/** The test ids given, in the order they stand on the page. */
const order = (...ids: string[]) => {
  const drawn = JSON.stringify(screen.toJSON());
  const at = (id: string) => drawn.indexOf(`"testID":"${id}"`);
  for (const id of ids) expect([id, at(id)]).not.toEqual([id, -1]);
  return [...ids].sort((a, b) => at(a) - at(b));
};

/** The move's More sheet (K-1207; ADR-070 Ek 2 #1, K-1047): everything the set screen leaves off the page during a set is a row in it, and a row closes it. */
const openMore = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.more') }));
/**
 * A screen reader reaches an element when it is accessible itself (a Text is, unless it says not) and nothing above it hides it: a label or a
 * hint on a plain View is not read (K-1207 review). Returns the element's own words.
 */
const reached = (element: { props: Record<string, unknown>; parent: unknown }) => {
  let node = element as { props: Record<string, unknown>; parent: unknown } | null;
  expect(element.props.accessible).not.toBe(false);
  while (node !== null && node !== undefined) {
    expect(node.props.accessibilityElementsHidden).not.toBe(true);
    expect(node.props.importantForAccessibility).not.toBe('no-hide-descendants');
    node = node.parent as typeof node;
  }
  return element;
};
/** What is said about the set under way: the move's name (a header) carries "Set 2 of 3, 6-10 reps". */
const setSaid = () => String(reached(within(screen.getByTestId('move-head')).getByRole('header')).props.accessibilityLabel);
/** The aim for reps left: the hint of the row's own name, "Reps left in the tank" (ADR-094 Ek 2). */
const aimSaid = () => String(reached(within(screen.getByTestId('rir-row')).getByText(t('workout.rir.title'))).props.accessibilityHint);
/** After a set the rest has the screen (K-1207): Ready gives the set card back. Waits for either, taps Ready if it is the one there. */
const toSet = async (name: string) => {
  const found = await waitFor(() => {
    const ready = screen.queryByRole('button', { name: /ready for set/ });
    const log = screen.queryByLabelText(name);
    if (ready === null && log === null) throw new Error(`neither Ready nor ${name}`);
    return { ready, log };
  });
  if (found.ready !== null) await fireEvent.press(found.ready);
  return screen.findByLabelText(name);
};
/** The set card back after a rest (K-1207): Ready when the rest is up, nothing to do when it is not. */
const backToCard = async () => {
  await waitFor(() => {
    if (screen.queryByRole('button', { name: /ready for set/ }) === null && screen.queryByTestId('active-set') === null && screen.queryByTestId('done-summary') === null)
      throw new Error('no Ready, no card');
  });
  const ready = screen.queryByRole('button', { name: /ready for set/ });
  if (ready !== null) await fireEvent.press(ready);
};
/** The sets done, opened (K-1207: they are one line until a tap). */
const openDone = async () => {
  const line = screen.queryByTestId('done-summary');
  if (line !== null && line.props.accessibilityState?.expanded !== true) await fireEvent.press(line);
};
/** How many moves have a set done: the dots say it, each with its own status (a move started reads "Set 2 of 3" or "All sets done"). */
const startedCount = () =>
  within(screen.getByTestId('move-dots'))
    .getAllByRole('button')
    .filter((b) => /, (Set \d+ of \d+|All sets done)$/.test(String(b.props.accessibilityLabel))).length;
/** How many moves the dots show: the session's whole progress picture (K-1207 took "x of y exercises" off the page). */
const dotCount = () => within(screen.getByTestId('move-dots')).getAllByRole('button').length;
/** The sheet closed by its dim, as a tap outside it does. */
const closeMore = async () => fireEvent.press(await screen.findByRole('button', { name: t('modal.dismiss') }));
/** What the open More sheet says above its rows, with the weight under way (the plates a side). */
const sheetInfo = async () => {
  await openMore();
  const info = within(screen.getByTestId('more-sheet'));
  return { info, close: closeMore };
};
const more = async (row: string) => {
  await openMore();
  await fireEvent.press(screen.getByRole('button', { name: row }));
};
/** The shared Stepper's own words for its buttons (ADR-070 Ek 2 #5), where the screen's "Less weight" / "More reps" were. */
const stepName = (which: 'moreLoad' | 'lessLoad' | 'moreReps' | 'lessReps') =>
  t(which.startsWith('more') ? 'stepper.increase' : 'stepper.decrease', {
    label: which.endsWith('Load') ? t('workout.loadLabel', { unit: t(mockUnits === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit') }) : t('workout.repsLabel'),
  });

/** One step of the set under way: its box opened, then the number pad's minus or plus (K1, K-1585: they stood under the box before). */
const step = async (which: Parameters<typeof stepName>[0]) => {
  await openBox(which.endsWith('Load') ? 'load' : 'reps');
  await fireEvent.press(within(screen.getByTestId('keypad')).getByRole('button', { name: stepName(which) }));
};
const openBox = async (field: 'load' | 'reps') => {
  const unit = t(mockUnits === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit');
  await fireEvent(screen.getByLabelText(field === 'load' ? t('workout.loadLabel', { unit }) : t('workout.repsLabel')), 'focus');
};

// K-971 (ADR-075 #1): one set under way, filled with the suggestion; the rows of sets to do and the phone's last-time
// column are gone (the server's target line has its own tests below). Last time's sets still fill the suggestion
// (workout.test.ts).
test("the day's moves, and the move under way filled with the server's next target", async () => {
  await show();
  // K-1207: the day's name is no longer under the clock; the screen is the move under way.
  expect(await screen.findByLabelText('Log set 1')).toBeTruthy();
  expect(screen.queryByText('Upper A')).toBeNull();
  expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
  // K-971: the moves are dots, each said with its status.
  expect(screen.getByLabelText(t('workout.dot', { name: 'Bench press', status: '3 sets' }))).toBeTruthy(); // before any set
  expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
  expect(screen.getByLabelText('Reps').props.value).toBe('6');
  // K-1207: the aim for reps left is said to a screen reader on the row, not written on the card.
  // K1 (K-1585, ADR-286): asked on the last two sets of a compound move, so it is the second set's of three.
  expect(screen.queryByTestId('rir-row')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  await toSet('Log set 2');
  expect(aimSaid()).toBe(t('workout.targetRir', { max: 1 }));
  expect(screen.queryByText(t('workout.targetRir', { max: 1 }))).toBeNull();
});

// K1 (K-1238; 9b, ADR-094 Ek 2 #1, Levent chose "it goes empty"): reps left is not picked for the person, so one tap logs the set without it.
test('one tap logs the set as suggested, with no reps left nobody picked, under the workout; then the rest timer runs', async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  expect(sets()).toEqual([
    {
      kind: 'set',
      workoutClientId: 'w1',
      body: { clientId: expect.any(String), exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, side: 'BOTH' },
    },
  ]);
  // K1 (K-1207): the rest has the screen; the set card is back with Ready, as Log set 2.
  expect(within(await screen.findByTestId('rest')).getByText('2:00')).toBeTruthy(); // counts down from the band's low end
  // K1 (K-1585, ADR-288 §3): was "the rest has the screen": the next set can be logged while it runs.
  expect(screen.getByLabelText('Log set 2')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /ready for set 2/ }));
  expect(await screen.findByLabelText('Log set 2')).toBeTruthy();
  // The set's number is the button's and the card's spoken name; no "Set 2 of 3" line is written on the page.
  expect(setSaid()).toContain('Set 2 of 3');
  expect(screen.queryByText('Set 2 of 3')).toBeNull();
});

test("the move under way opens its screen: setup, tips, muscles (K-418)", async () => {
  await show();
  await more(t('demo.openLabel', { exercise: 'Bench press' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise', params: { exercise: 'bench_press' } });
});

test('the move under way opens its history and records (K-415)', async () => {
  await show();
  await more('Bench press: history');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise-history', params: { exercise: 'bench_press' } });
});

test('what is typed and the RIR picked are what is logged; 2+ is logged as 2 (ADR-075 #2)', async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  await toSet('Log set 2'); // K1 (K-1585): the first set of three that asks
  await fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '60');
  await fireEvent.changeText(screen.getByLabelText('Reps'), '5');
  await fireEvent.press(screen.getByText('2+'));
  await fireEvent.press(screen.getByLabelText('Log set 2'));
  expect(sets()[1].body).toMatchObject({ loadKg: 60, reps: 5, rir: 2 });
});

test('a note goes with the set it was written for, and the next set starts without one (K-422)', async () => {
  await show();
  expect(screen.queryByLabelText('Note on this set')).toBeNull(); // closed: one tap stays one tap
  await more(t('workout.note.add'));
  await fireEvent.changeText(screen.getByLabelText('Note on this set'), 'Left shoulder pinched');
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  expect(sets()[0].body).toMatchObject({ note: 'Left shoulder pinched' });
  await fireEvent.press(await toSet('Log set 2'));
  expect(sets()[1].body).not.toHaveProperty('note');
});

// K1 (K-1585): the note was asked on a second sheet before the finish; it is on the workout's end now (workout-end-screen, "the session's note").
test('the finish asks for no note: it is written on the end screen (K-422)', async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  await openEnd();
  expect(within(screen.getByTestId('end-sheet')).queryByRole('button', { name: t('workout.note.sessionAdd') })).toBeNull();
  await saveFromEnd();
  const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
  expect(finish?.kind === 'finish' && finish.body).not.toHaveProperty('note');
});

test('a set the server would refuse is not logged, and the screen says what to check', async () => {
  await show();
  await fireEvent.changeText(await screen.findByLabelText('Reps'), '0');
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  expect(sets()).toEqual([]);
  expect(screen.getByText('Check the weight and the reps.')).toBeTruthy();
});

test('another move can be picked; a one-sided move is logged side by side', async () => {
  await show();
  await pickMove('One-arm dumbbell row');
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '20');
  await fireEvent.changeText(screen.getByLabelText('Reps'), '12');
  await fireEvent.press(screen.getByLabelText('Log set 1 · left'));
  expect(sets()[0].body).toMatchObject({ exerciseId: 'one_arm_dumbbell_row', side: 'LEFT', loadKg: 20, reps: 12 });
  expect(await toSet('Log set 1 · right')).toBeTruthy();
});

test("finishing asks about each move's form; a move marked not clean is sent, and the summary opens", async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  await openEnd();
  // K1 (K-1445): was a "How was your form?" heading with two chips per move; one line per move now.
  await fireEvent.press(screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` }));
  await saveFromEnd();
  const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
  expect(finish).toMatchObject({ kind: 'finish', workoutClientId: 'w1', body: { uncleanExerciseIds: ['bench_press'] } });
  // The summary of what was done takes the session's place (K-406).
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/workout-end', params: { workout: 'w1' } });
});

test('offline, the screen says the sets are kept on the phone', async () => {
  mockData = { ...mockData, kept: true };
  await show();
  expect(await screen.findByText("You're offline. Everything you log is saved on the phone and sent later.")).toBeTruthy();
});

test('a workout opened from a day is kept on the phone only once its first set is logged — workout first, then the set', async () => {
  mockRecords = lastWeek();
  mockParams = { day: 'day-a' };
  await show();
  expect(await screen.findByLabelText('Log set 1')).toBeTruthy();
  expect(mockRecord).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  const [workout, set] = mockRecord.mock.calls.map(([o]) => o);
  expect(workout).toEqual({ kind: 'workout', body: { clientId: expect.any(String), startedAt: expect.any(String), programDayId: 'day-a' } });
  expect(set).toMatchObject({ kind: 'set', workoutClientId: workout.kind === 'workout' ? workout.body.clientId : '' });
  expect(await toSet('Log set 2')).toBeTruthy();
});

test('finishing before any set closes the screen and sends nothing: an empty workout is no session', async () => {
  mockRecords = lastWeek();
  mockParams = { day: 'day-a' };
  await show();
  await endAndFinish();
  expect(mockRecord).not.toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalled();
});

// K-971 (ADR-075 #1, C4): the done move stays with Next, which brings up the next move with sets left.
test('when the move picked is done, Next brings up the next move with sets left', async () => {
  await show();
  await pickMove('Bench press'); // its dot, picked by the user
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  await fireEvent.press(await toSet('Log set 2'));
  await fireEvent.press(await toSet('Log set 3'));
  await fireEvent.press(await screen.findByRole('button', { name: t('workout.next', { name: 'One-arm dumbbell row' }) }));
  expect(await toSet('Log set 1 · left')).toBeTruthy();
});

test('a set that cannot be saved says so; trying again keeps the one workout already started, not a second', async () => {
  mockRecords = lastWeek();
  mockParams = { day: 'day-a' };
  let failSet = true;
  mockRecord.mockImplementation(async (outbound: Outbound) => {
    if (outbound.kind === 'set' && failSet) {
      failSet = false;
      throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
    }
    return keep(outbound);
  });
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  expect(await screen.findByText("That set couldn't be saved on the phone. Try again.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Log set 1'));
  const kinds = mockRecord.mock.calls.map(([o]) => o.kind);
  expect(kinds.filter((k) => k === 'workout')).toHaveLength(1);
  expect(await toSet('Log set 2')).toBeTruthy();
});

test('a set saved but not read back is not called unsaved: no message, and no second set on the next tap', async () => {
  await show();
  mockWorkoutRecords.mockImplementationOnce(async () => {
    throw Object.assign(new Error('read'), { name: 'ReadFailed' });
  });
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  expect(screen.queryByText("That set couldn't be saved on the phone. Try again.")).toBeNull();
  expect(mockRecord.mock.calls.filter(([o]) => o.kind === 'set')).toHaveLength(1);
});

test('a workout whose day is gone from the program (made again) can still be finished, and says why there is nothing to log', async () => {
  mockRecords = [record('workout', 'w9', { clientId: 'w9', startedAt: '2026-09-28T17:00:00Z', programDayId: 'gone' })];
  await show();
  expect(await screen.findByText("This workout's day is no longer in your program. Finish it to start a new one.")).toBeTruthy();
  await fireEvent.press(screen.getByText('Finish workout'));
  expect(mockRecord.mock.calls.map(([o]) => o)).toEqual([expect.objectContaining({ kind: 'finish', workoutClientId: 'w9' })]);
  expect(mockBack).toHaveBeenCalled();
});

test('a finish that cannot be saved says so where the user is, and the screen stays', async () => {
  mockRecord.mockImplementation(async () => {
    throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
  });
  await show(); // the open workout has no set yet: finishing asks nothing
  await endAndFinish();
  expect(await screen.findByText("The workout couldn't be finished on the phone. Try again.")).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});

test('two quick taps log one set and one workout', async () => {
  mockRecords = lastWeek();
  mockParams = { day: 'day-a' };
  await show();
  // The first save is still on its way when the second tap lands.
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  mockRecord.mockImplementationOnce(async (outbound: Outbound) => {
    await gate;
    return keep(outbound);
  });
  const log = await screen.findByLabelText('Log set 1');
  await fireEvent.press(log);
  await fireEvent.press(log);
  release();
  expect(await toSet('Log set 2')).toBeTruthy();
  const kinds = mockRecord.mock.calls.map(([o]) => o.kind);
  expect(kinds).toEqual(['workout', 'set']);
});

test("in lb, an untouched suggestion logs the server's kg; a typed one, what was typed", async () => {
  mockUnits = 'IMPERIAL';
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  expect(sets()[0].body).toMatchObject({ loadKg: 62.5 });
  await backToCard();
  await fireEvent.changeText(await screen.findByLabelText('Weight (lb)'), '140');
  await fireEvent.press(await toSet('Log set 2'));
  expect(sets()[1].body).toMatchObject({ loadKg: 63.5 });
});

// 9b (ADR-094 Ek 2 › Uygulama #5, the founder chose "on the move's card"): a move's form is asked when its last set is done, on its card, clean
// picked; the finish asks only about a move left before its last set.
describe('the form question at the end of the move', () => {
  const doBench = async () => {
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    return within(await screen.findByTestId('form-check'));
  };

  // K1 (K-1440, ADR-240): was a "How was your form?" box with Clean picked and Not clean beside it. The same answer, one line: clean is
  // what the engine assumes, so the line is "Form wasn't clean", unticked; one tap ticks it.
  test("after the last set one quiet line offers \"Form wasn't clean\", unticked; not before it", async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('form-check')).toBeNull();
    await doBench();
    const line = screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` });
    expect(line).not.toBeChecked();
    expect(screen.queryByText(t('workout.form.title'))).toBeNull(); // no question waits
    // The way on is the dock's, as before: Next.
    expect(within(screen.getByTestId('dock')).getByRole('button', { name: /^Next: / })).toBeOnTheScreen();
  });

  test('not clean on the card is sent with the finish, and the finish does not ask about that move again', async () => {
    await show();
    await doBench();
    await fireEvent.press(screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` }));
    expect(screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` })).toBeChecked();
    await openEnd();
    const sheet = within(await screen.findByTestId('end-sheet'));
    expect(sheet.queryByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` })).toBeNull(); // the card's answer stands
    expect(sheet.queryByText(t('workout.form.title'))).toBeNull();
    await saveFromEnd();
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    expect(finish).toMatchObject({ body: { uncleanExerciseIds: ['bench_press'] } });
  });
});

test('a move marked not clean and then clean again is sent as clean', async () => {
  await show();
  await fireEvent.press(await screen.findByLabelText('Log set 1'));
  await openEnd();
  await fireEvent.press(screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` }));
  await fireEvent.press(screen.getByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` })); // the same tap takes it back
  await saveFromEnd();
  const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
  expect(finish).toMatchObject({ body: { uncleanExerciseIds: [] } });
});

describe("warm-ups (K-417, G1 K-17): three before the day's first move, one before the others; easy, no RIR", () => {
  const GYM = { barKg: 20, platesKg: [20, 10, 5, 2.5, 1.25], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} };
  const BARBELL = EXERCISES.map((m) => ({ ...m, equipment: m.id === 'bench_press' ? 'BARBELL' : 'DUMBBELL' })) as Schemas['Exercise'][];
  // K-971 (simulator): folded to one line with its first one-tap log, so the set under way is in the first view.
  const openWarmups = async () => fireEvent.press(await screen.findByRole('button', { expanded: false, name: new RegExp(`^${t('workout.warmup.title')}, `) }));

  test('folded to one line until opened: its count and its next log; one logged, it stays open', async () => {
    await show();
    expect(await screen.findByText('Warm-up')).toBeTruthy();
    expect(screen.getByText(t('workout.sets', { count: 3 }))).toBeTruthy();
    expect(screen.queryByText('32.5 kg × 8')).toBeNull();
    expect(screen.getByText('Log warm-up 1')).toBeTruthy();
    await openWarmups();
    expect(screen.getByText('32.5 kg × 8')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { expanded: true, name: new RegExp(`^${t('workout.warmup.title')}, `) }));
    expect(screen.queryByText('32.5 kg × 8')).toBeNull(); // folded by the user, it stays folded
  });

  test('logged from the folded line, the warm-ups open: what was done and what is next', async () => {
    await show();
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    expect(await screen.findByText('32.5 kg × 8')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  test("the day's first move: three, climbing to the work load, each logged with one tap as a warm-up", async () => {
    await show();
    expect(await screen.findByText('Warm-up')).toBeTruthy();
    await openWarmups();
    expect(screen.getByText('32.5 kg × 8')).toBeTruthy();
    expect(screen.getByText('45 kg × 5')).toBeTruthy();
    expect(screen.getByText('52.5 kg × 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Log warm-up 1'));
    expect(sets()).toEqual([
      {
        kind: 'set',
        workoutClientId: 'w1',
        body: { clientId: expect.any(String), exerciseId: 'bench_press', setType: 'WARM_UP', loadKg: 32.5, reps: 8 },
      },
    ]);
    expect(await screen.findByText('Log warm-up 2')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.queryByText(/^Rest/)).toBeNull(); // the rest timer is the work sets'
  });

  test('before the first work set, warm-ups wait on the phone: an empty workout is no session (K-220)', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    await show();
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    expect(await screen.findByText('Log warm-up 2')).toBeTruthy();
    expect(mockRecord).not.toHaveBeenCalled();
    await endAndFinish();
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  test('the first work set keeps the workout, then the warm-ups done before it, then itself', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    await show();
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    await fireEvent.press(await screen.findByText('Log warm-up 2'));
    await fireEvent.press(screen.getByLabelText('Log set 1'));
    expect(await toSet('Log set 2')).toBeTruthy();
    const sent = mockRecord.mock.calls.map(([o]) => o);
    expect(sent.map((o) => (o.kind === 'set' ? o.body.setType : o.kind))).toEqual(['workout', 'WARM_UP', 'WARM_UP', 'WORKING']);
    const workout = sent[0].kind === 'workout' ? sent[0].body.clientId : '';
    expect(sent.slice(1).every((o) => o.kind === 'set' && o.workoutClientId === workout)).toBe(true);
    expect(sent[1].kind === 'set' && sent[1].body).toMatchObject({ loadKg: 32.5, reps: 8 });
  });

  test('waiting warm-ups that fail to save with the first work set are saved once each on the next tap, not twice', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    let warmups = 0;
    mockRecord.mockImplementation(async (outbound: Outbound) => {
      // The phone's store keeps one record per clientId (INSERT OR IGNORE): the same record made twice is one.
      if (outbound.kind !== 'finish' && mockRecords.some((r) => r.clientId === outbound.body.clientId)) return false;
      if (outbound.kind === 'set' && outbound.body.setType === 'WARM_UP' && ++warmups === 2) {
        throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
      }
      return keep(outbound);
    });
    await show();
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    await fireEvent.press(await screen.findByText('Log warm-up 2'));
    await fireEvent.press(screen.getByLabelText('Log set 1'));
    expect(await screen.findByText("That set couldn't be saved on the phone. Try again.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Log set 1'));
    expect(await toSet('Log set 2')).toBeTruthy();
    const kept = mockRecords.filter((r) => r.kind === 'set').map((r) => (r.body as Schemas['NewSet']).setType);
    expect(kept).toEqual(['WORKING', 'WARM_UP', 'WARM_UP', 'WORKING']); // last week's, then today's
    expect(mockRecords.filter((r) => r.kind === 'workout' && r.state === 'PENDING')).toHaveLength(1);
  });

  test('gone once the move has a work set; the next move gets one, both sides of a one-sided move with one tap', async () => {
    mockRecords = [
      ...lastWeek(),
      record('set', 's9', { clientId: 's9', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, side: 'LEFT' }, 'w0'),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
      record('set', 's1', { clientId: 's1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, rir: 1, side: 'BOTH' }, 'w1'),
    ];
    await show();
    expect(await toSet('Log set 2')).toBeTruthy();
    expect(screen.queryByText('Warm-up')).toBeNull();
    await pickMove('One-arm dumbbell row');
    await openWarmups();
    expect(await screen.findByText('12.5 kg × 5')).toBeTruthy();
    expect(screen.queryByText('Log warm-up 2')).toBeNull();
    await fireEvent.press(screen.getByText('Log warm-up 1'));
    expect(sets().map((o) => o.body)).toEqual([
      { clientId: expect.any(String), exerciseId: 'one_arm_dumbbell_row', setType: 'WARM_UP', loadKg: 12.5, reps: 5, side: 'LEFT' },
      { clientId: expect.any(String), exerciseId: 'one_arm_dumbbell_row', setType: 'WARM_UP', loadKg: 12.5, reps: 5, side: 'RIGHT' },
    ]);
  });

  test('a one-sided warm-up whose second side failed to save: said, and the next tap logs only that side, and the words go', async () => {
    mockRecords = [
      ...lastWeek(),
      record('set', 's9', { clientId: 's9', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, side: 'LEFT' }, 'w0'),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
      record('set', 's1', { clientId: 's1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, rir: 1, side: 'BOTH' }, 'w1'),
    ];
    mockRecord.mockImplementation(async (outbound: Outbound) => {
      if (outbound.kind === 'set' && outbound.body.side === 'RIGHT' && mockRecord.mock.calls.length === 2) {
        throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
      }
      return keep(outbound);
    });
    await show();
    await pickMove('One-arm dumbbell row');
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    expect(await screen.findByText("That set couldn't be saved on the phone. Try again.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Log warm-up 1'));
    expect(sets().map((o) => o.body.side)).toEqual(['LEFT', 'RIGHT', 'RIGHT']);
    expect(await screen.findByText('Done')).toBeTruthy();
    expect(screen.queryByText("That set couldn't be saved on the phone. Try again.")).toBeNull();
  });

  test('two quick taps log one warm-up', async () => {
    await show();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mockRecord.mockImplementationOnce(async (outbound: Outbound) => {
      await gate;
      return keep(outbound);
    });
    const log = await screen.findByText('Log warm-up 1');
    await fireEvent.press(log);
    await fireEvent.press(log);
    release();
    expect(await screen.findByText('Log warm-up 2')).toBeTruthy();
    expect(sets()).toHaveLength(1);
  });

  test('a warm-up that cannot be saved is said on its move, not on the next one picked', async () => {
    // The row has warm-ups of its own too (a load known from last time).
    mockRecords = [
      ...lastWeek(),
      record('set', 's9', { clientId: 's9', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, side: 'LEFT' }, 'w0'),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
    ];
    mockRecord.mockImplementationOnce(async () => {
      throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
    });
    await show();
    await fireEvent.press(await screen.findByText('Log warm-up 1'));
    expect(await screen.findByText("That set couldn't be saved on the phone. Try again.")).toBeTruthy();
    await pickMove('One-arm dumbbell row');
    expect(await screen.findByText('Log warm-up 1')).toBeTruthy();
    expect(screen.queryByText("That set couldn't be saved on the phone. Try again.")).toBeNull();
  });

  test('with the gym in use: loads its bar and plates make, and the plates a side for each and for the set under way', async () => {
    mockData = { ...mockData, exercises: { state: 'ready', value: BARBELL }, gym: GYM };
    await show();
    await openWarmups();
    expect(await screen.findByText('30 kg × 8')).toBeTruthy();
    expect(screen.getByText('5 kg a side')).toBeTruthy();
    expect(screen.getByText('42.5 kg × 5')).toBeTruthy();
    expect(screen.getByText('10 + 1.25 kg a side')).toBeTruthy();
    // K-1207: the plates for the weight under way are said in the More sheet, not written on the set card.
    const first = await sheetInfo();
    expect(first.info.getByText('20 + 1.25 kg a side')).toBeTruthy(); // 62.5 kg, the set under way
    await first.close();
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '20');
    const second = await sheetInfo();
    expect(second.info.getByText('Just the bar')).toBeTruthy();
  });

  // K1 (Evre 7 C, the walk of 30 Oct): "209.4 lb" over "25 + 10 + 2.5 kg a side" was two units on one card. A lb user whose gym is still the
  // kilo default reads the standard US rack, for the load as it reads in lb (140 lb: a 45 lb bar, 47.5 lb a side).
  test('in lb at a kg gym, the load and the plates are both in lb: the standard US rack', async () => {
    mockUnits = 'IMPERIAL';
    mockData = { ...mockData, exercises: { state: 'ready', value: BARBELL }, gym: GYM };
    await show();
    await screen.findByLabelText('Log set 1');
    const sheet = await sheetInfo();
    expect(sheet.info.getByText('45 + 2.5 lb a side')).toBeTruthy(); // 140 lb, the 62.5 kg under way
    expect(sheet.info.queryByText(/kg a side/)).toBeNull();
  });

  test('in lb, the plates are said in lb', async () => {
    mockUnits = 'IMPERIAL';
    const LB_GYM = { ...GYM, barKg: 20.41, platesKg: [20.41, 11.34, 4.54, 2.27, 1.13] };
    mockData = { ...mockData, exercises: { state: 'ready', value: BARBELL }, gym: LB_GYM };
    await show();
    await fireEvent.changeText(await screen.findByLabelText('Weight (lb)'), '135');
    expect((await sheetInfo()).info.getByText('45 lb a side')).toBeTruthy();
  });
});

describe('a move added to the session, outside the plan (K-416)', () => {
  const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
  beforeEach(() => {
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
  });
  const latName = t('exercises.lat_pulldown.name');

  // K-1382, ADR-180 #4: the card's two scopes. Every time the day comes, the program's day gets the move where it was put.
  test('"Add to every <day>" sends the day with the move after the one picked, and the session has it as planned', async () => {
    mockPatch = async (body) => ({
      data: {
        ...PROGRAM,
        days: [{ ...DAY, exercises: body.days[0].exercises.map((e) => ({ ...e, baseSets: e.sets, targetRir: 1 })) }],
      },
      response: new Response(null, { status: 200 }),
    });
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: latName }) }));
    await fireEvent.press(screen.getByRole('radio', { name: t('addMove.afterPick') }));
    await fireEvent.press(screen.getByRole('button', { name: t('addMove.atEndAfter', { move: t('exercises.bench_press.name') }) }));
    await fireEvent.press(screen.getByText(t('addMove.toEvery', { day: t('programDays.upper_a.name') })));
    await act(async () => undefined);
    expect(mockPATCH.mock.calls[0][1].body.days[0].exercises.map((e: { exerciseId: string }) => e.exerciseId)).toEqual([
      'bench_press',
      'lat_pulldown',
      'one_arm_dumbbell_row',
    ]);
    expect(screen.getByRole('button', { name: new RegExp(`^${latName}, `) })).toBeOnTheScreen();
  });

  test('an edit that does not go still adds the move for today, and says the program did not change', async () => {
    mockPatch = async () => ({ response: new Response(null, { status: 500 }) });
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: latName }) }));
    await fireEvent.press(screen.getByText(t('addMove.toEvery', { day: t('programDays.upper_a.name') })));
    await act(async () => undefined);
    expect(screen.getByText(t('addMove.everyFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: new RegExp(`^${latName}, `) })).toBeOnTheScreen();
  });

  // K-1382: no reps made up, the ones the user chose on the card (its fewest) are the first set's until it has a last time.
  test('found by name in the catalog, added for today, logged like any move, with the reps chosen on its card', async () => {
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: latName }) }));
    const fewest = screen.getByLabelText(t('addMove.fewest'), { exact: true }).props.accessibilityValue.text as string;
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
    // K-971: its dot and the card's title.
    expect(screen.getByRole('button', { name: new RegExp(`^${latName}, `) })).toBeOnTheScreen();
    expect(screen.getByText(latName)).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.repsLabel')).props.value).toBe(fewest);
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '50');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
    await fireEvent.press(screen.getByLabelText('Log set 1'));
    expect(sets().at(-1)).toEqual({
      kind: 'set',
      workoutClientId: 'w1',
      body: {
        clientId: expect.any(String),
        exerciseId: 'lat_pulldown',
        setType: 'WORKING',
        loadKg: 50,
        reps: 10,
        // K1 (K-1238): reps left not picked is not sent; the server reads the plan's aim (G1 K-5) for it.
        side: 'BOTH',
      },
    });
  });

  test("a move done in this session outside the plan is in the session's list when it is opened again", async () => {
    mockRecords = [
      ...mockRecords,
      record('set', 'x1', { clientId: 'x1', exerciseId: 'lat_pulldown', setType: 'WORKING', loadKg: 50, reps: 10, rir: 1 }, 'w1'),
    ];
    await show();
    expect(await screen.findByRole('button', { name: new RegExp(`^${latName}, `) })).toBeOnTheScreen(); // its dot (K-971)
  });

  test("the plan's own moves are not offered again; a name not in the catalog says so", async () => {
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'bench');
    expect(screen.queryByRole('button', { name: t('workout.add.pick', { name: 'Bench press' }) })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'zzz');
    expect(screen.getByText(t('workout.add.none'))).toBeOnTheScreen();
  });

  const SPLIT = { id: 'bulgarian_split_squat', nameKey: 'exercises.bulgarian_split_squat.name', load: 'EXTERNAL', unilateral: true } as Schemas['Exercise'];
  const addByName = async (query: string, name: string) => {
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), query);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
  };
  const logTyped = async (load: string, reps: string, button: string) => {
    await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), load);
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), reps);
    await fireEvent.press(screen.getByLabelText(button));
  };
  const sideButton = (side: 'LEFT' | 'RIGHT') => t('workout.logSide', { number: 1, side: t(`workout.sideName.${side}`) });

  test("after a set of the added move its card stays for the sets it has, the plan's moves wait", async () => {
    await show();
    await addByName('lat', latName);
    await logTyped('50', '10', t('workout.log', { number: 1 }));
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(sets().map((s) => s.body.exerciseId)).toEqual(['lat_pulldown', 'lat_pulldown']);
  });

  // Evre 7 (issue 684): Levent's workout of 29 Oct had 41 work sets of one added move (standing calf raise), the plan's last two moves never
  // done, no finish. A move added outside the plan had no set count ("as many as the user does"), so the card never said done, the
  // dock never offered Next or Finish, and the only way out was the grey End.
  test('an added move has the sets of an added move, like any move: after the last, no more Log set; Next names the plan\'s next move', async () => {
    await show();
    await addByName('lat', latName);
    await logTyped('50', '10', t('workout.log', { number: 1 }));
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(setSaid()).toContain(t('workout.setOf', { number: 2, count: workoutParams.addedMoveSets })); // K-1207: said, not written
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    expect(screen.queryByLabelText(t('workout.log', { number: 4 }))).toBeNull();
    const next = await screen.findByRole('button', { name: /^Next: / });
    expect(sets().map((s) => s.body.exerciseId)).toEqual(['lat_pulldown', 'lat_pulldown', 'lat_pulldown']);
    await fireEvent.press(next);
    expect(await screen.findByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
    expect(screen.getAllByText('Bench press').length).toBeGreaterThan(0);
  });

  // K1 (K-1585): was the button "One more set" under a move done; "Add set" is the table's last line, on every move.
  test('"Add set" gives the added move one more row, and after it the move is done again', async () => {
    await show();
    await addByName('lat', latName);
    await logTyped('50', '10', t('workout.log', { number: 1 }));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.addSet') }));
    await fireEvent.press(await toSet(t('workout.log', { number: 4 })));
    expect(screen.queryByLabelText(t('workout.log', { number: 5 }))).toBeNull();
    expect(await screen.findByRole('button', { name: /^Next: / })).toBeOnTheScreen();
  });

  test('a session that already holds 41 sets of one added move (the phone of 29 Oct): the move is done, the plan goes on, Finish is there', async () => {
    mockRecords = [
      ...mockRecords,
      ...Array.from({ length: 41 }, (_, i) => record('set', `c${i}`, { clientId: `c${i}`, exerciseId: 'lat_pulldown', setType: 'WORKING', loadKg: 7.5, reps: 4 + (i % 3), rir: 1 }, 'w1')),
    ];
    await show();
    // The added move is done (its dot says so); the plan's first move is the set under way, and Finish is on the page.
    expect(await screen.findByRole('button', { name: t('workout.dot', { name: latName, status: t('workout.allDone') }) })).toBeOnTheScreen();
    expect(await screen.findByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
    // K-1207: Finish is a row of the More sheet.
    await openMore();
    expect(screen.getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
  });

  test('Finish workout is in the More sheet whenever something is logged, not only under End: mid-session, and it asks about form', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await openMore();
    expect(screen.queryByRole('button', { name: t('workout.finish') })).toBeNull(); // nothing logged: End closes it, nothing to finish
    await closeMore();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await backToCard(); // the rest has the screen after a set (K-1207); the sheet is on the card
    await more(t('workout.finish'));
    expect(await screen.findByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` })).toBeOnTheScreen();
  });

  // K1 (K-1585): asked by a system alert ("N moves left") and then a sheet; one sheet now, the same from everywhere, with the sets left.
  test('Finish with moves left asks once, on the end sheet; Back to the workout leaves the session as it was', async () => {
    const alert = answerAlert('keep');
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await backToCard(); // the rest has the screen after a set (K-1207); the sheet is on the card
    await more(t('workout.finish'));
    expect(alert).not.toHaveBeenCalled();
    expect(within(screen.getByTestId('end-sheet')).getByText(/sets? not done yet/)).toBeOnTheScreen();
    await fireEvent.press(within(screen.getByTestId('end-sheet')).getByRole('button', { name: t('workout.ending.back') }));
    expect(screen.queryByTestId('end-sheet')).toBeNull();
    expect(mockRecord.mock.calls.map(([o]) => o).filter((o) => o.kind === 'finish')).toEqual([]);
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(sets()).toHaveLength(1);
  });

  test('Finish anyway goes on to the finish, with what was logged', async () => {
    answerAlert('confirm');
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await backToCard(); // the rest has the screen after a set (K-1207); the sheet is on the card
    await more(t('workout.finish'));
    expect(await screen.findByRole('checkbox', { name: `Bench press: ${t('workout.form.notClean')}` })).toBeOnTheScreen();
  });

  test('two moves added: the second keeps its card through both sides, though its first set puts it before the other', async () => {
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT, SPLIT] } };
    await show();
    await addByName('lat', latName);
    await addByName('bulgarian', t('exercises.bulgarian_split_squat.name'));
    await logTyped('20', '8', sideButton('LEFT'));
    await fireEvent.press(await toSet(sideButton('RIGHT')));
    expect(sets().map((s) => [s.body.exerciseId, s.body.side])).toEqual([
      ['bulgarian_split_squat', 'LEFT'],
      ['bulgarian_split_squat', 'RIGHT'],
    ]);
    // The dots keep the order they were added in (K-971: each said by its name, then its status); they are on the card, not on the rest.
    await backToCard();
    const names = ['Bench press', t('exercises.one_arm_dumbbell_row.name'), latName, t('exercises.bulgarian_split_squat.name')];
    const listed = screen
      .getAllByRole('button')
      .map((b) => names.find((n) => String(b.props.accessibilityLabel).startsWith(`${n}, `)))
      .filter((n) => n !== undefined);
    expect(listed).toEqual(names);
  });

  test("the progress counts the plan's moves only; an added move says its set and how many it has", async () => {
    await show();
    await addByName('lat', latName);
    await logTyped('50', '10', t('workout.log', { number: 1 }));
    await backToCard();
    // K1 (K-1207): "0 of 2 exercises" is no longer written under the clock; the dots are the progress. The plan's two moves are dots
    // still to do, the added one a third, and the added move says its set and how many it has to a screen reader.
    expect(screen.queryByText(t('workout.progress', { done: 0, count: 2 }))).toBeNull();
    expect(setSaid()).toContain(t('workout.setOf', { number: 2, count: workoutParams.addedMoveSets }));
    expect(screen.getAllByRole('button').filter((b) => String(b.props.accessibilityLabel).includes(`, ${t('workout.sets', { count: 2 })}`) || String(b.props.accessibilityLabel).startsWith('Bench press, ')).length).toBeGreaterThan(0);
  });

  test('the panel closes without adding anything', async () => {
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.close') }));
    expect(screen.queryByLabelText(t('workout.add.search'))).toBeNull();
    expect(screen.queryByText(latName)).toBeNull();
    // Closed, it is a row of the More sheet again.
    await openMore();
    expect(screen.getByRole('button', { name: t('workout.add.open') })).toBeOnTheScreen();
  });
});

describe("the user's own move (K-416, ADR-035)", () => {
  const LANDMINE: Move = { id: 'custom:1', nameKey: '', name: 'Landmine press', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] };

  test('found by the name they gave, added, and logged under its id; its name in the list, on the card and at the finish', async () => {
    mockOwn = [LANDMINE];
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'landmine');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: 'Landmine press' }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
    expect(screen.getByRole('button', { name: /^Landmine press, / })).toBeOnTheScreen(); // its dot (K-971)
    expect(screen.getByText('Landmine press')).toBeOnTheScreen(); // the card's title
    expect(screen.queryByText('custom:1')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '30');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(sets().at(-1)?.body).toMatchObject({ exerciseId: 'custom:1', loadKg: 30, reps: 10 });
    await endAndFinish();
    expect(await screen.findByLabelText(`Landmine press: ${t('workout.form.notClean')}`)).toBeOnTheScreen();
  });
});

describe('an own move made before 1.0.2, with no muscles (K-1384): asked once where it is felt', () => {
  const old = () => ownMove({ id: 'custom:1', clientId: 'c1', name: 'Landmine press', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false });
  const addOld = async () => {
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'Landmine');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: 'Landmine press' }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
  };
  const question = t('addMove.own.whereFor', { name: 'Landmine press' });
  beforeEach(() => {
    mockAsked = [];
    mockPUT.mockClear();
    mockOwn = [old()];
  });

  test('a calm line on its sets; one tap gives it its muscles on the server and the line goes', async () => {
    await show();
    await addOld();
    expect(screen.getByText(question)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(`${question} ${t('addMove.own.region.chest')}`));
    expect(mockPUT).toHaveBeenCalledWith('/v1/custom-exercises/{exerciseId}/muscles', {
      params: { path: { exerciseId: 'custom:1' } },
      body: { muscles: ['chest', 'front_delts', 'triceps'] },
    });
    expect(screen.queryByText(question)).toBeNull();
    expect(mockAsked).toEqual(['custom:1']);
  });

  test('"Not now" lets it be: nothing sent, and it is not asked again', async () => {
    await show();
    await addOld();
    await fireEvent.press(screen.getByRole('button', { name: t('addMove.own.notNow') }));
    expect(mockPUT).not.toHaveBeenCalled();
    expect(screen.queryByText(question)).toBeNull();
    expect(mockAsked).toEqual(['custom:1']);
  });

  test('asked once: a move asked before is not asked', async () => {
    mockAsked = ['custom:1'];
    await show();
    await addOld();
    expect(screen.queryByText(question)).toBeNull();
  });
});

describe("creating the user's own move (K-1382, ADR-180 #4): the matches first, then two plain questions, then its card", () => {
  const answer = (question: string, choice: string) => fireEvent.press(screen.getByLabelText(`${t(question)} ${choice}`));
  const openCreate = async (name: string) => {
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), name);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.create', { name }) }));
  };
  const cont = () => screen.getByRole('button', { name: t('addMove.own.continue') });
  const justToday = async () => {
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
  };
  const saved = (body: { clientId: string; name: string }) => ({ ...(body as object), id: 'custom:9' });
  beforeEach(() => {
    mockSave = async (body) => {
      const move = saved(body as { clientId: string; name: string });
      mockOwn = [ownMove(move as components['schemas']['CustomExercise'])];
      return { data: move, response: new Response(null, { status: 201 }) };
    };
  });

  test('a catalog move that matches the name is offered first; picking it opens its card and creates nothing', async () => {
    const T_BAR = { id: 't_bar_row', nameKey: 'exercises.t_bar_row.name', load: 'EXTERNAL', unilateral: false, muscles: ['upper_back'], kind: 'COMPOUND' } as Schemas['Exercise'];
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, T_BAR] } };
    await show();
    await openCreate('Landmine row'); // the T-bar row's other name
    expect(screen.getByText(t('addMove.own.similar'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.t_bar_row.name') }) }));
    await justToday();
    expect(mockPOST).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: new RegExp(`^${t('exercises.t_bar_row.name')}, `) })).toBeOnTheScreen(); // its dot (K-971)
  });

  test('a name that answers both questions asks none: made with its muscles, then in the session by its name, its sets under its id', async () => {
    await show();
    await openCreate('Landmine press');
    expect(cont()).not.toBeDisabled();
    await fireEvent.press(cont());
    expect(mockPOST).toHaveBeenCalledWith('/v1/custom-exercises', {
      body: {
        clientId: expect.any(String),
        name: 'Landmine press',
        kind: 'COMPOUND',
        load: 'EXTERNAL',
        equipment: 'BARBELL',
        unilateral: false,
        muscles: ['chest', 'front_delts', 'triceps'],
      },
    });
    await justToday();
    expect(await screen.findAllByText('Landmine press')).not.toHaveLength(0);
    expect(screen.queryByText(t('addMove.own.title'))).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '30');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(sets().at(-1)?.body).toMatchObject({ exerciseId: 'custom:9' });
  });

  test('a name that says nothing waits for both answers; your body may carry an added load', async () => {
    await show();
    await openCreate('Zercher carry');
    expect(cont()).toBeDisabled();
    await answer('addMove.own.where', t('addMove.own.region.core'));
    expect(cont()).toBeDisabled();
    await answer('addMove.own.with', t('addMove.own.moveWith.body'));
    await fireEvent.press(cont());
    expect(mockPOST.mock.calls[0][1].body).toMatchObject({ load: 'BODYWEIGHT_PLUS_EXTERNAL', equipment: 'BODYWEIGHT', kind: 'ISOLATION', muscles: ['abs', 'obliques'] });
  });

  test('offline it says a connection is needed, keeps the answers, and a second try is the same move (one clientId)', async () => {
    let first = true;
    const online = mockSave;
    mockSave = async (body) => {
      if (first) {
        first = false;
        throw new TypeError('Network request failed');
      }
      return online(body);
    };
    await show();
    await openCreate('Landmine press');
    await fireEvent.press(cont());
    expect(await screen.findByText(t('ownMove.offline'))).toBeOnTheScreen();
    await fireEvent.press(cont());
    await justToday();
    expect(await screen.findAllByText('Landmine press')).not.toHaveLength(0);
    const [a, b] = mockPOST.mock.calls.map(([, init]) => (init.body as { clientId: string }).clientId);
    expect(a).toBe(b);
  });

  test('the name as corrected in the form is the one saved', async () => {
    await show();
    await openCreate('Landmin');
    await fireEvent.changeText(screen.getByLabelText(t('ownMove.name')), 'Landmine press');
    await answer('addMove.own.where', t('addMove.own.region.chest'));
    await answer('addMove.own.with', t('addMove.own.moveWith.free'));
    await fireEvent.press(cont());
    expect(mockPOST.mock.calls[0][1].body).toMatchObject({ name: 'Landmine press' });
  });

  test("the user's own moves are offered too, so the same move is not made twice; moves in the session are not", async () => {
    mockOwn = [{ ...ownMove({ id: 'custom:1', clientId: 'c1', name: 'Landmine press', kind: 'COMPOUND', load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false }) }];
    await show();
    await openCreate('Landmine');
    expect(screen.getByRole('button', { name: t('workout.add.pick', { name: 'Landmine press' }) })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('addMove.back') }));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'Bench');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.create', { name: 'Bench' }) }));
    expect(screen.queryByRole('button', { name: t('workout.add.pick', { name: 'Bench press' }) })).toBeNull();
  });

  test('nothing typed, nothing to create', async () => {
    await show();
    await more(t('workout.add.open'));
    expect(screen.queryByRole('button', { name: /^Create / })).toBeNull();
  });

  test('saved, but the read of the own moves after it does not have it yet: added by its name all the same', async () => {
    mockSave = async (body) => ({ data: saved(body as { clientId: string; name: string }), response: new Response(null, { status: 201 }) });
    await show();
    await openCreate('Landmine press');
    await fireEvent.press(cont());
    await justToday();
    expect(await screen.findAllByText('Landmine press')).not.toHaveLength(0);
    expect(screen.queryByText('custom:9')).toBeNull();
    // Kept on the phone from the server's answer, for the next screen offline.
    expect(mockServices.training.saved).toHaveBeenCalledWith(expect.objectContaining({ id: 'custom:9', name: 'Landmine press' }));
  });

  test('two taps on Continue in one frame send it once', async () => {
    await show();
    await openCreate('Landmine press');
    // The handler itself, twice in one step, before a render could disable the button.
    const press = (cont().props as { onClick: (event: object) => void }).onClick;
    await act(async () => {
      press({ nativeEvent: {} });
      press({ nativeEvent: {} });
    });
    expect(mockPOST).toHaveBeenCalledTimes(1);
  });

  test('refused by the server: said, nothing added', async () => {
    mockSave = async () => ({ error: { code: 'VALIDATION_FAILED' }, response: new Response(null, { status: 400 }) });
    await show();
    await openCreate('Landmine press');
    await fireEvent.press(cont());
    expect(await screen.findByText(t('ownMove.refused'))).toBeOnTheScreen();
    expect(screen.getByText(t('addMove.own.title'))).toBeOnTheScreen();
  });
});

describe('supersets (K-416, ADR-035): an id on the sets, the partner next, the rest after the round', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const link = async () => {
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: rowName }) }));
  };
  const typeAndLog = async (button: string) => {
    await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '20');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
    await fireEvent.press(screen.getByLabelText(button));
  };
  const rowSide = (side: 'LEFT' | 'RIGHT', number = 1) => t('workout.logSide', { number, side: t(`workout.sideName.${side}`) });

  test("linked, a set of one carries the superset's id and brings up the other — no rest until the round is done", async () => {
    await show();
    await link();
    expect(screen.getByText(t('superset.with', { names: rowName }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(await toSet(rowSide('LEFT'))).toBeOnTheScreen();
    expect(screen.queryByTestId('rest')).toBeNull();
    await typeAndLog(rowSide('LEFT'));
    expect(await toSet(rowSide('RIGHT'))).toBeOnTheScreen(); // both sides before the partner
    expect(screen.queryByTestId('rest')).toBeNull(); // no rest between the sides
    await typeAndLog(rowSide('RIGHT'));
    expect(await screen.findByTestId('rest')).toBeOnTheScreen(); // the round is done: the rest has the screen (K-1207)
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen(); // and Ready brings the bench again
    const ids = sets().map((s) => s.body.supersetId);
    expect(ids[0]).toEqual(expect.any(String));
    expect(new Set(ids)).toEqual(new Set([ids[0]]));
    expect(sets().map((s) => s.body.exerciseId)).toEqual(['bench_press', 'one_arm_dumbbell_row', 'one_arm_dumbbell_row']);
  });

  test('opened again, the superset is read back from the sets: its line, and the next set under the same id', async () => {
    mockRecords = [
      ...mockRecords,
      record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, supersetId: 'g1' }, 'w1'),
      record('set', 'r1', { clientId: 'r1', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, rir: 1, side: 'LEFT', supersetId: 'g1' }, 'w1'),
      record('set', 'r2', { clientId: 'r2', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, rir: 1, side: 'RIGHT', supersetId: 'g1' }, 'w1'),
    ];
    await show();
    expect(await screen.findByText(t('superset.with', { names: rowName }))).toBeOnTheScreen();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(sets().at(-1)?.body).toMatchObject({ exerciseId: 'bench_press', supersetId: 'g1' });
  });

  test('a move already in a superset is not offered to another move', async () => {
    const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
    await show();
    await link(); // the bench with the row
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.lat_pulldown.name') }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
    await openMore();
    expect(screen.queryByRole('button', { name: t('superset.link') })).toBeNull(); // nothing left to pair it with
    expect(screen.queryByRole('button', { name: t('superset.unlink') })).toBeNull(); // and it is in none
  });

  test('a move with every set done is not offered as a partner, nor offers one: it has no set left to take in turn', async () => {
    await show();
    for (const number of [1, 2, 3]) await fireEvent.press(await toSet(t('workout.log', { number })));
    await screen.findByRole('button', { name: /^Next: / });
    // On the bench, done: no superset to begin.
    await openMore();
    expect(within(screen.getByTestId('more-sheet')).queryByRole('button', { name: t('superset.link') })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Next: / }));
    // On the row, with only the finished bench beside it: nothing to pair it with.
    await openMore();
    expect(within(screen.getByTestId('more-sheet')).queryByRole('button', { name: t('superset.link') })).toBeNull();
  });

  test('picking a partner says what it is for, and can be left without linking', async () => {
    await show();
    await more(t('superset.link'));
    expect(screen.getByText(t('superset.choose'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('superset.pick', { name: 'Bench press' }) })).toBeNull(); // not with itself
    await fireEvent.press(screen.getByRole('button', { name: t('superset.close') }));
    expect(screen.queryByRole('button', { name: t('superset.pick', { name: rowName }) })).toBeNull();
    await openMore();
    expect(screen.getByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
  });

  const groupSet = (clientId: string, exerciseId: string, supersetId: string | undefined, side?: 'LEFT' | 'RIGHT') =>
    record(
      'set',
      clientId,
      { clientId, exerciseId, setType: 'WORKING', loadKg: 20, reps: 10, rir: 1, ...(side ? { side } : {}), ...(supersetId ? { supersetId } : {}) },
      'w1',
    );

  test("the round is the order it was started in, not linked in: the row first, the rest after the bench", async () => {
    await show();
    await link(); // linked on the bench's card
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${rowName}, `) })); // K1 (K-1585): its dot; its own sets are on the page too
    await typeAndLog(rowSide('LEFT'));
    await typeAndLog(rowSide('RIGHT'));
    expect(await screen.findByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen(); // the bench
    expect(screen.queryByTestId('rest')).toBeNull(); // mid-round
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(await screen.findByTestId('rest')).toBeOnTheScreen();
  });

  // K-971 (C4): the group's last set brings no rest; Next names the next move of the day.
  test('the partner done: the rest after each set, the same move again; done too, Next to the next move of the day', async () => {
    const RAISE = { id: 'lateral_raise', nameKey: 'exercises.lateral_raise.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    const three = { ...DAY, exercises: [...DAY.exercises, { exerciseId: 'lateral_raise', baseSets: 2, sets: 2, reps: { min: 10, max: 15 }, targetRir: 1 }] };
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [three] } }, exercises: { state: 'ready', value: [...EXERCISES, RAISE] } };
    mockRecords = [
      ...mockRecords,
      groupSet('b1', 'bench_press', 'g1'),
      ...['r1', 'r2'].flatMap((id) => [groupSet(`${id}L`, 'one_arm_dumbbell_row', 'g1', 'LEFT'), groupSet(`${id}R`, 'one_arm_dumbbell_row', 'g1', 'RIGHT')]),
    ];
    await show();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(await screen.findByTestId('rest')).toBeOnTheScreen();
    expect(await toSet(t('workout.log', { number: 3 }))).toBeOnTheScreen();
    expect(sets().at(-1)?.body.supersetId).toBe('g1');
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    const next = await screen.findByRole('button', { name: t('workout.next', { name: t('exercises.lateral_raise.name') }) });
    expect(screen.queryByTestId('rest')).toBeNull();
    await fireEvent.press(next);
    expect(await screen.findByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen(); // the raise
    expect(screen.getByText(t('exercises.lateral_raise.name'))).toBeOnTheScreen();
  });

  test('a move outside the plan in a superset, its partner done: it stays, with the rest', async () => {
    const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
    mockRecords = [...mockRecords, ...['b1', 'b2', 'b3'].map((id) => groupSet(id, 'bench_press', 'g1')), groupSet('l1', 'lat_pulldown', 'g1')];
    await show();
    await pickMove(t('exercises.lat_pulldown.name'));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(await screen.findByTestId('rest')).toBeOnTheScreen();
    expect(await toSet(t('workout.log', { number: 3 }))).toBeOnTheScreen();
  });

  test('read back with one move done only, or unlinked and a set done since: no superset, opened again too', async () => {
    mockRecords = [...mockRecords, groupSet('b1', 'bench_press', 'g1')];
    await show();
    await openMore();
    expect(await screen.findByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
    expect(screen.queryByText(t('superset.with', { names: rowName }))).toBeNull();
  });

  test('unlinked after sets, a set done since: opened again, it stays unlinked', async () => {
    mockRecords = [
      ...mockRecords,
      groupSet('b1', 'bench_press', 'g1'),
      groupSet('r1L', 'one_arm_dumbbell_row', 'g1', 'LEFT'),
      groupSet('r1R', 'one_arm_dumbbell_row', 'g1', 'RIGHT'),
      groupSet('b2', 'bench_press', undefined),
    ];
    await show();
    await openMore();
    expect(await screen.findByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
    await openMore(); // closed again: the menu is no part of the set
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    expect(sets().at(-1)?.body.supersetId).toBeUndefined();
  });

  test('unlinked, the next set is no superset, with the rest; the link is offered again', async () => {
    await show();
    await link();
    await more(t('superset.unlink'));
    await openMore();
    expect(screen.getByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
    await openMore();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(sets().at(-1)?.body.supersetId).toBeUndefined();
    expect(screen.getByTestId('rest')).toBeOnTheScreen();
    expect(screen.queryByText(t('superset.with', { names: rowName }))).toBeNull();
  });
});

describe('the rest taken is kept on the next set (K-1214)', () => {
  const rests = () => sets().map((o) => (o.kind === 'set' ? o.body.restSeconds : undefined));

  test('the first set of a move carries none; the next, the seconds from the set logged to Ready', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await fireEvent.press(await screen.findByLabelText('Log set 1'));
      await screen.findByTestId('rest');
      jest.setSystemTime(Date.now() + 135_000);
      await fireEvent.press(screen.getByRole('button', { name: /ready for set 2/ }));
      // The set itself takes a minute; it is not rest.
      jest.setSystemTime(Date.now() + 60_000);
      await fireEvent.press(await screen.findByLabelText('Log set 2'));
      await screen.findByTestId('rest');
      expect(rests()).toEqual([undefined, expect.closeTo(135, 0)]);
    } finally {
      jest.useRealTimers();
    }
  });

  // 9b (ADR-094 Ek 2 › Uygulama #6, the founder chose "in the set row"): the rest taken shows, quietly, in the row of the set after it, and
  // is said with it; a set with none (a move's first) shows none. It is shown, not read by any rule.
  test('the rest taken is shown in the row of the set after it, and said with it; the first set shows none', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await fireEvent.press(await screen.findByLabelText('Log set 1'));
      await screen.findByTestId('rest');
      jest.setSystemTime(Date.now() + 135_000);
      await fireEvent.press(screen.getByRole('button', { name: /ready for set 2/ }));
      await fireEvent.press(await screen.findByLabelText('Log set 2'));
      await fireEvent.press(await screen.findByRole('button', { name: /ready for set 3/ }));
      const rows = within(await screen.findByTestId('set-rows'));
      expect(rows.getByText(t('workout.rest.taken', { time: '2:15' }))).toBeOnTheScreen();
      expect(rows.getAllByText(new RegExp(t('workout.rest.taken', { time: '' }).trim()))).toHaveLength(1);
      const second = rows.getByRole('button', { name: new RegExp(`^${t('workout.doneSetNoLeft', { number: '2', set: '62.5 kg × 6' })}`) });
      expect(second.props.accessibilityLabel).toContain(t('workout.rest.takenLabel', { time: '2:15' }));
    } finally {
      jest.useRealTimers();
    }
  });

  test('a pause ends the rest: the set after it carries none', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await fireEvent.press(await screen.findByLabelText('Log set 1'));
      await screen.findByTestId('rest');
      jest.setSystemTime(Date.now() + 90_000);
      await fireEvent.press(screen.getByRole('button', { name: t('workout.pauseLabel') }));
      jest.setSystemTime(Date.now() + 600_000);
      await fireEvent.press(within(screen.getByTestId('session-header')).getByRole('button', { name: t('workout.resumeLabel') }));
      await fireEvent.press(await screen.findByLabelText('Log set 2'));
      expect(rests()).toEqual([undefined, undefined]);
    } finally {
      jest.useRealTimers();
    }
  });
});

// K-1370 (ADR-170, the founder in the gym: the rest counted between sets, not from one move to the next): after a move's last set the rest
// before the next move counts on one line over Next, in the band of the next move's kind; Next ends it as Ready does, and the next move's
// first set keeps it as its rest.
describe('the rest between two moves (K-1370)', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const rests = () => sets().map((o) => (o.kind === 'set' ? o.body.restSeconds : undefined));
  const doBench = async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    return within(await screen.findByTestId('rest-between'));
  };

  test('it is said with the move it is before, counts from the band, and its alert is set; the move done keeps its card', async () => {
    const between = await doBench();
    expect(between.getByText(t('workout.rest.between', { name: rowName }))).toBeOnTheScreen();
    expect(between.getByText('2:00')).toBeOnTheScreen();
    await fireEvent.press(between.getByTestId('rest-clock')); // K1 (K-1585): the band is on the clock's sheet
    expect(screen.getByText(t('workout.rest.suggested', { band: '2-3 min' }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('modal.dismiss') }));
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), workoutParams.restSecondsMin);
    expect(screen.getByTestId('form-check')).toBeOnTheScreen(); // the form line of the move done is on the rest's page
    expect(within(screen.getByTestId('dock')).getByRole('button', { name: t('workout.next', { name: rowName }) })).toBeOnTheScreen();
  });

  test("the band is the next move's kind: the user's own value for it", async () => {
    mockRestChoice = { mode: 'CUSTOM', custom: { COMPOUND: 150, ISOLATION: 60 } };
    mockData = {
      ...mockData,
      exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, kind: m.id === 'bench_press' ? ('COMPOUND' as const) : ('ISOLATION' as const) })) },
    };
    const between = await doBench();
    expect(between.getByText('1:00')).toBeOnTheScreen();
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), 60);
  });

  test("Next ends it, and the next move's first set keeps the seconds from the last set to Next", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await doBench();
      jest.setSystemTime(Date.now() + 150_000);
      await fireEvent.press(screen.getByRole('button', { name: t('workout.next', { name: rowName }) }));
      expect(screen.queryByTestId('rest-between')).toBeNull();
      expect(mockServices.restAlert.stop).toHaveBeenCalled();
      jest.setSystemTime(Date.now() + 40_000); // setting up the next move is not rest once Next was pressed
      await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '20');
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
      await fireEvent.press(await screen.findByLabelText(t('workout.logSide', { number: 1, side: t('workout.sideName.LEFT') })));
      expect(rests().at(-1)).toBeCloseTo(150, 0);
    } finally {
      jest.useRealTimers();
    }
  });

  // Review of K-1370: the line and the dial are two timers of one rest; the alert moved by +15 must not part from the clock.
  test('+15 between two moves stays when the next move is picked by its dot', async () => {
    const between = await doBench();
    await fireEvent(between.getByTestId('rest-clock'), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(between.getByText('2:15')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${rowName}, `) }));
    expect(within(screen.getByTestId('rest')).getByText('2:15')).toBeOnTheScreen();
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), workoutParams.restSecondsMin);
  });

  test('a rest between the sets of a move is no rest before a move: a done move picked by its dot shows no line, and its Next leaves the rest alone', async () => {
    await doBench();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.next', { name: rowName }) }));
    for (const side of ['LEFT', 'RIGHT'] as const) {
      const button = t('workout.logSide', { number: 1, side: t(`workout.sideName.${side}`) });
      await toSet(button);
      await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '20');
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
      await fireEvent.press(await screen.findByLabelText(button));
    }
    await screen.findByTestId('rest'); // the rest between the row's sets
    await fireEvent.press(screen.getByRole('button', { name: /^Bench press, / }));
    expect(screen.queryByTestId('rest-between')).toBeNull();
  });

  test("the last set deleted from the move done's card: the rest it began goes, and its alert", async () => {
    await doBench();
    const stops = mockServices.restAlert.stop.mock.calls.length;
    // K-1440: the rest has the page; the done move's dot opens its card, the rest counting on over Next.
    await fireEvent.press(screen.getByRole('button', { name: /^Bench press, / }));
    expect(within(screen.getByTestId('dock')).getByTestId('rest-between')).toBeOnTheScreen();
    await fireEvent.press(within(screen.getByTestId('set-rows')).getAllByTestId('set-done').at(-1)!); // K1 (K-1585): Add set is the table's last button
    await fireEvent.press(within(screen.getByTestId('edit-set')).getByRole('button', { name: t('workout.edit.delete') }));
    await waitFor(() => expect(screen.queryByTestId('rest-between')).toBeNull());
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.stop.mock.calls.length).toBeGreaterThan(stops);
  });

  // K1 (K-1585, ADR-288 §3): was "it has the page: the dial, the next move with its first set, no set card of the move done" (K-1440). The
  // rest is a bar at the foot now, large and with its own line, over Next; the move done keeps its sets and its form line on the page.
  test('it is the bar over Next: the clock and its 15 seconds; the move done keeps its sets and its form line', async () => {
    await doBench();
    const dock = within(screen.getByTestId('dock'));
    expect(dock.getByTestId('rest-between')).toBeOnTheScreen();
    expect(within(dock.getByTestId('rest-steps')).getAllByRole('button')).toHaveLength(2); // Next is the way past it: no Skip beside it
    expect(screen.getByTestId('set-rows')).toBeOnTheScreen();
    expect(screen.getByTestId('form-check')).toBeOnTheScreen();
    expect(within(screen.getByTestId('up-next')).getByText(rowName)).toBeOnTheScreen();
  });

  test('what was done, then the next move, then the rest (K-1556)', async () => {
    await doBench();
    // K-1585: the move done and what comes next are the page's; the bar is at the foot.
    expect(order('set-rows', 'form-check', 'up-next', 'rest-between')).toEqual(['set-rows', 'form-check', 'up-next', 'rest-between']);
  });

  test("the move done's dot shows its sets, with the rest over Next", async () => {
    await doBench();
    await fireEvent.press(screen.getByRole('button', { name: /^Bench press, / }));
    expect(screen.getByTestId('set-rows')).toBeOnTheScreen();
    expect(within(screen.getByTestId('dock')).getByTestId('rest-between')).toBeOnTheScreen();
    expect(within(screen.getByTestId('dock')).getByTestId('rest-steps')).toBeOnTheScreen(); // K1 (K-1585): the same bar on every page
  });

  // Codex review of K-1440: from the next move's dot back to the move done, its sets on the first tap.
  test("from the next move's dot, the move done's dot opens its sets at once", async () => {
    await doBench();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${rowName}, `) }));
    await fireEvent.press(screen.getByRole('button', { name: /^Bench press, / }));
    expect(screen.getByTestId('set-rows')).toBeOnTheScreen();
  });

  test('a pause ends it, and it does not come back with Resume', async () => {
    await doBench();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.pauseLabel') }));
    expect(screen.queryByTestId('rest-between')).toBeNull();
    await fireEvent.press(within(screen.getByTestId('session-header')).getByRole('button', { name: t('workout.resumeLabel') }));
    expect(screen.queryByTestId('rest-between')).toBeNull();
  });
});

// K-1444 (ADR-243, the founder in the gym: the rest's sound was in Settings, and he never found it).
describe('the rest sound from the rest (K-1444)', () => {
  const toRest = async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
  };
  // K1 (K-1585): the speaker stood beside -15 / +15; the bar has room for the clock and three buttons, so its switch is a tap away.
  const openSheet = async () => fireEvent.press(screen.getByTestId('rest-clock'));

  test('the clock\'s sheet says whether the sound is on; a tap turns it on and sets this rest again', async () => {
    await toRest();
    await openSheet();
    const speaker = screen.getByRole('switch', { name: t('workout.rest.soundToggle') });
    expect(speaker).not.toBeChecked();
    const starts = mockServices.restAlert.start.mock.calls.length;
    await fireEvent.press(speaker);
    await waitFor(() => expect(mockServices.restSound.turnOn).toHaveBeenCalled());
    await waitFor(() => expect(mockServices.restAlert.start.mock.calls.length).toBeGreaterThan(starts));
    expect(mockServices.restSound.offered).toHaveBeenCalled();
  });

  test('on, a tap turns it off', async () => {
    mockRestSound = true;
    await toRest();
    await openSheet();
    const speaker = screen.getByRole('switch', { name: t('workout.rest.soundToggle') });
    expect(speaker).toBeChecked();
    await fireEvent.press(speaker);
    await waitFor(() => expect(mockServices.restSound.set).toHaveBeenCalledWith(false));
  });

  test('the first rest of someone who never touched it offers it once; Not now ends the offer, Turn on turns it on', async () => {
    mockRestSoundOffer = true;
    await toRest();
    const offer = within(screen.getByTestId('rest-sound-offer'));
    expect(offer.getByText(t('workout.rest.offerTitle'))).toBeOnTheScreen();
    await fireEvent.press(offer.getByRole('button', { name: t('workout.rest.offerNo') }));
    expect(mockServices.restSound.offered).toHaveBeenCalled();
    expect(mockServices.restSound.turnOn).not.toHaveBeenCalled();
    await fireEvent.press(offer.getByRole('button', { name: t('workout.rest.offerYes') }));
    await waitFor(() => expect(mockServices.restSound.turnOn).toHaveBeenCalled());
  });

  test('on where iOS keeps the tones from playing: said under the speaker, with the way to iOS Settings', async () => {
    mockServices.restSound.turnOn.mockImplementationOnce(async () => ({ granted: false, canAskAgain: false }));
    await toRest();
    await openSheet();
    await fireEvent.press(screen.getByRole('switch', { name: t('workout.rest.soundToggle') }));
    mockRestSound = true;
    await fireEvent.press(within(screen.getByTestId('rest-adjust')).getByRole('button', { name: t('workout.rest.moreLabel', { seconds: workoutParams.restAdjustSeconds }) })); // a render with it on
    expect(await screen.findByTestId('rest-sound-blocked')).toBeOnTheScreen();
  });

  // K-1449 (ADR-243 Ek 1): a phone on the bench keeps the app in front during a rest, where the app plays the tones itself.
  test('with the sound on, the screen stays awake while a rest counts, and sleeps again after it; with it off, never', async () => {
    mockRestSound = true;
    await toRest();
    expect(mockAwake.activate).toHaveBeenCalledWith('keel-rest');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.rest.readyLabel', { number: 2 }) }));
    expect(mockAwake.deactivate).toHaveBeenCalledWith('keel-rest');
  });

  test('the tones belong to the rest, played when their moment comes, and the screen sleeps at the end without Ready (Codex review)', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    mockRestSound = true;
    try {
      await toRest();
      const end = Date.now() + workoutParams.restSecondsMin * 1000;
      jest.setSystemTime(end - workoutParams.restWarnSeconds * 1000 + 100);
      await act(async () => jest.advanceTimersByTime(workoutParams.restToneTickMs));
      expect(mockTone.play.mock.calls).toEqual([['soon']]);
      // On another move's card meanwhile: the rest's end tone comes all the same.
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('exercises.one_arm_dumbbell_row.name')}, `) }));
      jest.setSystemTime(end + 100);
      await act(async () => jest.advanceTimersByTime(workoutParams.restToneTickMs));
      expect(mockTone.play.mock.calls).toEqual([['soon'], ['end']]);
      await act(async () => jest.advanceTimersByTime(workoutParams.restToneTickMs));
      expect(mockAwake.deactivate).toHaveBeenCalledWith('keel-rest');
    } finally {
      jest.useRealTimers();
    }
  });

  test('with the sound off, the screen is never held awake', async () => {
    await toRest();
    expect(mockAwake.activate).not.toHaveBeenCalled();
  });

  test('no offer once answered', async () => {
    await toRest();
    expect(screen.queryByTestId('rest-sound-offer')).toBeNull();
  });
});

describe("the rest band and the user's own rest (K-1214)", () => {
  const logFirstSet = async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Log set 1'));
    return within(await screen.findByTestId('rest'));
  };

  test('the recommended band: the clock from 2:00, the band 2-3 min under it, the alert at the low end', async () => {
    const rest = await logFirstSet();
    expect(rest.getByText('2:00')).toBeTruthy();
    // K1 (K-1238, ADR-094 Ek 2): the band says what it is, "Suggested 2-3 min".
    await fireEvent.press(rest.getByTestId('rest-clock')); // K1 (K-1585): on the clock's sheet
    expect(screen.getByTestId('rest-band')).toHaveTextContent(t('workout.rest.suggested', { band: '2-3 min' }));
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), 120);
  });

  test("the user's own value for the move's kind: the clock from it, no band shown, the alert at it", async () => {
    mockRestChoice = { mode: 'CUSTOM', custom: { COMPOUND: 90, ISOLATION: 60 } };
    mockData = { ...mockData, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, kind: 'COMPOUND' as const })) } };
    const rest = await logFirstSet();
    expect(rest.getByText('1:30')).toBeTruthy();
    await fireEvent.press(rest.getByTestId('rest-clock'));
    expect(screen.getByTestId('rest-adjust')).toBeOnTheScreen();
    expect(screen.queryByTestId('rest-band')).toBeNull();
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), 90);
  });

  test('past the high end the clock says so, without blame', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const rest = await logFirstSet();
      await act(async () => {
        jest.setSystemTime(Date.now() + 181_000);
        jest.advanceTimersByTime(1000);
      });
      expect(rest.getByText(t('workout.rest.past', { high: '3:00' }))).toBeTruthy();
      expect(rest.getByText('0:00')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('the rest in the background (K-411)', () => {
  test('a work set starts the rest and its alert, from the moment it was logged; the next set moves it', async () => {
    await show();
    const before = Date.now();
    await fireEvent.press(await screen.findByLabelText('Log set 1'));
    await toSet('Log set 2');
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(1);
    const [since] = mockServices.restAlert.start.mock.calls[0];
    expect(since).toBeGreaterThanOrEqual(before);
    expect(since).toBeLessThanOrEqual(Date.now());
    await fireEvent.press(await toSet('Log set 2'));
    await toSet('Log set 3');
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(2);
  });

  test('leaving the session takes the alert away', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Log set 1'));
    await screen.findByTestId('rest');
    expect(mockServices.restAlert.stop).not.toHaveBeenCalled();
    await screen.unmount();
    expect(mockServices.restAlert.stop).toHaveBeenCalled();
  });

  test('a superset: no alert between partners, one when the round is done', async () => {
    const rowName = t('exercises.one_arm_dumbbell_row.name');
    const typeAndLog = async (button: string) => {
      await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
      await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '20');
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
      await fireEvent.press(screen.getByLabelText(button));
    };
    const rowSide = (side: 'LEFT' | 'RIGHT') => t('workout.logSide', { number: 1, side: t(`workout.sideName.${side}`) });
    await show();
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: rowName }) }));
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(rowSide('LEFT'));
    await typeAndLog(rowSide('LEFT'));
    await toSet(rowSide('RIGHT'));
    expect(mockServices.restAlert.start).not.toHaveBeenCalled();
    await typeAndLog(rowSide('RIGHT'));
    await screen.findByTestId('rest');
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(1);
    // Round 2 begins: Ready (the rest's end) takes the last round's alert away, so it must not sound mid-round.
    const stopsBefore = mockServices.restAlert.stop.mock.calls.length;
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await toSet(t('workout.logSide', { number: 2, side: t('workout.sideName.LEFT') }));
    expect(mockServices.restAlert.stop.mock.calls.length).toBeGreaterThan(stopsBefore);
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(1); // and no new one mid-round
    expect(screen.queryByTestId('rest')).toBeNull(); // and the screen's timer of the last round goes with it
  });
});

describe('the finished session to Apple Health (K-412)', () => {
  test('finished with work in it: one workout, from its start to the finish, under its own id', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Log set 1'));
    await openEnd();
    const before = Date.now();
    await saveFromEnd();
    expect(mockServices.healthWriting.workoutFinished).toHaveBeenCalledTimes(1);
    const [workout] = mockServices.healthWriting.workoutFinished.mock.calls[0] as unknown as [{ id: string; start: Date; end: Date }];
    expect(workout.id).toBe('w1');
    expect(workout.start).toEqual(new Date('2026-09-28T17:00:00Z'));
    expect(workout.end.getTime()).toBeGreaterThanOrEqual(before);
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    expect(finish?.kind === 'finish' && finish.body.endedAt).toBe(workout.end.toISOString()); // the same moment as the finish
  });

  test('a finish the phone could not keep: nothing to write', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText('Log set 1'));
    await openEnd();
    mockRecord.mockImplementation(async (outbound: Outbound) => {
      if (outbound.kind === 'finish') throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
      return keep(outbound);
    });
    await saveFromEnd();
    expect(mockServices.healthWriting.workoutFinished).not.toHaveBeenCalled();
  });

  test('finished before any set: nothing to write', async () => {
    await show();
    await endAndFinish();
    expect(mockServices.healthWriting.workoutFinished).not.toHaveBeenCalled();
  });
});

describe("today's session as the week has it (K-971, K-964, ADR-073 Ek 3): the server's moves, none picked on the phone", () => {
  const withWeek = (session: Partial<Schemas['WeekSession']>) => {
    const week: Schemas['WeekSession'][] = [{ programDayId: 'day-a', date: '2026-09-28', exerciseIds: ['bench_press', 'one_arm_dumbbell_row'], ...session }];
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, week } } };
  };

  test('the short version: only the moves the server lists, and the count is theirs', async () => {
    withWeek({ short: true, exerciseIds: ['bench_press'] });
    await show();
    await screen.findByLabelText('Log set 1');
    expect(dotCount()).toBe(1); // K1 (K-1207): the count was "0 of 1 exercise"; the dots are the count now
    expect(screen.queryByText(t('exercises.one_arm_dumbbell_row.name'))).toBeNull();
  });

  test('the session under way keeps the list of the day it started on, after midnight too (K-961)', async () => {
    // w1 started 2026-09-28; today is later: the list is still that day's.
    withWeek({ short: true, exerciseIds: ['bench_press'] });
    await show();
    await screen.findByLabelText('Log set 1');
    expect(dotCount()).toBe(1); // K1 (K-1207): the count was "0 of 1 exercise"; the dots are the count now
  });

  test('opened on another day than the week has its session on: the day as planned, the short version was for that day only', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    withWeek({ short: true, exerciseIds: ['bench_press'] }); // 2026-09-28, long past
    await show();
    await screen.findByLabelText('Log set 1');
    expect(dotCount()).toBe(2); // K1 (K-1207): the count was "0 of 2 exercises"; the dots are the count now
  });

  test("opened on the server's today (the phone's clock on another day, travelling): today's short version, as the Train card shows it", async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    withWeek({ short: true, exerciseIds: ['bench_press'] });
    mockData = { ...mockData, program: { state: 'ready', value: { ...(mockData.program as { value: Schemas['Program'] }).value, today: '2026-09-28' } } };
    await show();
    await screen.findByLabelText('Log set 1');
    expect(dotCount()).toBe(1); // K1 (K-1207): the count was "0 of 1 exercise"; the dots are the count now
  });

  test("a move swapped for today stands in its place and starts with no target; the move it replaced is not in the session", async () => {
    const DB = { id: 'dumbbell_bench_press', nameKey: 'exercises.dumbbell_bench_press.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, DB] } };
    withWeek({
      exerciseIds: ['dumbbell_bench_press', 'one_arm_dumbbell_row'],
      swaps: [{ insteadOf: 'bench_press', exercise: { exerciseId: 'dumbbell_bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1 } }],
    });
    await show();
    expect((await screen.findAllByText(t('exercises.dumbbell_bench_press.name'))).length).toBeGreaterThan(0);
    expect(screen.queryByText('Bench press')).toBeNull();
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe(''); // no target, no history of its own
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '24');
    await fireEvent.press(screen.getByLabelText('Log set 1'));
    expect(sets()[0].body).toMatchObject({ exerciseId: 'dumbbell_bench_press', loadKg: 24 });
  });
});

describe('the focus mode session (K-971, ADR-075 #1-#2, ADR-070 #4)', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const dot = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}, `) });
  const clock = () => screen.getByTestId('session-clock').props.children as string;
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  const rowSide = (number: number, side: 'LEFT' | 'RIGHT') => t('workout.logSide', { number, side: t(`workout.sideName.${side}`) });
  const typeAndLog = async (button: string) => {
    await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '20');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
    await fireEvent.press(await screen.findByLabelText(button));
  };

  // K1 (K-1510, ADR-094 Ek 10; Levent 11 Dec: "switches straight to a dark theme, a bit silly"): was "dark whatever the appearance
  // picked, with light status bar text". The session takes the person's theme like every screen.
  test.each(['light', 'dark'] as const)('in the %s theme picked, the page is that theme\'s, with no status bar of its own', async (scheme) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <WorkoutScreen />
      </ThemeProvider>,
    );
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.getByTestId('screen')).toHaveStyle({ backgroundColor: palettes[scheme].background });
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toHaveStyle({ backgroundColor: palettes[scheme].cta }); // K1 (K-1585): a tick, no words to read the ink of; its ink is set-grid.test.tsx's
    expect(mockStatusBar).not.toHaveBeenCalled();
  });

  test('a session opened from a day starts at 0:00: the last workout, finished, is not carried over', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(clock()).toBe('0:00');
  });

  test('its first set keeps the moment the session was opened as its start, so the time runs on without a jump', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    jest.useFakeTimers({ advanceTimers: true });
    try {
      const opened = Date.now();
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      // A minute and a half of warming up before the first set.
      jest.setSystemTime(opened + 90_000);
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      await toSet(t('workout.log', { number: 2 }));
      await act(async () => jest.advanceTimersByTime(1000));
      const workout = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'workout');
      const startedAt = workout?.kind === 'workout' ? Date.parse(workout.body.startedAt) : NaN;
      expect(startedAt).toBeGreaterThanOrEqual(opened);
      expect(startedAt).toBeLessThan(opened + 5_000);
      expect(clock()).toMatch(/^1:3\d$/);
    } finally {
      jest.useRealTimers();
    }
  });

  test('a session open past the server closing it (unfinished_session_close_hours) shows no time: its end is K-972', async () => {
    const hours = workoutParams.unfinishedSessionCloseHours;
    mockRecords = [...lastWeek(), record('workout', 'w2', { clientId: 'w2', startedAt: minutesAgo(hours * 60 + 5), programDayId: 'day-a' })];
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('session-clock')).toBeNull();
  });

  test('the keyboard does not hide the dock: the page and the dock rise above it', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    // The rise itself (iOS padding) is the device's to show; here, that the page and what stands at its foot are inside what rises.
    // K1 (K-1585): during a set that is the number pad, in the dock's place; the tick is in the set's row.
    await openBox('load');
    const avoiding = within(screen.getByTestId('keyboard-avoiding'));
    expect(avoiding.getByTestId('keypad')).toBeOnTheScreen();
    expect(avoiding.getByTestId('session-scroll')).toBeOnTheScreen();
  });

  // K1 (K-1510, ADR-094 Ek 10): was "the light status bar is only while the session is in front". No forced status bar at all now,
  // in front or behind a screen opened from it: the app's theme holds it.
  test('no status bar of its own, in front or behind a screen opened from it', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(mockStatusBars.mounted).toBe(0);
    await act(async () => mockBlur?.());
    expect(mockStatusBars.mounted).toBe(0);
  });

  // K1 (K-1207): was K-1048's "the rest takes room only while it shows: no slot"; then the rest was the page itself.
  // K1 (K-1585, ADR-288 §3): it is a bar at the foot, there only while it runs, and the page under it stays.
  test('the rest takes room at the foot only while it runs; the page stays', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('rest-slot')).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    expect(within(screen.getByTestId('dock')).getByTestId('rest')).toBeOnTheScreen();
    expect(within(screen.getByTestId('session-scroll')).getByTestId('set-rows')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /ready for set/ }));
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(screen.queryByTestId('rest-slot')).toBeNull();
  });

  test("the superset link is a row of the move's More menu, with the move and not over the set (K-1047)", async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByRole('button', { name: t('superset.link') })).toBeNull(); // closed: one row of links
    await openMore();
    expect(within(screen.getByTestId('more-sheet')).getByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
  });

  test('in a superset the round goes back to the partner, not to the next move of the day', async () => {
    const RAISE = { id: 'lateral_raise', nameKey: 'exercises.lateral_raise.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    const three = { ...DAY, exercises: [...DAY.exercises, { exerciseId: 'lateral_raise', baseSets: 2, sets: 2, reps: { min: 10, max: 15 }, targetRir: 1 }] };
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [three] } }, exercises: { state: 'ready', value: [...EXERCISES, RAISE] } };
    await show();
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: t('exercises.lateral_raise.name') }) }));
    // In the round it is the partner's turn: after the bench and the raise, the bench, not the day's next move (the row).
    // K1 (K-1585): said by the page itself under the rest, the bench's own; it was a line on the rest's page.
    expect(screen.queryByTestId('up-next')).toBeNull();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await waitFor(() => expect(sets()).toHaveLength(1));
    await fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '10');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '12');
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    expect(within(screen.getByTestId('move-head')).getByText('Bench press')).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('each dot stays a full-height touch target, and the dots share one line, never wrapped (ADR-087 #3)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(dot('Bench press')).toHaveStyle({ minHeight: tokens.size.touch, flex: 1 });
    expect(screen.getByTestId('move-dots')).not.toHaveStyle({ flexWrap: 'wrap' });
  });

  test('opened again (the app closed mid-session), the session goes on: its real time, its sets done, the next set', async () => {
    mockRecords = [
      ...lastWeek(),
      record('workout', 'w2', { clientId: 'w2', startedAt: minutesAgo(12), programDayId: 'day-a' }),
      record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 7, rir: 1, side: 'BOTH' }, 'w2'),
    ];
    await show();
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(clock()).toMatch(/^12:0\d$/);
    // K1 (K-1238, ADR-094 Ek 2): the sets are rows of their own, the one done with its mark, no longer a folded line.
    // K1 (K-1585): the weight and the reps stand in their own cells.
    for (const cell of ['62.5', '7']) expect(within(screen.getByTestId('set-done')).getByText(cell)).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.doneSet', { number: 1, set: '62.5 kg × 7', left: '1' }))).toBeOnTheScreen();
    expect(setSaid()).toContain(t('workout.setOf', { number: 2, count: 3 }));
  });

  // K1 (K-1207; Evre 7 C2 had Hevy's PREVIOUS beside the numbers): the second line saying what the same set was last time is gone from the
  // set card, as the "Last:" beside the target is: the target line is the one number to make, and the server's best set of last time
  // is said with it to a screen reader. What the person reads in their own unit stays: a lb person's target reads on the rack.
  test('there is no PREVIOUS line on the card: the target line is the one number to make', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('previous-set')).toBeNull();
    expect(screen.queryByText(t('workout.previous'))).toBeNull();
    expect(screen.queryByText('57.5 kg × 8')).toBeNull();
  });

  test('a lb person reads the target to the nearest 5 lb (62.5 kg is 137.8 lb to the decimal, 140 lb on a rack)', async () => {
    mockUnits = 'IMPERIAL';
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    // K1 (K-1585): the target's numbers are the boxes', its words the line's label.
    expect(String(screen.getByTestId('goal').props.accessibilityLabel)).toContain('140 lb × 6');
    expect(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.lbUnit') })).props.value).toBe('140');
  });

  test('a set kept is felt once (a light tick)', async () => {
    const tick = jest.spyOn(haptics, 'setDone');
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(tick).toHaveBeenCalledTimes(1);
    tick.mockRestore();
  });

  // Evre 7 C2 (the walk: "the timer bar pushes the set card down ~55 pt, taps land on the wrong target"): the rest is the dock's first
  // line, so it comes and goes at the foot and the set card above it never moves; it counts DOWN, with 15 seconds a tap either way.
  // K1 (K-1585, ADR-288 §3): was "in the page, with Ready in the dock" (K-1207). The whole rest is the dock's: its clock, 15 seconds, Skip.
  test('the rest counts down from the band in the dock, with Skip beside its clock', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    expect(within(screen.getByTestId('dock')).getByTestId('rest')).toBeOnTheScreen();
    expect(within(screen.getByTestId('session-scroll')).queryByTestId('rest')).toBeNull();
    expect(within(screen.getByTestId('rest')).getByText('2:00')).toBeTruthy();
    expect(within(screen.getByTestId('dock')).getByRole('button', { name: /ready for set/ })).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toContain('2:00-3:00');
  });

  test('past its end the rest says so calmly and waits (no negative time, nothing blames a longer rest)', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
      await screen.findByTestId('rest');
      await act(async () => jest.advanceTimersByTime((workoutParams.restSecondsMin + 30) * 1000));
      const rest = within(screen.getByTestId('rest'));
      expect(rest.getByText('0:00')).toBeTruthy();
      expect(rest.getByText(t('workout.rest.over'))).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test('the rest is in the fixed dock, no overlay on the page; the next set stays in the scrolled page', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    const page = screen.getByTestId('session-scroll');
    expect(within(page).queryByTestId('rest')).toBeNull(); // K1 (K-1585, ADR-288 §3)
    expect(screen.getByTestId('rest')).not.toHaveStyle({ position: 'absolute' });
    expect(within(screen.getByTestId('dock')).getByRole('button', { name: /ready for set 2/ })).toBeOnTheScreen();
    expect(within(page).getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('the rest can be ended with Ready: its timer and its alert go', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    mockServices.restAlert.stop.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: /ready for set/ }));
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.stop).toHaveBeenCalled();
  });

  // K1 (K-1370, ADR-170): was "no rest comes up after a move's last set" (and the alert after sets 1 and 2 only). The move done keeps its
  // card and Next; the rest before the next move counts over Next (its own line, not the dial), and after the day's last move none.
  test("C4: after a move's last set the move keeps its card; Next names the next move, and after the last move, Finish", async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    const next = await screen.findByRole('button', { name: t('workout.next', { name: rowName }) });
    expect(screen.queryByTestId('rest')).toBeNull(); // not the dial: the move done has the screen
    expect(screen.getByTestId('rest-between')).toBeOnTheScreen();
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(3); // after sets 1 and 2, and before the next move
    expect(screen.queryByLabelText(t('workout.log', { number: 1 }))).toBeNull(); // the bench stays on screen, done
    await fireEvent.press(next);
    await typeAndLog(rowSide(1, 'LEFT'));
    await typeAndLog(rowSide(1, 'RIGHT'));
    await typeAndLog(rowSide(2, 'LEFT'));
    await typeAndLog(rowSide(2, 'RIGHT'));
    expect(await within(screen.getByTestId('dock')).findByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(screen.queryByTestId('rest-between')).toBeNull(); // the day's last move: no move left to rest before
  });

  test('up next names the move after this one once this one is done (Next is the dock); not during a set, nor between its sets (K-1207)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('up-next')).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    expect(screen.queryByTestId('up-next')).toBeNull();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    await screen.findByRole('button', { name: t('workout.next', { name: rowName }) });
    const upNext = within(screen.getByTestId('up-next'));
    expect(upNext.getByText(rowName)).toBeOnTheScreen();
    expect(upNext.getByText(t('workout.upNext'))).toBeOnTheScreen();
  });

  test('a dot for each move says its name and where it stands; the one under way is selected, a tap picks another', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(dot('Bench press')).toBeSelected();
    expect(dot(rowName)).not.toBeSelected();
    expect(screen.getByLabelText(t('workout.dot', { name: rowName, status: t('workout.sets', { count: 2 }) }))).toBeOnTheScreen();
    await fireEvent.press(dot(rowName));
    expect(screen.getByLabelText(rowSide(1, 'LEFT'))).toBeOnTheScreen();
  });

  test("the target line: the server's next set to beat, and last time's best", async () => {
    const withBest = { ...DAY, exercises: [{ ...DAY.exercises[0], lastBestSet: { loadKg: 60, reps: 8, rir: 1 } }, DAY.exercises[1]] };
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [withBest] } } };
    await show();
    const goal = await screen.findByTestId('goal');
    // K1 (K-1207): one line, the number to make; what kind of target it is and last time's best are for a screen reader.
    // K1 (K-1585): the number to make is in the boxes, ready to log; the line shows the plan's reps.
    expect(goal).toHaveTextContent(t('workout.goal.reps', { reps: '6-10' }));
    expect([screen.getByLabelText('Weight (kg)').props.value, screen.getByLabelText('Reps').props.value]).toEqual(['62.5', '6']);
    expect(goal.props.accessibilityLabel).toBe([t('workout.goal.beat'), '62.5 kg × 6', t('workout.goal.last', { set: '60 kg × 8' })].join('. '));
    expect(screen.queryByText(t('workout.goal.beat'))).toBeNull();
    expect(screen.queryByText(t('workout.goal.last', { set: '60 kg × 8' }))).toBeNull();
  });

  test('with a load to start from and no session before: start here, over the range', async () => {
    await show();
    const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
    expect(said).toContain(t('workout.goal.start'));
    expect(said).toContain('62.5 kg × 6-10'); // K1 (K-1585): the weight is in the box, the range on the line
    expect(goalNode).toHaveTextContent(t('workout.goal.reps', { reps: '6-10' }));
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
  });

  test('no load known: the range alone', async () => {
    await show();
    await pickMove(rowName);
    const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
    expect(said).toContain(t('workout.goal.first'));
    expect(goalNode).toHaveTextContent(t('workout.goal.reps', { reps: '8-12' }));
  });

  describe('the weight and the reps: steppers, or typed', () => {
    const load = () => screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') }));
    const reps = () => screen.getByLabelText(t('workout.repsLabel'));

    test('without a gym, a step is the smallest pair of plates either way; the reps one at a time', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await step('moreLoad');
      expect(load().props.value).toBe('65');
      await step('lessLoad');
      await step('lessLoad');
      expect(load().props.value).toBe('60');
      await step('moreReps');
      expect(reps().props.value).toBe('7');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 60, reps: 7 });
    });

    test('at a gym with no small plates a step goes to the next load it makes; any weight can still be typed', async () => {
      const GYM = { barKg: 20, platesKg: [20, 10, 5], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} };
      const BARBELL = EXERCISES.map((m) => ({ ...m, equipment: m.id === 'bench_press' ? 'BARBELL' : 'DUMBBELL' })) as Schemas['Exercise'][];
      const at100 = { ...DAY, exercises: [{ ...DAY.exercises[0], nextLoadKg: 100 }, DAY.exercises[1]] };
      mockData = { ...mockData, exercises: { state: 'ready', value: BARBELL }, gym: GYM, program: { state: 'ready', value: { ...PROGRAM, days: [at100] } } };
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await step('moreLoad');
      expect(load().props.value).toBe('110');
      await step('lessLoad');
      expect(load().props.value).toBe('100');
      await step('lessLoad');
      expect(load().props.value).toBe('90');
      await fireEvent.changeText(load(), '102.5');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 102.5 });
    });

    test("the weight as everywhere else: 75, not 75.0", async () => {
      const at75 = { ...DAY, exercises: [{ ...DAY.exercises[0], nextLoadKg: 75 }, DAY.exercises[1]] };
      mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [at75] } } };
      await show();
      expect((await screen.findByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') }))).props.value).toBe('75');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 75 });
    });

    test('less and more are drawn, not typed characters; VoiceOver says what they do', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      for (const which of ['lessLoad', 'moreLoad', 'lessReps', 'moreReps'] as const) {
        await openBox(which.endsWith('Load') ? 'load' : 'reps'); // K1 (K-1585): the number pad's
        expect(within(screen.getByRole('button', { name: stepName(which) })).queryByText(/./)).toBeNull();
      }
    });

    test('a lb user at a kg gym: each less goes down a load the gym makes, and what is logged is that load', async () => {
      mockUnits = 'IMPERIAL';
      const GYM = { barKg: 20, platesKg: [20, 10, 5, 2.5, 1.25], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} };
      const BARBELL = EXERCISES.map((m) => ({ ...m, equipment: m.id === 'bench_press' ? 'BARBELL' : 'DUMBBELL' })) as Schemas['Exercise'][];
      const at = { ...DAY, exercises: [{ ...DAY.exercises[0], nextLoadKg: 102.5 }, DAY.exercises[1]] };
      mockData = { ...mockData, exercises: { state: 'ready', value: BARBELL }, gym: GYM, program: { state: 'ready', value: { ...PROGRAM, days: [at] } } };
      const lb = () => screen.getByLabelText(t('workout.loadLabel', { unit: t('units.lbUnit') }));
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(lb().props.value).toBe('225');
      await step('lessLoad');
      expect(lb().props.value).toBe('220'); // 100 kg
      await step('lessLoad');
      expect(lb().props.value).toBe('215'); // 97.5 kg
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 97.5 });
    });

    test("a metric user at a gym of lb dumbbells: more moves on, and what is logged is the dumbbell, not the rounded number", async () => {
      const LB_DB = { barKg: null, platesKg: [], dumbbellsKg: [11.34, 13.61, 15.88], stackStepKg: null, machineStepsKg: {} };
      const DUMBBELLS = EXERCISES.map((m) => ({ ...m, equipment: 'DUMBBELL' })) as Schemas['Exercise'][];
      const at = { ...DAY, exercises: [{ ...DAY.exercises[0], nextLoadKg: 11.34 }, DAY.exercises[1]] };
      mockData = { ...mockData, exercises: { state: 'ready', value: DUMBBELLS }, gym: LB_DB, program: { state: 'ready', value: { ...PROGRAM, days: [at] } } };
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(load().props.value).toBe('11.3');
      await step('moreLoad');
      expect(load().props.value).toBe('13.6');
      await step('moreLoad');
      expect(load().props.value).toBe('15.9');
      await step('lessLoad');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 13.61 });
    });

    test('reps typed past the most a set takes: less brings them down to it', async () => {
      await show();
      await fireEvent.changeText(await screen.findByLabelText(t('workout.repsLabel')), '999');
      await step('lessReps');
      expect(reps().props.value).toBe(String(workoutParams.maxReps));
    });

    test('fewer reps stops at one', async () => {
      await show();
      await fireEvent.changeText(await screen.findByLabelText(t('workout.repsLabel')), '1');
      await openBox('reps');
      expect(screen.getByRole('button', { name: stepName('lessReps') })).toBeDisabled();
    });

    // K1 (K-1238; 9b, ADR-094 Ek 2 #1): "Reps left in the tank" over 0, 1 and 2+, none picked for the person; the aim is still the
    // hint of the row's own name, which a screen reader reaches.
    test('reps left in the tank: 0, 1 and 2+, none of them picked until the person picks, the aim said by its name', async () => {
      await show();
      await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
      await toSet(t('workout.log', { number: 2 })); // K1 (K-1585): the first set of three that asks
      expect(screen.getByText(t('workout.rir.title'))).toBeOnTheScreen();
      expect(aimSaid()).toBe(t('workout.targetRir', { max: 1 }));
      for (const choice of ['0', '1', '2+']) expect(screen.getByRole('button', { name: choice })).not.toBeSelected();
      // Logging is not held back for it (Levent, 26 Nov: "it goes empty").
      expect(screen.getByRole('button', { name: t('workout.log', { number: 2 }) })).toBeEnabled();
    });

    test('left alone the set goes without reps left; picked, the pick; the next set starts with none picked again', async () => {
      await show();
      await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).not.toHaveProperty('rir');
      await toSet(t('workout.log', { number: 2 }));
      for (const choice of ['0', '1', '2+']) expect(screen.getByRole('button', { name: choice })).not.toBeSelected();
      await fireEvent.press(screen.getByRole('button', { name: '2+' }));
      expect(screen.getByRole('button', { name: '2+' })).toBeSelected();
      expect(screen.getByRole('button', { name: '1' })).not.toBeSelected();
      await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
      expect(sets()[1].body).toMatchObject({ rir: 2 });
      await toSet(t('workout.log', { number: 3 }));
      for (const choice of ['0', '1', '2+']) expect(screen.getByRole('button', { name: choice })).not.toBeSelected();
    });
  });
});

describe('Pause and Resume (K-972, ADR-075 #5): the time stops, and goes on from where it stopped', () => {
  const clockSeconds = () => {
    const [minutes, seconds] = (screen.getByTestId('session-clock').props.children as string).split(':').map(Number);
    return minutes * 60 + seconds;
  };
  const open = (minutes: number) => {
    const startedAt = new Date(Date.now() - minutes * 60_000).toISOString();
    mockRecords = [...lastWeek(), record('workout', 'w2', { clientId: 'w2', startedAt, programDayId: 'day-a' })];
    return Date.parse(startedAt);
  };
  const pause = () => fireEvent.press(screen.getByRole('button', { name: t('workout.pauseLabel') }));
  const resume = () => fireEvent.press(within(screen.getByTestId('session-header')).getByRole('button', { name: t('workout.resumeLabel') }));
  const tick = async (ms: number) => {
    jest.setSystemTime(Date.now() + ms);
    await act(async () => jest.advanceTimersByTime(1000));
  };

  test('paused, the time stands still; resumed, it goes on from there', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      open(5);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await pause();
      const stopped = clockSeconds();
      await tick(60_000);
      expect(clockSeconds()).toBe(stopped);
      await resume();
      await tick(5_000);
      expect(clockSeconds() - stopped).toBeGreaterThanOrEqual(5);
      expect(clockSeconds() - stopped).toBeLessThan(10);
    } finally {
      jest.useRealTimers();
    }
  });

  test('paused is plain to see, the rest ends with its alert, and the pause is kept with its workout', async () => {
    open(5);
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    mockServices.restAlert.stop.mockClear();
    await pause();
    expect(within(screen.getByTestId('rest-slot')).getByText(t('workout.paused'))).toBeOnTheScreen();
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.stop).toHaveBeenCalled();
    expect(within(screen.getByTestId('session-header')).getByRole('button', { name: t('workout.resumeLabel') })).toBeOnTheScreen();
    expect(mockPause).toEqual({ workout: 'w2', pause: { pausedAt: expect.any(Number), pausedMs: 0 } });
    await resume();
    expect(screen.queryByText(t('workout.paused'))).toBeNull();
    expect(mockPause?.pause.pausedAt).toBeNull();
  });

  test('closed while paused, the session opens paused, its time where it stopped', async () => {
    const startedAt = open(12);
    mockPause = { workout: 'w2', pause: { pausedAt: startedAt + 2 * 60_000, pausedMs: 0 } };
    await show();
    await screen.findByText(t('workout.paused'));
    expect(clockSeconds()).toBe(120);
  });

  test('a pause of another workout is not this one\'s', async () => {
    open(3);
    mockPause = { workout: 'w0', pause: { pausedAt: Date.now() - 60_000, pausedMs: 0 } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByText(t('workout.paused'))).toBeNull();
  });

  test('a set logged while paused means the session goes on: it resumes', async () => {
    open(5);
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await pause();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByText(t('workout.paused'))).toBeNull();
    expect(mockPause?.pause.pausedAt).toBeNull();
  });

  test('paused before the first set and still paused: the first set starts the workout with the pause kept, then goes on', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      mockRecords = lastWeek();
      mockParams = { day: 'day-a' };
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await pause();
      jest.setSystemTime(Date.now() + 30_000);
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      await toSet(t('workout.log', { number: 2 }));
      const workout = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'workout');
      expect(mockPause?.workout).toBe(workout?.kind === 'workout' ? workout.body.clientId : 'none');
      expect(mockPause?.pause.pausedAt).toBeNull();
      expect(mockPause?.pause.pausedMs).toBeGreaterThanOrEqual(30_000);
      expect(mockPause?.pause.pausedMs).toBeLessThan(35_000);
    } finally {
      jest.useRealTimers();
    }
  });

  test('resumed, a rest the pause ended does not come back, nor its alert', async () => {
    open(5);
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(1);
    await pause();
    await resume();
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.start).toHaveBeenCalledTimes(1);
  });

  test('paused while the set is being kept: no rest starts inside the pause', async () => {
    open(5);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mockRecord.mockImplementationOnce(async (outbound: Outbound) => {
      await gate;
      return keep(outbound);
    });
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await pause();
    await act(async () => release());
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.start).not.toHaveBeenCalled();
    expect(screen.getByText(t('workout.paused'))).toBeOnTheScreen();
  });

  test('a warm-up logged while paused: the session goes on', async () => {
    open(5);
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await pause();
    await fireEvent.press(screen.getByText('Log warm-up 1'));
    await screen.findByText('Log warm-up 2');
    expect(screen.queryByText(t('workout.paused'))).toBeNull();
  });

  test('one Resume, the header\'s, a full touch target; the paused line only says so', async () => {
    open(5);
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.getByRole('button', { name: t('workout.pauseLabel') })).toHaveStyle({ minHeight: tokens.size.touch });
    await pause();
    expect(within(screen.getByTestId('rest-slot')).queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('button', { name: t('workout.resumeLabel') })).toHaveLength(1);
  });

  test('pausing and resuming are said (K-815), and the time says it is paused', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      open(5);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await pause();
      expect(said).toHaveBeenLastCalledWith(t('workout.paused'));
      const time = screen.getByTestId('session-clock').props.children as string;
      expect(screen.getByLabelText(t('workout.clock.pausedLabel', { time }))).toBeOnTheScreen();
      await resume();
      expect(said).toHaveBeenLastCalledWith(t('workout.resumed'));
    } finally {
      said.mockRestore();
    }
  });

  test('resumed, the time goes on from where it stood: it never steps back to a tick before', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      open(5);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await pause();
      const stopped = clockSeconds();
      jest.setSystemTime(Date.now() + 60_000); // no tick in between
      await resume();
      await act(async () => jest.advanceTimersByTime(0));
      expect(clockSeconds()).toBe(stopped);
    } finally {
      jest.useRealTimers();
    }
  });

  test('back in front after a while, the time is the real one at once', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    jest.useFakeTimers({ advanceTimers: true });
    try {
      open(5);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      const before = clockSeconds();
      jest.setSystemTime(Date.now() + 10 * 60_000); // the app was away: no tick
      const onChange = listen.mock.calls.map(([, handler]) => handler).at(-1);
      await act(async () => onChange?.('active'));
      expect(clockSeconds() - before).toBeGreaterThanOrEqual(600);
      expect(clockSeconds() - before).toBeLessThan(605);
    } finally {
      jest.useRealTimers();
      // Not restored: AppState's listener is jest-expo's mock, and restoring it would leave it returning nothing.
    }
  });
});

describe('Skip set and Skip move (K-972, ADR-075 #5): nothing is sent, no catch-up, and both can be undone', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const skipSet = () => more(t('workout.skipSetLabel'));
  const dot = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}, `) });
  const skipMove = (name: string) => more(t('workout.skipMoveLabel', { name }));

  test('a set skipped is a grey Skipped row, never a set; the next set is under way, with no rest', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    // K1 (K-1238, ADR-094 Ek 2): the Skipped row is one of the move's set rows, not a folded line.
    expect(within(screen.getByTestId('set-rows')).getByText(t('workout.skipped'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.skippedSet', { number: '1' }))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(sets()).toEqual([]);
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(screen.getByText(t('workout.setSkipped'))).toBeOnTheScreen();
  });

  test('undone, the skipped set is the one under way again', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
    expect(screen.queryByTestId('done-summary')).toBeNull();
    expect(screen.queryByLabelText(t('workout.skippedSet', { number: '1' }))).toBeNull();
  });

  test("the move's last set skipped: no rest, Next names the next move (C4)", async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await toSet(t('workout.log', { number: 3 }));
    await skipSet();
    expect(await screen.findByRole('button', { name: t('workout.next', { name: rowName }) })).toBeOnTheScreen();
    expect(screen.queryByTestId('rest')).toBeNull();
  });

  test('a move skipped: its dot says so, the next move comes up, nothing is sent; undone, it is back', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipMove('Bench press');
    expect(screen.getByLabelText(t('workout.dot', { name: 'Bench press', status: t('workout.statusSkipped') }))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.logSide', { number: 1, side: t('workout.sideName.LEFT') }))).toBeOnTheScreen();
    expect(screen.getByText(t('workout.moveSkipped'))).toBeOnTheScreen();
    expect(sets()).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(screen.getByLabelText(t('workout.dot', { name: 'Bench press', status: t('workout.sets', { count: 3 }) }))).toBeOnTheScreen();
  });

  // K1 (K-1207): was "Skip set is in the dock under Log set". The dock is Log set alone; both skips are rows of the More sheet.
  test('Log set is the dock alone; Skip set and Skip move are rows of the More sheet', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    // K1 (K-1585): there is no dock during a set; neither skip is anywhere on the page.
    expect(screen.queryByRole('button', { name: t('workout.skipSetLabel') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('workout.skipMoveLabel', { name: 'Bench press' }) })).toBeNull();
    await openMore();
    const sheet = within(screen.getByTestId('more-sheet'));
    expect(sheet.getByRole('button', { name: t('workout.skipSetLabel') })).toBeOnTheScreen();
    expect(sheet.getByRole('button', { name: t('workout.skipMoveLabel', { name: 'Bench press' }) })).toBeOnTheScreen();
  });

  test('a move outside the plan has no set to skip: there is no count', async () => {
    const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
    await show();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.lat_pulldown.name') }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
    await openMore();
    expect(screen.queryByRole('button', { name: t('workout.skipSetLabel') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('workout.skipMoveLabel', { name: 'Lat pulldown' }) })).toBeNull();
  });

  test('in a superset a set skipped brings up the partner, as a set logged does', async () => {
    await show();
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: rowName }) }));
    await skipSet();
    expect(await toSet(t('workout.logSide', { number: 1, side: t('workout.sideName.LEFT') }))).toBeOnTheScreen();
  });

  test('a one-sided set skipped skips both its sides; its warm-up stays to do', async () => {
    mockRecords = [
      ...lastWeek(),
      record('set', 's9', { clientId: 's9', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, side: 'LEFT' }, 'w0'),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
    ];
    await show();
    await pickMove(rowName);
    await skipSet();
    await openDone();
    expect(screen.getByLabelText(t('workout.skippedSet', { number: `1${t('workout.side.LEFT')}` }))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.skippedSet', { number: `1${t('workout.side.RIGHT')}` }))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.logSide', { number: 2, side: t('workout.sideName.LEFT') }))).toBeOnTheScreen();
    expect(screen.getByText('Log warm-up 1')).toBeOnTheScreen();
  });

  test('after a skip the next set is logged as it is: its own number, the suggestion', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(sets()).toEqual([
      // K1 (K-1238): no reps left picked, none sent.
      { kind: 'set', workoutClientId: 'w1', body: { clientId: expect.any(String), exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, side: 'BOTH' } },
    ]);
  });

  test('a skip is said (K-815); its Undo is a full touch target', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await skipSet();
      expect(said).toHaveBeenLastCalledWith(t('workout.setSkipped'));
      expect(screen.getByRole('button', { name: t('workout.undoLabel') })).toHaveStyle({ minHeight: tokens.size.touch });
    } finally {
      said.mockRestore();
    }
  });

  test('a move skipped and undone: back on that move', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipMove('Bench press');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(dot('Bench press')).toBeSelected();
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  test('a skipped move opened says so, and can be brought back', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipMove('Bench press');
    await fireEvent.press(dot('Bench press'));
    expect(screen.getByText(t('workout.moveIsSkipped'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.bringBack') }));
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  test('skipped before the first set: the workout that set starts keeps the skip', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await toSet(t('workout.log', { number: 3 }));
    const workout = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'workout');
    expect(mockSkips).toEqual({ workout: workout?.kind === 'workout' ? workout.body.clientId : 'none', skips: { bench_press: { sets: [{ side: 'BOTH', set: 0 }], move: false } } });
  });

  test("another workout's skips are not this one's", async () => {
    mockSkips = { workout: 'w0', skips: { bench_press: { sets: [{ side: 'BOTH', set: 0 }], move: false } } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByLabelText(t('workout.skippedSet', { number: '1' }))).toBeNull();
  });

  test('finished, its skips are forgotten', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await skipSet();
    await openEnd();
    await saveFromEnd();
    expect(mockServices.sessionSkips.forget).toHaveBeenCalled();
  });

  test('kept with the workout: opened again, what was skipped still is', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    expect(mockSkips).toEqual({ workout: 'w1', skips: { bench_press: { sets: [{ side: 'BOTH', set: 0 }], move: false } } });
    await screen.unmount();
    await show();
    await toSet(t('workout.log', { number: 2 }));
    await openDone();
    expect(await screen.findByLabelText(t('workout.skippedSet', { number: '1' }))).toBeOnTheScreen();
  });
});

describe('a set done, corrected or deleted in the session (K-972, ADR-075 #5)', () => {
  // K-1207: the sets done are one line until opened; a row is pressed in the open list.
  const editSet = async (number: number, set: string, left = '1') => {
    await openDone();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSet', { number: String(number), set, left }) }));
  };
  const inEditor = () => within(screen.getByTestId('edit-set'));
  const threeDone = () => {
    mockRecords = [
      ...lastWeek(),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
      ...[8, 7, 6].map((reps, i) =>
        record('set', `b${i + 1}`, { clientId: `b${i + 1}`, exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps, rir: 1, side: 'BOTH' }, 'w1'),
      ),
    ];
  };

  test('the second of three corrected: the same set, in its place, its new reps; nothing sent', async () => {
    threeDone();
    await show();
    await pickMove('Bench press');
    await editSet(2, '60 kg × 7');
    expect(inEditor().getByRole('header')).toBeOnTheScreen();
    await fireEvent.press(inEditor().getByRole('button', { name: stepName('moreReps') }));
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.done') }));
    expect(mockServices.workoutEdits.change).toHaveBeenCalledWith('b2', expect.objectContaining({ clientId: 'b2', reps: 8, loadKg: 60 }));
    expect(await screen.findByLabelText(t('workout.doneSet', { number: '2', set: '60 kg × 8', left: '1' }))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.doneSet', { number: '3', set: '60 kg × 6', left: '1' }))).toBeOnTheScreen();
    expect(sets()).toEqual([]);
  });

  test('deleted: said, gone, and Undo brings it back in its place', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      threeDone();
      await show();
      await pickMove('Bench press');
      await editSet(2, '60 kg × 7');
      await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.delete') }));
      expect(await screen.findByText(t('workout.setDeleted'))).toBeOnTheScreen();
      expect(said).toHaveBeenCalledWith(t('workout.setDeleted'));
      expect(screen.getByLabelText(t('workout.doneSet', { number: '2', set: '60 kg × 6', left: '1' }))).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      expect(await screen.findByLabelText(t('workout.doneSet', { number: '2', set: '60 kg × 7', left: '1' }))).toBeOnTheScreen();
    } finally {
      said.mockRestore();
    }
  });

  test('an Undo that fails is said, and offered again', async () => {
    threeDone();
    await show();
    await pickMove('Bench press');
    await editSet(1, '60 kg × 8');
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.delete') }));
    await screen.findByText(t('workout.setDeleted'));
    mockEditFails = Object.assign(new Error('disk'), { name: 'StoreFailed' });
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(await screen.findByText(t('workout.undoFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('workout.undoLabel') })).toBeOnTheScreen();
  });

  test('offline: a connection is needed, nothing is forgotten here', async () => {
    threeDone();
    mockEditFails = new TypeError('Network request failed');
    await show();
    await pickMove('Bench press');
    await editSet(1, '60 kg × 8');
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.delete') }));
    expect(await screen.findByText(t('workout.edit.offline'))).toBeOnTheScreen();
    expect(mockRecords.filter((r) => r.kind === 'set' && r.parentClientId === 'w1')).toHaveLength(3);
  });

  test('a change that fails otherwise (the server refused, the store failed) says so; the set stays', async () => {
    threeDone();
    mockEditFails = Object.assign(new Error('HTTP_500'), { name: 'DeleteRefused' });
    await show();
    await pickMove('Bench press');
    await editSet(1, '60 kg × 8');
    await fireEvent.press(inEditor().getByRole('button', { name: stepName('lessReps') }));
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.done') }));
    expect(await screen.findByText(t('workout.edit.failed'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.doneSet', { number: '1', set: '60 kg × 8', left: '1' }))).toBeOnTheScreen();
  });

  test("the editor is its own move's: another move's dot closes it, and nothing is saved with that move's load", async () => {
    threeDone();
    await show();
    await pickMove('Bench press');
    await editSet(1, '60 kg × 8');
    await pickMove(t('exercises.one_arm_dumbbell_row.name'));
    expect(screen.queryByTestId('edit-set')).toBeNull();
    await pickMove('Bench press');
    expect(screen.queryByTestId('edit-set')).toBeNull();
    expect(mockServices.workoutEdits.change).not.toHaveBeenCalled();
  });

  test('a set logged meanwhile closes the editor, the set being corrected left as it was', async () => {
    threeDone();
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [{ ...DAY.exercises[0], sets: 4 }, DAY.exercises[1]] }] } } };
    await show();
    await toSet(t('workout.log', { number: 4 }));
    await editSet(1, '60 kg × 8');
    expect(screen.getByTestId('edit-set')).toBeOnTheScreen();
    await fireEvent.press(await toSet(t('workout.log', { number: 4 })));
    await screen.findByRole('button', { name: t('workout.next', { name: t('exercises.one_arm_dumbbell_row.name') }) });
    expect(screen.queryByTestId('edit-set')).toBeNull();
  });

  test('a one-sided set is corrected on its side', async () => {
    mockRecords = [
      ...lastWeek(),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
      record('set', 'r1', { clientId: 'r1', exerciseId: 'one_arm_dumbbell_row', setType: 'WORKING', loadKg: 20, reps: 10, rir: 1, side: 'LEFT' }, 'w1'),
    ];
    await show();
    await pickMove(t('exercises.one_arm_dumbbell_row.name'));
    await openDone();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSet', { number: `1${t('workout.side.LEFT')}`, set: '20 kg × 10', left: '1' }) }));
    await fireEvent.press(inEditor().getByRole('button', { name: stepName('lessReps') }));
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.done') }));
    expect(mockServices.workoutEdits.change).toHaveBeenCalledWith('r1', expect.objectContaining({ side: 'LEFT', reps: 9 }));
  });

  test('closed without a change: nothing changes', async () => {
    threeDone();
    await show();
    await pickMove('Bench press');
    await editSet(1, '60 kg × 8');
    await fireEvent.press(inEditor().getByRole('button', { name: t('workout.edit.done') }));
    expect(screen.queryByTestId('edit-set')).toBeNull();
    expect(mockServices.workoutEdits.change).not.toHaveBeenCalled();
  });
});

describe('End: finish and save, fill in the rest later, or discard (K-972, ADR-075 #5, K-998)', () => {
  const end = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.endLabel') }));
  const choose = (key: string) => fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t(key)}`) }));
  const started = (minutes: number) => {
    const startedAt = new Date(Date.now() - minutes * 60_000).toISOString();
    mockRecords = [
      ...lastWeek(),
      record('workout', 'w2', { clientId: 'w2', startedAt, programDayId: 'day-a' }),
      record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, side: 'BOTH' }, 'w2'),
    ];
    return Date.parse(startedAt);
  };

  // K1 (Evre 7 C, the walk: End had a sentence under each choice): the rows are short; what each does is said to VoiceOver (the label).
  test('End offers the three as short rows; what each does is in its spoken label, not written under it', async () => {
    started(20);
    await show();
    await end();
    expect(screen.getByText(t('workout.ending.title'))).toBeOnTheScreen();
    for (const key of ['workout.ending.finishNote', 'workout.ending.laterNote', 'workout.ending.discardNote']) expect(screen.queryByText(t(key))).toBeNull();
    expect(screen.getByRole('button', { name: `${t('workout.ending.finish')}. ${t('workout.ending.finishNote')}` })).toBeOnTheScreen();
    await choose('workout.ending.back');
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('Discard this workout is the menu\'s destructive action: the warning colour as words, no fill (ADR-070 Ek 2 #1)', async () => {
    started(20);
    await show();
    await end();
    const discard = screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.discard')}`) });
    expect(StyleSheet.flatten(discard.props.style).backgroundColor).toBeUndefined();
    expect(within(discard).getByText(t('workout.ending.discard'))).toHaveStyle({ color: palettes.light.warn });
    // The way out is not drawn as the destructive one, and nothing in the menu is a filled primary.
    expect(within(screen.getByRole('button', { name: t('workout.ending.back') })).getByText(t('workout.ending.back'))).not.toHaveStyle({ color: palettes.light.warn });
    await fireEvent.press(discard);
    expect(within(screen.getByRole('button', { name: t('workout.ending.confirm') })).getByText(t('workout.ending.confirm'))).toHaveStyle({ color: palettes.light.warn });
  });

  // 9c-7 (ADR-094 Ek 2 › Uygulama #8, the founder chose "the rare ones as small words"): one primary, the sets not done said in the sheet, so
  // Finish and save asks nothing more before the note.
  test('End: the serif question, the sets not done said, Finish and save the one filled button; the rare ways out are small words', async () => {
    started(20);
    await show();
    await end();
    const sheet = within(screen.getByTestId('end-sheet'));
    expect(sheet.getByText(t('workout.ending.title'))).toHaveStyle({ fontFamily: tokens.face.display.fontFamily });
    expect(sheet.getByText(tp('workout.ending.setsLeft', 4))).toBeOnTheScreen(); // the bench's 2 of 3 and the row's 2 (a set is both its sides)
    const filled = sheet.getAllByRole('button').filter((b) => StyleSheet.flatten(b.props.style)?.backgroundColor === palettes.light.cta);
    expect(filled.map((b) => b.props.accessibilityLabel)).toEqual([`${t('workout.ending.finish')}. ${t('workout.ending.finishNote')}`]);
    for (const key of ['workout.ending.later', 'workout.ending.discard']) {
      const small = sheet.getByRole('button', { name: new RegExp(`^${t(key)}`) });
      expect(StyleSheet.flatten(small.props.style).backgroundColor).toBeUndefined();
    }
  });

  test('Finish and save from End is the finish: no second question or sheet', async () => {
    const alert = answerAlert('keep');
    started(20);
    await show();
    await end();
    await choose('workout.ending.finish');
    expect(alert).not.toHaveBeenCalled();
    expect(mockRecord.mock.calls.map(([o]) => o).filter((o) => o.kind === 'finish')).toHaveLength(1);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/workout-end', params: { workout: 'w2' } });
  });

  test('fill in the rest later: nothing is finished, the session is left open and counts; it says so', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      started(20);
      await show();
      await end();
      await choose('workout.ending.later');
      expect(mockRecord.mock.calls.map(([o]) => o.kind)).not.toContain('finish');
      expect(mockServices.workoutEdits.discard).not.toHaveBeenCalled();
      expect(mockBack).toHaveBeenCalled();
      const laterSaid = t('workout.ending.laterSaid', { hours: workoutParams.unfinishedSessionCloseHours });
      expect(said).toHaveBeenLastCalledWith(laterSaid);
      // The server closes it after unfinished_session_close_hours, not at the end of the week.
      expect(laterSaid).toContain(String(workoutParams.unfinishedSessionCloseHours));
      expect(laterSaid).not.toMatch(/this week/i);
    } finally {
      said.mockRestore();
    }
  });

  test('discard asks once more; kept, nothing changes', async () => {
    started(20);
    await show();
    await end();
    await choose('workout.ending.discard');
    expect(screen.getByRole('button', { name: t('workout.ending.confirm') })).toBeOnTheScreen();
    await choose('workout.ending.keep');
    expect(mockServices.workoutEdits.discard).not.toHaveBeenCalled();
  });

  test('discarded on the phone: the workout and its sets are gone, nothing sent; Undo brings it all back', async () => {
    started(20);
    mockRecords = mockRecords.map((r) => (r.clientId === 'w2' || r.clientId === 'b1' ? { ...r, state: 'PENDING' } : r));
    await show();
    await end();
    await choose('workout.ending.discard');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    expect(await screen.findByText(t('workout.ending.discarded'))).toBeOnTheScreen();
    expect(mockServices.workoutEdits.discard).toHaveBeenCalledWith('w2');
    expect(mockRecords.filter((r) => r.clientId === 'w2' || r.parentClientId === 'w2')).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    const back = mockRecord.mock.calls.map(([o]) => o);
    expect(back.map((o) => o.kind)).toEqual(['workout', 'set']);
    expect(back[1]).toMatchObject({ body: { exerciseId: 'bench_press', loadKg: 60, reps: 8, rir: 1 } });
  });

  test('discarded, the clock stops at the workout\'s time: it does not start again from the screen opening (K-1493); Undo runs it on', async () => {
    started(20);
    mockRecords = mockRecords.map((r) => (r.clientId === 'w2' || r.clientId === 'b1' ? { ...r, state: 'PENDING' } : r));
    await show();
    const minutesOf = () => Number((screen.getByTestId('session-clock').props.children as string).split(':')[0]);
    await end();
    await choose('workout.ending.discard');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    expect(await screen.findByText(t('workout.ending.discarded'))).toBeOnTheScreen();
    // The workout's own time, not 0:00 from the screen's opening, and not said as paused.
    expect(minutesOf()).toBeGreaterThanOrEqual(20);
    expect(screen.getByTestId('session-clock').props.accessibilityLabel).not.toMatch(/paused/);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(minutesOf()).toBeGreaterThanOrEqual(20);
  });

  test('the header of a discarded workout stands still (K-1493)', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-01T06:00:00Z') });
    const pause = { pausedAt: null, pausedMs: 0 };
    const since = Date.now() - 20 * 60_000;
    await render(
      <ThemeProvider scheme="dark">
        <SessionHeader since={since} stoppedAt={Date.now()} onEnd={() => {}} pause={pause} onPause={null} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('session-clock').props.children).toBe('20:00');
    await act(async () => jest.advanceTimersByTime(65_000));
    expect(screen.getByTestId('session-clock').props.children).toBe('20:00');
    jest.useRealTimers();
  });

  test('discarded, the header offers no Finish: there is nothing left to finish', async () => {
    started(20);
    mockRecords = mockRecords.map((r) => (r.clientId === 'w2' || r.clientId === 'b1' ? { ...r, state: 'PENDING' } : r));
    await show();
    await end();
    await choose('workout.ending.discard');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    await screen.findByText(t('workout.ending.discarded'));
    expect(screen.queryByRole('button', { name: t('workout.endLabel') })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(await screen.findByRole('button', { name: t('workout.endLabel') })).toBeOnTheScreen();
  });

  test('discarded once the server has it: deleted there too; Close leaves', async () => {
    started(20);
    mockRecords = mockRecords.map((r) => (r.clientId === 'w2' ? { ...r, serverId: 'srv-w2' } : r));
    await show();
    await end();
    await choose('workout.ending.discard');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    expect(await screen.findByText(t('workout.ending.discarded'))).toBeOnTheScreen();
    expect(mockServices.workoutEdits.discard).toHaveBeenCalledWith('w2');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.close') }));
    expect(mockBack).toHaveBeenCalled();
  });

  test('discarded offline once the server has it: it says a connection is needed and keeps the workout', async () => {
    started(20);
    mockRecords = mockRecords.map((r) => (r.clientId === 'w2' ? { ...r, serverId: 'srv-w2' } : r));
    mockEditFails = new TypeError('Network request failed');
    await show();
    await end();
    await choose('workout.ending.discard');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    expect(await screen.findByText(t('workout.ending.offline'))).toBeOnTheScreen();
    expect(mockRecords.some((r) => r.clientId === 'w2')).toBe(true);
  });

  test('finished after a pause: the time paused goes with it, and Apple Health gets the active time', async () => {
    const startedAt = started(30);
    mockPause = { workout: 'w2', pause: { pausedAt: null, pausedMs: 10 * 60_000 } };
    await show();
    await openEnd();
    await saveFromEnd();
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    expect(finish?.kind === 'finish' && finish.body.pausedSeconds).toBe(600);
    const [workout] = mockServices.healthWriting.workoutFinished.mock.calls[0] as unknown as [{ start: Date; end: Date }];
    expect(workout.start.getTime()).toBe(startedAt);
    const active = workout.end.getTime() - workout.start.getTime();
    expect(active).toBeGreaterThanOrEqual(20 * 60_000);
    expect(active).toBeLessThan(21 * 60_000);
  });

  test('a pause longer than the session itself (a clock set back, a stale copy): never more than its length, and no zero-length workout to Health', async () => {
    const startedAt = started(20);
    mockPause = { workout: 'w2', pause: { pausedAt: null, pausedMs: 60 * 60_000 } };
    await show();
    await openEnd();
    await saveFromEnd();
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    const length = Date.now() - startedAt;
    const sent = finish?.kind === 'finish' ? (finish.body.pausedSeconds ?? -1) : -1;
    expect(sent).toBeGreaterThan(20 * 60 - 10);
    expect(sent).toBeLessThanOrEqual(Math.ceil(length / 1000));
    expect(mockServices.healthWriting.workoutFinished).not.toHaveBeenCalled();
  });

  describe('Fill in the rest later pauses the clock (K-972 review): the time away is not training time', () => {
    const HOURS = 60 * 60_000;
    test('left, it begins a pause kept with its workout', async () => {
      started(20);
      await show();
      await end();
      await choose('workout.ending.later');
      expect(mockPause?.workout).toBe('w2');
      expect(typeof mockPause?.pause.pausedAt).toBe('number');
      expect(Math.abs((mockPause?.pause.pausedAt ?? 0) - Date.now())).toBeLessThan(5_000);
    });

    test('opened again hours later it is paused, and Finish counts only the time before it was left', async () => {
      jest.useFakeTimers({ advanceTimers: true });
      try {
        const startedAt = started(20);
        await show();
        await end();
        await choose('workout.ending.later');
        const left = mockPause?.pause.pausedAt ?? 0;
        await screen.unmount();
        jest.setSystemTime(left + 3.5 * HOURS);
        await show();
        // Paused as it was left: Resume is offered.
        expect(await screen.findByRole('button', { name: t('workout.resumeLabel') })).toBeOnTheScreen();
        await openEnd();
        await saveFromEnd();
        const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
        const sent = finish?.kind === 'finish' ? (finish.body.pausedSeconds ?? 0) : 0;
        expect(sent).toBeGreaterThanOrEqual(3.5 * 3600);
        expect(sent).toBeLessThan(3.5 * 3600 + 10);
        // Health gets the 20 minutes, not the 3 hours 50.
        const [workout] = mockServices.healthWriting.workoutFinished.mock.calls[0] as unknown as [{ start: Date; end: Date }];
        expect(workout.start.getTime()).toBe(startedAt);
        expect(workout.end.getTime() - workout.start.getTime()).toBeLessThan(21 * 60_000);
      } finally {
        jest.useRealTimers();
      }
    });

    test('opened again, a set logged goes on from that tap', async () => {
      jest.useFakeTimers({ advanceTimers: true });
      try {
        started(20);
        await show();
        await end();
        await choose('workout.ending.later');
        const left = mockPause?.pause.pausedAt ?? 0;
        await screen.unmount();
        jest.setSystemTime(left + 3 * HOURS);
        await show();
        await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
        expect(mockPause?.pause.pausedAt).toBeNull();
        expect(mockPause?.pause.pausedMs).toBeGreaterThanOrEqual(3 * HOURS);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('a workout left open past the time the server keeps one (K-961): the server closed it', () => {
    const stale = () => {
      const startedAt = new Date(Date.now() - (workoutParams.unfinishedSessionCloseHours * 60 + 5) * 60_000).toISOString();
      mockRecords = [
        ...lastWeek(),
        record('workout', 'w2', { clientId: 'w2', startedAt, programDayId: 'day-a' }),
        record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, side: 'BOTH' }, 'w2'),
      ];
    };

    test('opened on a day, it does not hold the screen: a new workout starts for that day', async () => {
      stale();
      mockParams = { day: 'day-a' };
      await show();
      await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
      const began = mockRecord.mock.calls.map(([o]) => o).filter((o) => o.kind === 'workout');
      expect(began).toHaveLength(1);
      expect(sets()[0].workoutClientId).toBe(began[0].kind === 'workout' ? began[0].body.clientId : '');
      expect(sets()[0].workoutClientId).not.toBe('w2');
    });

    test('opened to continue it (no day), End offers Finish and Discard only: nothing is left to fill in later', async () => {
      stale();
      await show();
      await end();
      expect(screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.finish')}`) })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.discard')}`) })).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: new RegExp(`^${t('workout.ending.later')}`) })).toBeNull();
    });
  });

  describe('Discard, its question and what it leaves (K-972 review)', () => {
    const discardNow = async () => {
      await end();
      await choose('workout.ending.discard');
      await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    };

    test('it asks the question in words, then the two answers', async () => {
      started(20);
      await show();
      await end();
      await choose('workout.ending.discard');
      expect(screen.getByText(t('workout.ending.discardAsk'))).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: t('workout.ending.confirm') })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: t('workout.ending.keep') })).toBeOnTheScreen();
    });

    test('Discard, Keep it and Close are full touch targets (44 pt), not the small button', async () => {
      started(20);
      await show();
      await end();
      await choose('workout.ending.discard');
      // The medium button, not the small one (about 34 pt): the destructive and the secondary roles are at least size.touch tall by
      // their own minimum height (ADR-070 Ek 2 #1: the old warn is words with no box, so the padding no longer makes the height).
      const touchTall = (name: string) =>
        expect(StyleSheet.flatten(screen.getByRole('button', { name }).props.style).minHeight).toBeGreaterThanOrEqual(tokens.size.touch);
      for (const name of [t('workout.ending.confirm'), t('workout.ending.keep')]) touchTall(name);
      await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
      await screen.findByText(t('workout.ending.discarded'));
      touchTall(t('workout.ending.close'));
    });

    test("discarded, it is said for VoiceOver, and the clock's Pause is not live on the Undo screen", async () => {
      const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      try {
        started(20);
        await show();
        await discardNow();
        await screen.findByText(t('workout.ending.discarded'));
        expect(said).toHaveBeenLastCalledWith(t('workout.ending.discarded'));
        expect(screen.queryByRole('button', { name: t('workout.pauseLabel') })).toBeNull();
        expect(screen.queryByRole('button', { name: t('workout.resumeLabel') })).toBeNull();
      } finally {
        said.mockRestore();
      }
    });

    test('offline with a workout that may be on the server: it says may, not sent', async () => {
      started(20);
      mockEditFails = new TypeError('Network request failed');
      await show();
      await discardNow();
      expect(await screen.findByText(t('workout.ending.offline'))).toBeOnTheScreen();
      expect(t('workout.ending.offline')).toMatch(/may already be/);
      expect(t('workout.ending.offline')).not.toMatch(/already sent/);
    });

    test('Undo that fails half way says so, and trying again brings back one workout, not two', async () => {
      started(20);
      mockRecords = [
        ...mockRecords,
        record('set', 'b2', { clientId: 'b2', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 7, rir: 1, side: 'BOTH' }, 'w2'),
      ];
      await show();
      await discardNow();
      await screen.findByText(t('workout.ending.discarded'));
      // The second set cannot be kept, once.
      let calls = 0;
      mockRecord.mockImplementation(async (outbound: Outbound) => {
        calls += 1;
        if (calls === 3) throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
        return keep(outbound);
      });
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      expect(await screen.findByText(t('workout.undoFailed'))).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      await toSet(t('workout.log', { number: 3 }));
      const workouts = mockRecords.filter((r) => r.kind === 'workout' && r.clientId !== 'w0' && r.clientId !== 'w1');
      expect(workouts).toHaveLength(1);
      const mine = mockRecords.filter((r) => r.kind === 'set' && r.parentClientId === workouts[0].clientId);
      expect(mine.map((r) => (r.body as { reps: number }).reps)).toEqual([8, 7]);
    });
  });
});

describe('a workout discarded and brought back, on the real record store and queue (K-972 review)', () => {
  const original = { workoutEdits: mockServices.workoutEdits };
  afterEach(() => {
    Object.assign(mockServices, original);
  });

  async function real({ reachable = true }: { reachable?: boolean } = {}) {
    const store = await openRecordStore(nodeSqlite());
    const deleted: string[] = [];
    const queue = createSyncQueue({
      store,
      send: async (outbound) => {
        if (!reachable) throw new NoAnswer('offline');
        const id = `srv-${recordClientId(outbound)}`;
        return { status: 201, id, body: { id } };
      },
      report: () => undefined,
    });
    let n = 0;
    const edits = createSetEdits({
      store,
      queue,
      deleteOnServer: async () => undefined,
      deleteWorkoutOnServer: async (id) => {
        deleted.push(id);
      },
      newClientId: () => `edit-${++n}`,
    });
    mockRecord.mockImplementation((outbound: Outbound) => queue.record(outbound));
    mockWorkoutRecords.mockImplementation(() => store.all());
    Object.assign(mockServices, { workoutEdits: edits });
    // A workout 20 minutes in, two sets done, as the screen would have kept them.
    await queue.record({ kind: 'workout', body: { clientId: 'w2', startedAt: new Date(Date.now() - 20 * 60_000).toISOString(), programDayId: 'day-a' } });
    for (const [id, reps] of [['b1', 8], ['b2', 7]] as const) {
      await queue.record({ kind: 'set', workoutClientId: 'w2', body: { clientId: id, exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps, rir: 1, side: 'BOTH' } });
    }
    await queue.drain();
    return { store, deleted, queue };
  }
  const discardIt = async () => {
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.endLabel') }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.discard')}`) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
  };
  const workoutsOf = async (store: Awaited<ReturnType<typeof openRecordStore>>) => (await store.all()).filter((r) => r.kind === 'workout');
  const repsOf = async (store: Awaited<ReturnType<typeof openRecordStore>>) =>
    (await store.all()).filter((r) => r.kind === 'set').map((r) => (r.body as { reps: number }).reps);

  test('discarded, it is deleted on the server and gone here; Undo brings back one workout with both sets', async () => {
    const { store, deleted } = await real();
    await show();
    await discardIt();
    await screen.findByText(t('workout.ending.discarded'));
    expect(deleted).toEqual(['srv-w2']);
    expect(await store.all()).toEqual([]);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    await toSet(t('workout.log', { number: 3 }));
    expect((await workoutsOf(store)).map((r) => r.clientId)).not.toContain('w2');
    expect(await workoutsOf(store)).toHaveLength(1);
    expect(await repsOf(store)).toEqual([8, 7]);
  });

  test('Undo that fails on the second set, tried again: one workout and two sets, never a second workout', async () => {
    const { store, queue } = await real();
    await show();
    await discardIt();
    await screen.findByText(t('workout.ending.discarded'));
    let calls = 0;
    mockRecord.mockImplementation(async (outbound: Outbound) => {
      calls += 1;
      if (calls === 3) throw Object.assign(new Error('disk'), { name: 'StoreFailed' });
      return queue.record(outbound);
    });
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(await screen.findByText(t('workout.undoFailed'))).toBeOnTheScreen();
    expect(await workoutsOf(store)).toHaveLength(1); // the workout and its first set are kept
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    await toSet(t('workout.log', { number: 3 }));
    expect(await workoutsOf(store)).toHaveLength(1);
    expect(await repsOf(store)).toEqual([8, 7]);
  });

  test('recorded while the server could not be reached: Discard says it may be there, and nothing is lost', async () => {
    const { store, deleted } = await real({ reachable: false });
    await show();
    await discardIt();
    expect(await screen.findByText(t('workout.ending.offline'))).toBeOnTheScreen();
    expect(deleted).toEqual([]);
    expect((await workoutsOf(store)).map((r) => r.clientId)).toEqual(['w2']);
    expect(await repsOf(store)).toEqual([8, 7]);
  });
});

describe('a move swapped inside the session (K-972, ADR-073 #6, ADR-075 #5): this workout only, on the phone, offline', () => {
  const DUMBBELL = t('exercises.dumbbell_bench_press.name');
  const INCLINE = t('exercises.incline_dumbbell_press.name');
  const PUSH_UP = t('exercises.push_up.name');
  const ROW = t('exercises.one_arm_dumbbell_row.name');
  const CATALOG = [
    ...EXERCISES,
    { id: 'dumbbell_bench_press', load: 'EXTERNAL', unilateral: false },
    { id: 'incline_dumbbell_press', load: 'EXTERNAL', unilateral: false },
    { id: 'push_up', load: 'BODYWEIGHT', unilateral: false },
  ] as Schemas['Exercise'][];
  // The server's options for bench: the row is on the day already.
  const programWith = (benchOptions: string[]): Schemas['Program'] => ({
    ...PROGRAM,
    days: [
      {
        ...DAY,
        exercises: [
          { ...DAY.exercises[0], lighterLoadKg: 60, heavierLoadKg: 65, calibrationStepKg: 2.5, lastBestSet: { loadKg: 60, reps: 8, rir: 1 }, swapOptions: benchOptions },
          { ...DAY.exercises[1], swapOptions: [] },
        ],
      },
    ],
  });
  beforeEach(() => {
    mockData = {
      program: { state: 'ready', value: programWith(['dumbbell_bench_press', 'incline_dumbbell_press', 'one_arm_dumbbell_row', 'push_up']) },
      exercises: { state: 'ready', value: CATALOG },
      kept: false,
    };
  });
  const head = () => within(screen.getByTestId('move-head'));
  const openSwap = async (name = 'Bench press') => more(t('swap.label', { move: name }));
  const option = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
  const swapTo = async (name: string, from = 'Bench press') => {
    await openSwap(from);
    await fireEvent.press(option(name));
  };

  test("a planned move has Swap with it; the sheet offers the server's options for it, not the moves the session has", async () => {
    await show();
    await openSwap();
    expect(screen.getByText(t('swap.title', { move: 'Bench press' }))).toBeOnTheScreen();
    // K1 (Evre 7 C): the two lines of explanation over the options are gone; the options are the sheet.
    expect(screen.queryByText(t('swap.why'))).toBeNull();
    expect(screen.queryByText(t('workout.swapToday'))).toBeNull();
    for (const name of [DUMBBELL, INCLINE, PUSH_UP]) expect(option(name)).toBeOnTheScreen();
    // K1 (Evre 7 C4): the sheet is over the session, whose page stays behind it; the options are looked for in the sheet.
    const sheet = within(screen.getByTestId('swap-sheet'));
    expect(sheet.queryByRole('button', { name: new RegExp(`^${ROW}`) })).toBeNull(); // on the day already
    expect(sheet.queryByRole('button', { name: /^Bench press/ })).toBeNull(); // not itself
    // Closed, the session is as it was.
    await fireEvent.press(screen.getByRole('button', { name: t('swap.close') }));
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  // K1 (K-1207; K-1047 had "one row of text buttons and More"): the move's head is its name and ONE More; How to, History, Swap and Taken
  // (and the rest) are rows of the sheet it opens. Nothing is gone: each row is a full touch target with its own spoken name.
  test('the head is the move\'s name and one More; How to, History, Swap and Taken are rows of its sheet', async () => {
    await show();
    const head = within(await screen.findByTestId('move-head'));
    expect(head.getByText('Bench press')).toBeOnTheScreen();
    expect(head.getAllByRole('button')).toHaveLength(1);
    expect(head.getByRole('button', { name: t('workout.more') })).toBeOnTheScreen();
    expect(screen.queryByTestId('move-links')).toBeNull();
    for (const text of [t('demo.open'), t('history.open'), t('workout.swap'), t('taken.open')]) expect(screen.queryByText(text)).toBeNull();
    await openMore();
    const sheet = within(screen.getByTestId('more-sheet'));
    const labelled = (name: string) => sheet.getByRole('button', { name });
    const buttons = [
      labelled(t('demo.openLabel', { exercise: 'Bench press' })),
      labelled(t('history.openLabel', { exercise: 'Bench press' })),
      labelled(t('swap.label', { move: 'Bench press' })),
      labelled(t('taken.openLabel', { move: 'Bench press' })),
    ];
    for (const button of buttons) {
      expect(button).toHaveStyle({ minHeight: tokens.size.touch });
      // Neutral: the accent is for the one thing to do and the timer (K-1207), a link is the text colour.
      expect(within(button).getByText(/./)).toHaveStyle({ color: palettes.light.text });
    }
    for (const text of [t('demo.open'), t('history.open'), t('workout.swap'), t('taken.open')]) expect(sheet.getByText(text)).toBeOnTheScreen();
  });

  test('the sheet\'s rows keep their targets', async () => {
    await show();
    await more(t('history.openLabel', { exercise: 'Bench press' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise-history', params: { exercise: 'bench_press' } });
    await more(t('demo.openLabel', { exercise: 'Bench press' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise', params: { exercise: 'bench_press' } });
  });

  test('no Swap where there is nothing to swap for: no options, or every option is on the day already', async () => {
    mockData = { ...mockData, program: { state: 'ready', value: programWith(['one_arm_dumbbell_row']) } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await openMore();
    expect(screen.queryByRole('button', { name: t('swap.label', { move: 'Bench press' }) })).toBeNull();
    await closeMore();
    await pickMove(ROW); // the row has none at all
    await openMore();
    expect(screen.queryByRole('button', { name: t('swap.label', { move: ROW }) })).toBeNull();
  });

  test('no Swap on a move outside the plan', async () => {
    mockRecords = [
      ...lastWeek(),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
      record('set', 'p1', { clientId: 'p1', exerciseId: 'push_up', setType: 'WORKING', loadKg: 0, reps: 12, rir: 1, side: 'BOTH' }, 'w1'),
    ];
    await show();
    await pickMove(PUSH_UP);
    await openMore();
    expect(screen.queryByRole('button', { name: t('swap.label', { move: PUSH_UP }) })).toBeNull();
  });

  test("the new move takes the old one's place with its sets, range and aim, and no target of its own; nothing is sent", async () => {
    await show();
    await swapTo(DUMBBELL);
    expect(head().getByText(DUMBBELL)).toBeOnTheScreen();
    expect(setSaid()).toContain(t('workout.setOf', { number: 1, count: 3 }));
    expect(aimSaid()).toBe(t('workout.targetRir', { max: 1 }));
    // No target: the old move's 62.5 kg and its best set are not the new move's; the range alone is the aim.
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('');
    expect(String(screen.getByTestId('goal').props.accessibilityLabel)).toContain(t('workout.goal.first'));
    expect(screen.queryByText(t('workout.goal.beat'))).toBeNull();
    expect(screen.getByLabelText(t('workout.dot', { name: DUMBBELL, status: t('workout.sets', { count: 3 }) }))).toBeOnTheScreen();
    expect(screen.queryByLabelText(t('workout.dot', { name: 'Bench press', status: t('workout.sets', { count: 3 }) }))).toBeNull();
    // The server refuses it once the workout has started: the phone does not ask.
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockDELETE).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  test('the sets are logged under the new move, with the aim of the planned one', async () => {
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    expect(sets()).toEqual([
      {
        kind: 'set',
        workoutClientId: 'w1',
        // K1 (K-1238): reps left not picked is not sent; the planned move's aim is the server's to read.
        body: { clientId: expect.any(String), exerciseId: 'dumbbell_bench_press', setType: 'WORKING', loadKg: 30, reps: 10, side: 'BOTH' },
      },
    ]);
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('the new move never done before starts with no weight: the sheet says to pick it', async () => {
    await show();
    await swapTo(DUMBBELL);
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('');
    expect(screen.getByLabelText('Reps').props.value).toBe('6'); // the planned range's bottom
    // The next set carries what was just lifted: that is this session's, not a guess.
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('30');
  });

  // ADR-075 Ek 8 (review of K-973): only a move with no history at all is picked; one done before starts from its own last time.
  test('the new move done before, on this phone, starts with its own last weight', async () => {
    mockRecords = [
      ...lastWeek(),
      record('set', 's7', { clientId: 's7', exerciseId: 'dumbbell_bench_press', setType: 'WORKING', loadKg: 32.5, reps: 12 }, 'w0'),
      record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' }),
    ];
    await show();
    await swapTo(DUMBBELL);
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('32.5');
    expect(screen.getByRole('button', { name: t('workout.log', { number: 1 }) })).toBeEnabled();
  });

  test('it works offline: the phone has everything it needs', async () => {
    mockData = { ...mockData, kept: true };
    await show();
    await swapTo(DUMBBELL);
    expect(head().getByText(DUMBBELL)).toBeOnTheScreen();
    expect(mockPOST).not.toHaveBeenCalled();
  });

  test('a swap is said (K-815), with its Undo; undone, the planned move is back with its target', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      await show();
      await swapTo(DUMBBELL);
      expect(said).toHaveBeenLastCalledWith(t('workout.swapped', { name: DUMBBELL }));
      expect(screen.getByText(t('workout.swapped', { name: DUMBBELL }))).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: t('workout.undoLabel') })).toHaveStyle({ minHeight: tokens.size.touch });
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      expect(head().getByText('Bench press')).toBeOnTheScreen();
      expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
      expect(mockSwaps).toEqual({ workout: 'w1', swaps: {} });
    } finally {
      said.mockRestore();
    }
  });

  test('a swapped move offers the planned move first, "Back to the planned move"; taking it restores the target', async () => {
    await show();
    await swapTo(DUMBBELL);
    await openSwap(DUMBBELL);
    const options = screen.getAllByTestId('swap-option');
    expect(options[0].props.accessibilityLabel).toBe(`Bench press. ${t('swap.back')}`);
    expect(options.map((o) => o.props.accessibilityLabel)).not.toContain(DUMBBELL); // the move it is now is not offered again
    await fireEvent.press(options[0]);
    expect(head().getByText('Bench press')).toBeOnTheScreen();
    expect(screen.getByText(t('workout.swappedBack', { name: 'Bench press' }))).toBeOnTheScreen();
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: {} });
  });

  test('swapped again, it is still the planned move that is swapped: one entry, the last move', async () => {
    await show();
    await swapTo(DUMBBELL);
    await swapTo(INCLINE, DUMBBELL);
    expect(head().getByText(INCLINE)).toBeOnTheScreen();
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: { bench_press: 'incline_dumbbell_press' } });
  });

  test('kept with the workout: opened again, the swap still is, and Back is still offered', async () => {
    await show();
    await swapTo(DUMBBELL);
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: { bench_press: 'dumbbell_bench_press' } });
    await screen.unmount();
    await show();
    expect(await within(await screen.findByTestId('move-head')).findByText(DUMBBELL)).toBeOnTheScreen();
    await openSwap(DUMBBELL);
    expect(screen.getAllByTestId('swap-option')[0].props.accessibilityLabel).toBe(`Bench press. ${t('swap.back')}`);
  });

  test("another workout's swaps are not this one's", async () => {
    mockSwaps = { workout: 'w0', swaps: { bench_press: 'dumbbell_bench_press' } };
    await show();
    expect(await within(await screen.findByTestId('move-head')).findByText('Bench press')).toBeOnTheScreen();
  });

  test('swapped before the first set: the workout that set starts keeps the swap, and the set is the new move', async () => {
    mockRecords = lastWeek();
    mockParams = { day: 'day-a' };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await swapTo(DUMBBELL);
    expect(mockRecord).not.toHaveBeenCalled(); // an empty workout is no session
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    const workout = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'workout');
    expect(mockSwaps).toEqual({ workout: workout?.kind === 'workout' ? workout.body.clientId : 'none', swaps: { bench_press: 'dumbbell_bench_press' } });
    expect(sets()[0].body).toMatchObject({ exerciseId: 'dumbbell_bench_press' });
  });

  test('the sets already done of the old move stay on it: it is still in the session, to carry on', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await swapTo(DUMBBELL);
    expect(head().getByText(DUMBBELL)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Bench press, / })).toBeOnTheScreen();
    expect(sets()).toHaveLength(1);
    expect(sets()[0].body).toMatchObject({ exerciseId: 'bench_press' });
    // Back to the planned move: its set is there again, the next is its second.
    await openSwap(DUMBBELL);
    await fireEvent.press(screen.getAllByTestId('swap-option')[0]);
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('a set logged ends the Undo of the swap: the move has sets now', async () => {
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByRole('button', { name: t('workout.undoLabel') })).toBeNull();
  });

  test('finished, its swaps are forgotten', async () => {
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await openEnd();
    await saveFromEnd();
    expect(mockServices.sessionSwaps.forget).toHaveBeenCalled();
  });

  test('discarded, its swaps are forgotten, and Undo brings them back with the new workout', async () => {
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.endLabel') }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.discard')}`) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
    await screen.findByText(t('workout.ending.discarded'));
    expect(mockServices.sessionSwaps.forget).toHaveBeenCalled();
    expect(mockSwaps).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    await toSet(t('workout.log', { number: 2 }));
    expect(mockSwaps).toEqual({ workout: expect.not.stringMatching(/^w1$/), swaps: { bench_press: 'dumbbell_bench_press' } });
  });

  // K1 (Evre 7 C4): the sheet is over the session now (it no longer takes the page's place or hides the dock); End still works under it.
  test('the sheet is over the session: End still works from it', async () => {
    await show();
    await openSwap();
    expect(screen.getByTestId('swap-sheet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.endLabel') }));
    expect(screen.getByText(t('workout.ending.title'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.back') }));
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  test('every option is a full touch target with a name for VoiceOver', async () => {
    await show();
    await openSwap();
    const options = screen.getAllByTestId('swap-option');
    expect(options.length).toBeGreaterThan(0);
    for (const o of options) {
      expect(o).toHaveStyle({ minHeight: tokens.size.touch });
      expect(o.props.accessibilityRole).toBe('button');
    }
  });
  describe('a swap inside a superset: the new move takes the old one\'s place in the round', () => {
    const linkWithRow = async () => {
      await more(t('superset.link'));
      await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: ROW }) }));
    };
    const typeAndLog = async (button: string, kg = '20') => {
      await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
      await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), kg);
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(await screen.findByLabelText(button));
    };
    const side = (number: number, which: 'LEFT' | 'RIGHT') => t('workout.logSide', { number, side: t(`workout.sideName.${which}`) });
    const partnerLine = (name: string) => t('superset.with', { names: name });
    const ids = () => sets().map((s) => s.body.supersetId);

    test('under way: after the partner it is the swapped move that comes next, not the one it replaced', async () => {
      await show();
      await linkWithRow();
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 }))); // the bench, set 1
      await typeAndLog(side(1, 'LEFT'));
      await typeAndLog(side(1, 'RIGHT'));
      await toSet(t('workout.log', { number: 2 })); // the bench again
      await swapTo(DUMBBELL);
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen(); // the superset goes with it
      await typeAndLog(t('workout.log', { number: 1 }), '30'); // the dumbbell press, set 1 of its own
      expect(await toSet(side(2, 'LEFT'))).toBeOnTheScreen();
      // K1 (K-1207): Up next is not on the set screen; the partner line says whose turn is next, and it is not "Bench press".
      expect(screen.getByText(partnerLine(DUMBBELL))).toBeOnTheScreen();
      expect(screen.queryByTestId('up-next')).toBeNull();
      await typeAndLog(side(2, 'LEFT'));
      await typeAndLog(side(2, 'RIGHT'));
      expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
      expect(head().getByText(DUMBBELL)).toBeOnTheScreen();
      expect(sets().map((s) => s.body.exerciseId)).toEqual([
        'bench_press',
        'one_arm_dumbbell_row',
        'one_arm_dumbbell_row',
        'dumbbell_bench_press',
        'one_arm_dumbbell_row',
        'one_arm_dumbbell_row',
      ]);
      expect(new Set(ids()).size).toBe(1); // one superset all along
      expect(ids()[0]).toEqual(expect.any(String));
    });

    test('before any set: the superset made is the new move\'s, and no ghost group holds the old one', async () => {
      await show();
      await linkWithRow();
      await swapTo(DUMBBELL);
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
      await typeAndLog(t('workout.log', { number: 1 }), '30');
      expect(await toSet(side(1, 'LEFT'))).toBeOnTheScreen(); // the partner follows
      expect(screen.getByText(partnerLine(DUMBBELL))).toBeOnTheScreen(); // K1 (K-1207): said by the partner line, not an Up next row
      expect(screen.queryByTestId('up-next')).toBeNull();
      expect(sets()[0].body).toMatchObject({ exerciseId: 'dumbbell_bench_press', supersetId: expect.any(String) });
      await typeAndLog(side(1, 'LEFT'));
      await typeAndLog(side(1, 'RIGHT'));
      expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
      expect(head().getByText(DUMBBELL)).toBeOnTheScreen();
      expect(new Set(ids()).size).toBe(1);
    });

    test('a link made on the swapped move goes with the planned move\'s place: Back keeps it', async () => {
      await show();
      await swapTo(DUMBBELL);
      await linkWithRow();
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
      await openSwap(DUMBBELL);
      await fireEvent.press(screen.getAllByTestId('swap-option')[0]);
      expect(head().getByText('Bench press')).toBeOnTheScreen();
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(await toSet(side(1, 'LEFT'))).toBeOnTheScreen();
      expect(sets()[0].body).toMatchObject({ exerciseId: 'bench_press', supersetId: expect.any(String) });
    });

    test('Undo of the swap gives the superset back as it was', async () => {
      await show();
      await linkWithRow();
      await swapTo(DUMBBELL);
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      expect(head().getByText('Bench press')).toBeOnTheScreen();
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(await toSet(side(1, 'LEFT'))).toBeOnTheScreen();
      expect(screen.getByText(partnerLine('Bench press'))).toBeOnTheScreen();
      expect(sets()[0].body).toMatchObject({ exerciseId: 'bench_press', supersetId: expect.any(String) });
    });

    test('Back to the planned move after sets of the new one: the round goes on with the planned move', async () => {
      await show();
      await linkWithRow();
      await swapTo(DUMBBELL);
      await typeAndLog(t('workout.log', { number: 1 }), '30');
      await typeAndLog(side(1, 'LEFT'));
      await typeAndLog(side(1, 'RIGHT'));
      await toSet(t('workout.log', { number: 2 }));
      await openSwap(DUMBBELL);
      await fireEvent.press(screen.getAllByTestId('swap-option')[0]);
      expect(head().getByText('Bench press')).toBeOnTheScreen();
      expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
      await typeAndLog(t('workout.log', { number: 1 }), '60');
      expect(await toSet(side(2, 'LEFT'))).toBeOnTheScreen();
      expect(sets().at(-1)?.body).toMatchObject({ exerciseId: 'bench_press', supersetId: expect.any(String) });
    });
  });

  test('the planned moves count: a move swapped after a set of it is still one done', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    // K1 (K-1207): "1 of 2 exercises" is no longer written. The move swapped away from stays in the session with its set (a dot of its
    // own), and the swapped-in one stands in the planned move's place: three dots, the plan's two and the one with a set done.
    expect(dotCount()).toBe(2);
    expect(startedCount()).toBe(1);
    await swapTo(DUMBBELL);
    expect(dotCount()).toBe(3);
    expect(startedCount()).toBe(1); // the move swapped away from is still the one done
  });

  test('the planned moves count: sets of the swapped-in move make the place one done', async () => {
    await show();
    await swapTo(DUMBBELL);
    expect(dotCount()).toBe(2); // K1 (K-1207): the count text is gone; the swapped-in move stands in the planned move's place, one dot
    expect(startedCount()).toBe(0);
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '30');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(dotCount()).toBe(2);
    expect(startedCount()).toBe(1);
  });

  test('a swap kept that the plan does not offer (or the phone has no move for) is no swap', async () => {
    mockSwaps = { workout: 'w1', swaps: { bench_press: 'not_in_the_catalog' } };
    await show();
    expect(await within(await screen.findByTestId('move-head')).findByText('Bench press')).toBeOnTheScreen();
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
    await screen.unmount();
    mockSwaps = { workout: 'w1', swaps: { bench_press: 'barbell_squat_not_offered' } };
    mockData = { ...mockData, exercises: { state: 'ready', value: [...CATALOG, { id: 'barbell_squat_not_offered', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise']] } };
    await show();
    expect(await within(await screen.findByTestId('move-head')).findByText('Bench press')).toBeOnTheScreen();
  });
});

// K-973 (ADR-075 #3, Ek 1, Ek 8; user test 8 Oct): a move with no target starts with no weight picked, Log set waits for one,
// the first set says whether the weight is found or light, and "Too heavy?" offers the server's lighter load. The phone
// picks among the server's values and works none out.
describe('a move with no target: pick a weight, then the weight is found (K-973)', () => {
  const NEW_BENCH: Schemas['PlannedExercise'] = { exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, calibrationStepKg: 2.5 };
  const withBench = (bench: Schemas['PlannedExercise']) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [bench, DAY.exercises[1]] }] } } };
  };
  const load = (unit = 'units.kgUnit') => screen.getByLabelText(t('workout.loadLabel', { unit: t(unit) }));
  const logButton = (number = 1) => screen.getByRole('button', { name: t('workout.log', { number }) });
  const type = async (kg: string, reps = '8', rir?: string) => {
    await toSet(t('workout.log', { number: 1 }));
    await fireEvent.changeText(load(), kg);
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), reps);
    if (rir !== undefined) await fireEvent.press(screen.getByRole('button', { name: rir }));
    await fireEvent.press(logButton());
  };
  // The first session of the move: the phone has nothing of it (the default records have the bench done last week).
  beforeEach(() => {
    withBench(NEW_BENCH);
    mockRecords = mockRecords.filter((r) => r.clientId === 'w1');
  });

  test('the weight starts empty and says so: "Pick a weight", and Log set is off with the reason', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(load().props.value).toBe('');
    expect(load().props.placeholder).toBe(t('workout.pick.placeholder'));
    expect(load().props.accessibilityValue).toEqual({ text: t('workout.pick.caption') }); // K1 (K-1585): said; the box itself says "Pick"
    expect(logButton()).toBeDisabled();
    // K1 (K-1585): the reason says what to pick by, the plan's reps; the tick is in the set's row, not the dock.
    expect(screen.getByText(t('workout.pickFirst', { reps: '6-10' }))).toBeOnTheScreen();
    expect(within(screen.getByTestId('set-now')).getByRole('button', { name: t('workout.log', { number: 1 }) })).toBeOnTheScreen();
    await fireEvent.press(logButton());
    expect(sets()).toEqual([]);
    expect(screen.queryByText(t('workout.invalid'))).toBeNull();
  });

  test('only the set being done says "Pick": the sets after it wait with a dash (K-1585)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(load().props.placeholder).toBe(t('workout.pick.placeholder'));
    const name = t('workout.loadLabel', { unit: t('units.kgUnit') });
    expect(screen.getByLabelText(t('workout.boxOf', { number: '2', name })).props.placeholder).toBe('-');
  });

  test('a weight picked turns Log set on, and the reason goes', async () => {
    await show();
    await fireEvent.changeText(await screen.findByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '40');
    expect(logButton()).toBeEnabled();
    expect(screen.queryByText(t('workout.pick.why'))).toBeNull();
    expect(screen.queryByTestId('pick-weight')).toBeNull();
  });

  test('the first tap on more weight is the smallest pair of plates without a gym', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await step('moreLoad');
    expect(load().props.value).toBe(String(workoutParams.loadStep.kg));
    expect(logButton()).toBeEnabled();
  });

  test('the first tap on more weight is the empty bar at a gym with one', async () => {
    const GYM = { barKg: 20, platesKg: [20, 10, 5, 2.5, 1.25], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} };
    mockData = { ...mockData, gym: GYM, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, equipment: 'BARBELL' })) as Schemas['Exercise'][] } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await step('moreLoad');
    expect(load().props.value).toBe('20');
  });

  // K-1047 (ADR-070 Ek 2 #5): the empty value stays typeable; the first tap starts from the empty bar on a barbell move, from
  // the smallest step on any other. No table of starts per equipment exists, so none is made up: the bar is the onboarding's
  // (starting_weight_stepper), the step is the stepper's.
  describe('the first weight with no target and no gym (K-1047)', () => {
    const equipped = (equipment: string) => {
      mockData = { ...mockData, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, equipment })) as Schemas['Exercise'][] } };
    };

    test('a barbell move starts from the empty bar: 20 kg', async () => {
      equipped('BARBELL');
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await step('moreLoad');
      expect(load().props.value).toBe('20');
      await step('moreLoad');
      expect(load().props.value).toBe('22.5');
      await fireEvent.press(logButton());
      expect(sets()[0].body).toMatchObject({ loadKg: 22.5 });
    });

    test('a barbell move for a lb user starts from the 45 lb bar, and logs it in kg', async () => {
      mockUnits = 'IMPERIAL';
      equipped('BARBELL');
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await step('moreLoad');
      expect(load('units.lbUnit').props.value).toBe('45');
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '8');
      await fireEvent.press(logButton());
      expect(sets()[0].body).toMatchObject({ loadKg: 20.41 });
    });

    test.each(['PLATE_LOADED', 'MACHINE', 'CABLE', 'DUMBBELL'])('%s starts from the smallest step, not from a bar', async (equipment) => {
      equipped(equipment);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await step('moreLoad');
      expect(load().props.value).toBe(String(workoutParams.loadStep.kg));
    });

    test('the empty weight can be typed instead, with a comma', async () => {
      equipped('BARBELL');
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(load().props.value).toBe('');
      await fireEvent.changeText(load(), '62,5');
      expect(logButton()).toBeEnabled();
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '8');
      await fireEvent.press(logButton());
      expect(sets()[0].body).toMatchObject({ loadKg: 62.5, reps: 8 });
    });

    test('cleared again, the weight is empty and the button waits for one', async () => {
      equipped('BARBELL');
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await fireEvent.changeText(load(), '60');
      await fireEvent.changeText(load(), '');
      expect(load().props.value).toBe('');
      expect(logButton()).toBeDisabled();
      expect(screen.getByText(t('workout.pickFirst', { reps: '6-10' }))).toBeOnTheScreen(); // K1 (K-1585)
    });
  });

  test('the first tap on more weight is the lightest dumbbell at a rack', async () => {
    const RACK = { barKg: null, platesKg: [], dumbbellsKg: [4, 6, 8, 10], stackStepKg: null, machineStepsKg: {} };
    mockData = { ...mockData, gym: RACK, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, equipment: 'DUMBBELL' })) as Schemas['Exercise'][] } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await step('moreLoad');
    expect(load().props.value).toBe('4');
  });

  // Review of K-973 (ADR-075 Ek 8): the server sends a calibration step with every move that has no target, an isolation move
  // at each session. Only a move never done is picked and found; one done before starts from its last weight, as it always did.
  test('a move done before (a second session) starts with its last weight: nothing to pick, no weight found', async () => {
    mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(load().props.value).toBe('57.5');
    expect(logButton()).toBeEnabled();
    expect(screen.queryByText(t('workout.pick.why'))).toBeNull();
    expect(screen.queryByTestId('pick-weight')).toBeNull();
    await fireEvent.press(logButton());
    await toSet(t('workout.log', { number: 2 })); // K1 (K-1585): its weight is known, so the first set does not ask
    await fireEvent.press(screen.getByRole('button', { name: '1' }));
    await fireEvent.press(logButton(2));
    await toSet(t('workout.log', { number: 3 }));
    expect(screen.queryByText(/Starting weight found/)).toBeNull();
    expect(sets()[0].body).toMatchObject({ loadKg: 57.5 });
  });

  test("a move the server says was done (its last best set) starts with that weight, though this phone kept nothing", async () => {
    withBench({ ...NEW_BENCH, lastBestSet: { loadKg: 60, reps: 8, rir: 1 } });
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(load().props.value).toBe('60');
    expect(logButton()).toBeEnabled();
  });

  test('the weight found: after a set in the range with 1 rep left, the screen says the starting weight is found', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('insight')).toBeNull();
    await type('40', '8', '1');
    expect(await screen.findByText(t('workout.calibrate.found', { load: '40 kg' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.calibrate.light', { load: '42.5 kg' }))).toBeNull();
  });

  test('2+ reps left: the weight is light, and the next set is offered one step heavier, to take or keep', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    expect(await screen.findByText(t('workout.calibrate.light', { load: '42.5 kg' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.calibrate.found', { load: '40 kg' }))).toBeNull();
    await backToCard(); // the offer is decided on the rest; the card is back with Ready (K-1207)
    expect(load().props.value).toBe('40'); // the next set carries the weight just lifted until the person takes the offer
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '42.5 kg' }) }));
    expect(load().props.value).toBe('42.5');
    expect(screen.queryByText(t('workout.calibrate.light', { load: '42.5 kg' }))).toBeNull();
    await fireEvent.press(logButton(2));
    expect(sets()[1].body).toMatchObject({ loadKg: 42.5 });
  });

  test('taking the heavier weight offered is no "too heavy" mark (K-1263)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    await screen.findByText(t('workout.calibrate.light', { load: '42.5 kg' }));
    await backToCard();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '42.5 kg' }) }));
    await fireEvent.press(logButton(2));
    expect(sets()[1].body).toMatchObject({ loadKg: 42.5 });
    expect(sets()[1].body).not.toHaveProperty('wentLighter');
  });

  test('keeping the weight puts the offer away, and the set is logged at it', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.tooHeavy.keep', { load: '40 kg' }) }));
    expect(screen.queryByText(t('workout.calibrate.light', { load: '42.5 kg' }))).toBeNull();
    await backToCard();
    expect(load().props.value).toBe('40');
    await fireEvent.press(logButton(2));
    expect(sets()[1].body).toMatchObject({ loadKg: 40 });
  });

  test('Keep is for the move: the rows after it do not ask again', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.tooHeavy.keep', { load: '40 kg' }) }));
    await backToCard();
    await fireEvent.press(logButton(2)); // the same 40 kg, 8 reps, 2+ left
    await toSet(t('workout.log', { number: 3 }));
    expect(screen.queryByText(t('workout.calibrate.light', { load: '42.5 kg' }))).toBeNull();
    expect(screen.queryByRole('button', { name: t('workout.tooHeavy.keep', { load: '40 kg' }) })).toBeNull();
  });

  test('the offer buttons are full touch targets', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    expect(await screen.findByRole('button', { name: t('workout.tooHeavy.use', { load: '42.5 kg' }) })).toHaveStyle({ minHeight: tokens.size.touch });
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '40 kg' }) })).toHaveStyle({ minHeight: tokens.size.touch });
  });

  describe('a one-sided move: each side reads its own sets', () => {
    const ROW = t('exercises.one_arm_dumbbell_row.name');
    const sideButton = (number: number, which: 'LEFT' | 'RIGHT') => t('workout.logSide', { number, side: t(`workout.sideName.${which}`) });
    const logSide = async (number: number, which: 'LEFT' | 'RIGHT') => {
      await toSet(sideButton(number, which));
      await fireEvent.changeText(load(), '20');
      await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '10');
      await fireEvent.press(screen.getByRole('button', { name: '2+' }));
      await fireEvent.press(screen.getByRole('button', { name: sideButton(number, which) }));
    };
    const light = t('workout.calibrate.light', { load: '22.5 kg' });
    beforeEach(() => {
      mockData = {
        ...mockData,
        program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [DAY.exercises[0], { ...DAY.exercises[1], calibrationStepKg: 2.5 }] }] } },
      };
    });

    test("the right side's first set is not offered a heavier weight from the left side's set", async () => {
      await show();
      await pickMove(ROW);
      await logSide(1, 'LEFT');
      expect(await toSet(sideButton(1, 'RIGHT'))).toBeOnTheScreen();
      await fireEvent.changeText(load(), '20'); // the weight the left side was done with
      expect(screen.queryByText(light)).toBeNull();
      expect(screen.queryByText(/Starting weight found/)).toBeNull();
    });

    test("Keep on one side does not put the other side's offer away", async () => {
      await show();
      await pickMove(ROW);
      await logSide(1, 'LEFT');
      await logSide(1, 'RIGHT');
      expect(await screen.findByText(light)).toBeOnTheScreen(); // the left side, set 2: its own set said light
      await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '20 kg' }) }));
      await backToCard();
      await fireEvent.press(screen.getByRole('button', { name: sideButton(2, 'LEFT') }));
      expect(await toSet(sideButton(2, 'RIGHT'))).toBeOnTheScreen();
      expect(screen.getByText(light)).toBeOnTheScreen(); // the right side, set 2: its own set said light, not kept
    });
  });

  describe('a move with an added load (bodyweight plus weight): the body alone is a start', () => {
    const PULL = { id: 'pull_up', nameKey: 'exercises.pull_up.name', load: 'BODYWEIGHT_PLUS_EXTERNAL', unilateral: false } as Schemas['Exercise'];
    const added = () => screen.getByLabelText(t('workout.addedLabel', { unit: t('units.kgUnit') }));
    beforeEach(() => {
      mockData = {
        ...mockData,
        exercises: { state: 'ready', value: [...EXERCISES, PULL] },
        program: {
          state: 'ready',
          value: { ...PROGRAM, days: [{ ...DAY, exercises: [{ exerciseId: 'pull_up', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, calibrationStepKg: 2.5 }, DAY.exercises[1]] }] },
        },
      };
    });

    test('it starts at 0, not "Pick a weight": Log set is on and the set goes as the body alone', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(added().props.value).toBe('0');
      expect(screen.queryByText(t('workout.pick.why'))).toBeNull();
      expect(screen.queryByTestId('pick-weight')).toBeNull();
      expect(screen.queryByText(t('workout.pick.caption'))).toBeNull();
      expect(logButton()).toBeEnabled();
      await fireEvent.press(screen.getByRole('button', { name: '1' }));
      await fireEvent.press(logButton());
      await toSet(t('workout.log', { number: 2 }));
      expect(sets()[0].body).toMatchObject({ exerciseId: 'pull_up', loadKg: 0 });
      expect(screen.queryByText(/Starting weight found/)).toBeNull(); // 0 kg is no weight found
    });

    test('the field left empty is the body alone too', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await fireEvent.changeText(added(), '');
      expect(logButton()).toBeEnabled();
      expect(screen.queryByText(t('workout.pick.why'))).toBeNull();
      expect(screen.queryByTestId('pick-weight')).toBeNull();
      await fireEvent.press(logButton());
      await toSet(t('workout.log', { number: 2 }));
      expect(sets()[0].body).toMatchObject({ loadKg: 0 });
    });

    test('2+ reps left at the body alone still offers a first added weight', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await fireEvent.press(screen.getByRole('button', { name: '2+' }));
      await fireEvent.press(logButton());
      expect(await screen.findByText(t('workout.calibrate.light', { load: '2.5 kg' }))).toBeOnTheScreen();
    });
  });

  test("the offer is the gym's heavier load within the server's step; none where the gym makes nothing inside it", async () => {
    const SPARSE = { barKg: 20, platesKg: [20, 10, 5], dumbbellsKg: [], stackStepKg: null, machineStepsKg: {} };
    mockData = { ...mockData, gym: SPARSE, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, equipment: 'BARBELL' })) as Schemas['Exercise'][] } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '2+');
    expect(await screen.findByText(t('workout.calibrate.found', { load: '40 kg' }))).toBeOnTheScreen();
    expect(screen.queryByText(/Next set/)).toBeNull();
  });

  test('a move with a target is not calibrated: 2+ reps left says nothing of a heavier weight', async () => {
    withBench({ ...NEW_BENCH, nextLoadKg: 62.5, nextReps: 6 });
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 })); // K1 (K-1585): the first set of three that asks
    await fireEvent.press(screen.getByRole('button', { name: '2+' }));
    await fireEvent.press(logButton(2));
    await toSet(t('workout.log', { number: 3 }));
    expect(screen.queryByText(/Next set/)).toBeNull();
    expect(screen.queryByText(/Starting weight found/)).toBeNull();
  });

  test('the word follows the sets as they are: the set deleted, the word goes', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await type('40', '8', '1');
    await screen.findByText(t('workout.calibrate.found', { load: '40 kg' }));
    await backToCard();
    await openDone();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSet', { number: '1', set: '40 kg × 8', left: '1' }) }));
    await fireEvent.press(within(screen.getByTestId('edit-set')).getByRole('button', { name: t('workout.edit.delete') }));
    await waitFor(() => expect(screen.queryByText(t('workout.calibrate.found', { load: '40 kg' }))).toBeNull());
  });

  test('a lb user reads the word in lb', async () => {
    mockUnits = 'IMPERIAL';
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.changeText(load('units.lbUnit'), '90');
    await fireEvent.changeText(screen.getByLabelText(t('workout.repsLabel')), '8');
    await fireEvent.press(screen.getByRole('button', { name: '1' }));
    await fireEvent.press(logButton());
    expect(await screen.findByText(t('workout.calibrate.found', { load: formatLoad(90 * 0.45359237, 'IMPERIAL') }))).toBeOnTheScreen();
  });
});

describe('"Too heavy?": the server\'s lighter load, to take or keep (K-973, G1 decision #61)', () => {
  const TARGET: Schemas['PlannedExercise'] = { ...DAY.exercises[0], lighterLoadKg: 60, heavierLoadKg: 65 };
  const load = () => screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') }));
  // K-1207: "Too heavy?" is a row of the More sheet; asking closes the sheet and the question comes up on the page.
  const ask = () => more(t('workout.tooHeavy.label'));
  const withBench = (bench: Schemas['PlannedExercise']) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [bench, DAY.exercises[1]] }] } } };
  };
  beforeEach(() => withBench(TARGET));

  // K1 (K-1207): was "a link with the weight, far from both skips". The set screen has no links; it is a row of the sheet.
  test('a row of the More sheet, a full touch target; not on the set screen', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByText(t('workout.tooHeavy.link'))).toBeNull();
    await openMore();
    const row = within(screen.getByTestId('more-sheet')).getByRole('button', { name: t('workout.tooHeavy.label') });
    expect(row).toHaveStyle({ minHeight: tokens.size.touch });
    expect(within(row).getByText(t('workout.tooHeavy.link'))).toBeOnTheScreen();
  });

  test('no lighter weight from the server: no row', async () => {
    withBench(DAY.exercises[0]);
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await openMore();
    expect(screen.queryByRole('button', { name: t('workout.tooHeavy.label') })).toBeNull();
  });

  test('asked: the advice and the two ways out, the lighter weight and the one shown', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByText(t('workout.tooHeavy.ask'))).toBeNull();
    await ask();
    expect(screen.getByText(t('workout.tooHeavy.ask'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '62.5 kg' }) })).toBeOnTheScreen();
  });

  test('both ways out are full touch targets', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) })).toHaveStyle({ minHeight: tokens.size.touch });
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '62.5 kg' }) })).toHaveStyle({ minHeight: tokens.size.touch });
  });

  test('Use takes the lighter weight; the set is logged at it and the next one carries it', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) }));
    expect(load().props.value).toBe('60');
    expect(screen.queryByText(t('workout.tooHeavy.ask'))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets()[0].body).toMatchObject({ loadKg: 60 });
    await toSet(t('workout.log', { number: 2 }));
    expect(load().props.value).toBe('60');
  });

  test('Use: the set logged at the lighter weight carries the mark for the next session; the set after it does not (K-1262, K-1263)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets()[0].body).toMatchObject({ loadKg: 60, wentLighter: true });
    await toSet(t('workout.log', { number: 2 }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 2 }) }));
    expect(sets()[1].body).toMatchObject({ loadKg: 60 });
    expect(sets()[1].body).not.toHaveProperty('wentLighter');
  });

  test('a marked set deleted: the set logged again in its place carries no mark (K-1263 review)', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets()[0].body).toMatchObject({ wentLighter: true });
    await toSet(t('workout.log', { number: 2 }));
    await openDone();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('workout.doneSet', { number: '1', set: '60 kg × ', left: '' }).split('60 kg × ')[0]}`) }));
    await fireEvent.press(within(screen.getByTestId('edit-set')).getByRole('button', { name: t('workout.edit.delete') }));
    await screen.findByText(t('workout.setDeleted'));
    await toSet(t('workout.log', { number: 1 }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets().at(-1)?.body).not.toHaveProperty('wentLighter');
  });

  test('Keep sends no mark: the weight shown was the person\'s answer', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '62.5 kg' }) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets()[0].body).not.toHaveProperty('wentLighter');
  });

  test('free: no subscription is read, and going lighter shows no lock and no plans (ADR-096, ADR-091 Ek 3)', async () => {
    // The screen's services have no subscription at all: reading one would fail the screen. A load cut is never a selling moment.
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    expect(screen.queryByText(t('subscription.seePlans'))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '60 kg' }) }));
    expect(screen.queryByText(t('subscription.seePlans'))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(sets()[0].body).toMatchObject({ wentLighter: true });
    expect(screen.queryByText(t('subscription.seePlans'))).toBeNull();
  });

  test('Keep leaves the weight as it is and puts the question away', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await ask();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '62.5 kg' }) }));
    expect(load().props.value).toBe('62.5');
    expect(screen.queryByText(t('workout.tooHeavy.ask'))).toBeNull();
  });

  test('no link where the server has no lighter load, or the weight shown is not above it', async () => {
    withBench({ ...DAY.exercises[0] });
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByText(t('workout.tooHeavy.link'))).toBeNull();
    await screen.unmount();
    withBench(TARGET);
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.changeText(load(), '57.5');
    expect(screen.queryByText(t('workout.tooHeavy.link'))).toBeNull();
  });

  test('the asking is said (K-815), and it is the weight in the user\'s unit', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      mockUnits = 'IMPERIAL';
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await ask();
      expect(said).toHaveBeenLastCalledWith(t('workout.tooHeavy.ask'));
      expect(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: formatLoad(60, 'IMPERIAL') }) })).toBeOnTheScreen();
    } finally {
      said.mockRestore();
    }
  });
});

describe('the target line when the target is last time (K-973)', () => {
  const withBench = (bench: Schemas['PlannedExercise']) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [bench, DAY.exercises[1]] }] } } };
  };

  test('the target is the best set of last time: it is not beaten and last time at once', async () => {
    withBench({ ...DAY.exercises[0], lastBestSet: { loadKg: 62.5, reps: 6, rir: 1 } });
    await show();
    const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
    expect(said).toContain(t('workout.goal.again'));
    expect(said).toContain('62.5 kg × 6'); // K1 (K-1585): the numbers are in the boxes
    expect([screen.getByLabelText('Weight (kg)').props.value, screen.getByLabelText('Reps').props.value]).toEqual(['62.5', '6']);
    expect(said).not.toContain(t('workout.goal.beat'));
    expect(screen.queryByText(/Last:/)).toBeNull();
  });

  test('a target past last time is still beat last time, with last time beside it', async () => {
    withBench({ ...DAY.exercises[0], lastBestSet: { loadKg: 62.5, reps: 5, rir: 1 } });
    await show();
    const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
    expect(said).toContain(t('workout.goal.beat'));
    expect(said).toContain(t('workout.goal.last', { set: '62.5 kg × 5' }));
  });

  test('a move with its last time and no target: last time, and the weight to pick', async () => {
    withBench({ exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, lastBestSet: { loadKg: 60, reps: 8, rir: 1 }, calibrationStepKg: 2.5 });
    await show();
    const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
    // K1 (K-1556): last time is not the set to make: the plan's reps are the headline, last time is named as last time.
    expect(said).toContain(t('workout.goal.lastTime', { set: '60 kg × 8' }));
    expect(goalNode).toHaveTextContent(t('workout.goal.reps', { reps: '6-10' }));
    expect(screen.getByTestId('goal-last', { includeHiddenElements: true })).toHaveTextContent(t('workout.goal.lastTime', { set: '60 kg × 8' }));
    expect(screen.getByLabelText(t('workout.repsLabel')).props.value).toBe('8'); // what the fields suggest is inside it
    expect(said).toContain(t('workout.goal.pick'));
    expect(said).not.toContain(t('workout.goal.beat'));
  });
});

describe('a swapped move starts with the server\'s table for it (K-973, ADR-075 Ek 7, Ek 8)', () => {
  const DUMBBELL = t('exercises.dumbbell_bench_press.name');
  const INCLINE = t('exercises.incline_dumbbell_press.name');
  const CATALOG = [
    ...EXERCISES,
    { id: 'dumbbell_bench_press', load: 'EXTERNAL', unilateral: false },
    { id: 'incline_dumbbell_press', load: 'EXTERNAL', unilateral: false },
  ] as Schemas['Exercise'][];
  const TABLES = [
    { exerciseId: 'dumbbell_bench_press', lastBestSet: { loadKg: 30, reps: 10, rir: 1 }, lighterLoadKg: 27.5, heavierLoadKg: 32.5, calibrationStepKg: 2.5 },
    { exerciseId: 'incline_dumbbell_press', calibrationStepKg: 2.5 },
  ];
  const serve = (tables: typeof TABLES | undefined) => {
    mockData = {
      program: {
        state: 'ready',
        value: {
          ...PROGRAM,
          days: [
            {
              ...DAY,
              exercises: [
                { ...DAY.exercises[0], swapOptions: ['dumbbell_bench_press', 'incline_dumbbell_press'], ...(tables === undefined ? {} : { swapTables: tables }) },
                { ...DAY.exercises[1], swapOptions: [] },
              ],
            },
          ],
        },
      },
      exercises: { state: 'ready', value: CATALOG },
      kept: false,
    };
  };
  const load = () => screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') }));
  const swapTo = async (name: string, from = 'Bench press') => {
    await more(t('swap.label', { move: from }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
  };

  test("its own last time, and its weight (the server's best set of it); a move never done: no weight, and Log set waiting for one", async () => {
    serve(TABLES);
    await show();
    await swapTo(DUMBBELL);
    expect(load().props.value).toBe('30');
    expect(screen.getByRole('button', { name: t('workout.log', { number: 1 }) })).toBeEnabled();
    const goalNode = screen.getByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel);
    expect(said).toContain(t('workout.goal.lastTime', { set: '30 kg × 10' }));
    expect(goalNode).toHaveTextContent(t('workout.goal.reps', { reps: '6-10' })); // K1 (K-1556)
    await swapTo(INCLINE, DUMBBELL);
    expect(load().props.value).toBe('');
    expect(screen.getByRole('button', { name: t('workout.log', { number: 1 }) })).toBeDisabled();
  });

  test('"Too heavy?" is the new move\'s own lighter load', async () => {
    serve(TABLES);
    await show();
    await swapTo(DUMBBELL);
    await more(t('workout.tooHeavy.label'));
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.use', { load: '27.5 kg' }) })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('workout.tooHeavy.keep', { load: '30 kg' }) })).toBeOnTheScreen();
  });

  test('2+ reps left on the first set offers the new move\'s calibration step', async () => {
    serve(TABLES);
    await show();
    await swapTo(INCLINE);
    await fireEvent.changeText(load(), '24');
    await fireEvent.press(screen.getByRole('button', { name: '2+' }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(await screen.findByText(t('workout.calibrate.light', { load: '26.5 kg' }))).toBeOnTheScreen();
  });

  test('the planned move\'s own target is not the new move\'s: back to the planned move, its target is back', async () => {
    serve(TABLES);
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(load().props.value).toBe('62.5');
    expect(String(screen.getByTestId('goal').props.accessibilityLabel)).toContain(t('workout.goal.start'));
  });

  test('an older server sends no tables: the move starts bare, as before, with no Too heavy? and no offer', async () => {
    serve(undefined);
    await show();
    await swapTo(DUMBBELL);
    expect(load().props.value).toBe('');
    expect(String(screen.getByTestId('goal').props.accessibilityLabel)).toContain(t('workout.goal.first'));
    await fireEvent.changeText(load(), '30');
    expect(screen.queryByText(t('workout.tooHeavy.link'))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '2+' }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.log', { number: 1 }) }));
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByText(/Next set/)).toBeNull();
  });
});

describe('the moves swapped away from (K-973, ADR-075 Ek 7, Ek 8)', () => {
  const DUMBBELL = t('exercises.dumbbell_bench_press.name');
  const INCLINE = t('exercises.incline_dumbbell_press.name');
  const ROW = t('exercises.one_arm_dumbbell_row.name');
  const CATALOG = [
    ...EXERCISES,
    { id: 'dumbbell_bench_press', load: 'EXTERNAL', unilateral: false },
    { id: 'incline_dumbbell_press', load: 'EXTERNAL', unilateral: false },
  ] as Schemas['Exercise'][];
  beforeEach(() => {
    mockData = {
      program: {
        state: 'ready',
        value: {
          ...PROGRAM,
          days: [{ ...DAY, exercises: [{ ...DAY.exercises[0], swapOptions: ['dumbbell_bench_press', 'incline_dumbbell_press'] }, { ...DAY.exercises[1], swapOptions: [] }] }],
        },
      },
      exercises: { state: 'ready', value: CATALOG },
      kept: false,
    };
  });
  const swapTo = async (name: string, from = 'Bench press') => {
    await more(t('swap.label', { move: from }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
  };
  const typeAndLog = async (button: string, kg = '20') => {
    await toSet(button); // after a set the rest has the screen (K-1207): Ready first, the card is under it
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), kg);
    await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
    await fireEvent.press(await screen.findByLabelText(button));
  };
  const side = (number: number, which: 'LEFT' | 'RIGHT') => t('workout.logSide', { number, side: t(`workout.sideName.${which}`) });
  const partnerLine = (name: string) => t('superset.with', { names: name });

  test('kept with the swaps: the move left, and the one it was swapped for in turn', async () => {
    await show();
    await swapTo(DUMBBELL);
    expect(mockLeft).toEqual({ workout: 'w1', left: ['bench_press'] });
    await typeAndLog(t('workout.log', { number: 1 }), '30');
    await toSet(t('workout.log', { number: 2 }));
    await swapTo(INCLINE, DUMBBELL);
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: { bench_press: 'incline_dumbbell_press' } });
    expect(mockLeft).toEqual({ workout: 'w1', left: ['bench_press', 'dumbbell_bench_press'] });
  });

  test('a swap\'s Undo keeps what was kept before it', async () => {
    await show();
    await swapTo(DUMBBELL);
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: {} });
    expect(mockLeft).toEqual({ workout: 'w1', left: [] });
  });

  test('opened again, the move swapped away from is not a member of the superset it left', async () => {
    await show();
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: ROW }) }));
    await swapTo(DUMBBELL);
    await typeAndLog(t('workout.log', { number: 1 }), '30'); // the dumbbell press, set 1 of its own
    await typeAndLog(side(1, 'LEFT'));
    await typeAndLog(side(1, 'RIGHT'));
    await toSet(t('workout.log', { number: 2 }));
    await swapTo(INCLINE, DUMBBELL); // swapped again: the dumbbell press is out of the round, its sets carry the superset
    await typeAndLog(t('workout.log', { number: 1 }), '25');
    await typeAndLog(side(2, 'LEFT'));
    await typeAndLog(side(2, 'RIGHT'));
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(screen.getByText(partnerLine(ROW))).toBeOnTheScreen();
    await screen.unmount();
    await show();
    expect(await screen.findByText(partnerLine(ROW))).toBeOnTheScreen();
  });

  test('added again with Add a move: its sets are open after the screen is opened again', async () => {
    // The add panel names every move it lists.
    mockData = { ...mockData, exercises: { state: 'ready', value: CATALOG.map((m) => ({ ...m, nameKey: `exercises.${m.id}.name` })) as Schemas['Exercise'][] } };
    await show();
    await swapTo(DUMBBELL); // the bench is out of the session, with no sets
    await typeAndLog(t('workout.log', { number: 1 }), '30');
    await backToCard();
    await more(t('workout.add.open'));
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'bench');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: 'Bench press' }) }));
    await fireEvent.press(await screen.findByText(t('addMove.justToday')));
    expect(mockLeft).toEqual({ workout: 'w1', left: [] }); // no longer a move left
    await typeAndLog(t('workout.log', { number: 1 }), '60');
    await toSet(t('workout.log', { number: 2 }));
    await screen.unmount();
    await show();
    await pickMove('Bench press');
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen(); // open, not closed as a move left
  });

  test('a move swapped away from, its sets done, holds back neither the finish nor the next move', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 }))); // the bench, set 1
    await toSet(t('workout.log', { number: 2 }));
    await swapTo(DUMBBELL);
    await typeAndLog(t('workout.log', { number: 1 }), '30');
    await typeAndLog(t('workout.log', { number: 2 }), '30');
    await typeAndLog(t('workout.log', { number: 3 }), '30');
    await pickMove(ROW);
    await typeAndLog(side(1, 'LEFT'));
    await typeAndLog(side(1, 'RIGHT'));
    await typeAndLog(side(2, 'LEFT'));
    await typeAndLog(side(2, 'RIGHT'));
    const dock = within(await screen.findByTestId('dock'));
    expect(await dock.findByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    expect(dock.queryByRole('button', { name: t('workout.next', { name: 'Bench press' }) })).toBeNull();
  });

  test('its dot is there, with the sets it has, done', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await swapTo(DUMBBELL);
    await pickMove('Bench press');
    // K1 (K-1238): logged with no reps left picked, the done row says the set without it.
    expect(screen.getByLabelText(t('workout.doneSetNoLeft', { number: '1', set: '62.5 kg × 6' }))).toBeOnTheScreen();
    expect(screen.queryByLabelText(t('workout.log', { number: 2 }))).toBeNull(); // no open row to log
  });
});

// K-973 (ADR-075 #4): the analysis line after the sets of a move, the server's numbers in en.json templates; read from the
// sets as they are, so a set corrected, deleted or skipped changes it by itself.
describe('the analysis line after the sets (K-973, ADR-075 #4)', () => {
  const BENCH: Schemas['PlannedExercise'] = {
    ...DAY.exercises[0],
    nextLoadKg: 62.5,
    nextReps: 7,
    lastBestSet: { loadKg: 62.5, reps: 6, rir: 1 },
    nextLoadAtTopKg: 65,
  };
  const serve = (bench: Schemas['PlannedExercise'], extra: Partial<Schemas['Program']> = {}) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, ...extra, days: [{ ...DAY, exercises: [bench, DAY.exercises[1]] }] } } };
  };
  const reps = () => screen.getByLabelText(t('workout.repsLabel'));
  const logWith = async (n: number, count?: string) => {
    await toSet(t('workout.log', { number: n })); // after a set the rest has the screen: Ready first (K-1207)
    if (count !== undefined) await fireEvent.changeText(reps(), count);
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.log', { number: n }) }));
    // K-1207: what the sets said is on the rest, while it runs; the last set of a move has no rest, and there it is under the move's
    // set rows (K1, K-1238: the rows are open, no folded line to open).
    await waitFor(() => {
      // K-1440: after a move's last set the rest before the next move has the page (its dial, and what the sets said).
      if (screen.queryByTestId('rest') === null && screen.queryByTestId('set-rows') === null && screen.queryByTestId('rest-between') === null)
        throw new Error('neither the rest nor the set rows');
    });
  };
  beforeEach(() => serve(BENCH));

  test("after a set: reps against last time, and what the server says comes at the top", async () => {
    await show();
    await logWith(1);
    expect(await screen.findByText("+1 rep vs last time.")).toBeOnTheScreen();
  });

  // K1 (K-1585): was on the rest's page, on the card of the set just done. It takes the place of the move's facts for as long as the rest runs.
  test('it is said during the rest, over the sets it is about, and not in the dock; gone with the rest', async () => {
    await show();
    await logWith(1);
    const line = within(screen.getByTestId('session-scroll')).getByTestId('insight');
    expect(line.props.accessibilityLabel).toBe("+1 rep vs last time.");
    expect(within(screen.getByTestId('dock')).queryByTestId('insight')).toBeNull();
    await backToCard();
    expect(screen.queryByTestId('insight')).toBeNull();
  });

  test('the best set of the move today, not the last one: 9 then 6 still reads the 9', async () => {
    await show();
    await logWith(1, '9');
    await screen.findByText("+3 reps vs last time.");
    await logWith(2, '6');
    expect(await screen.findByText("+3 reps vs last time.")).toBeOnTheScreen(); // on the rest: the best of the move, not the last set
  });

  // K1 (K-1238, ADR-094 Ek 2): the line is the rest's to say (not on the set card), so what a correction or a delete changes is read on the
  // next rest; the rows are open (no folded line), and a set logged with no reps left picked is said without it.
  test('a set corrected changes the line: the next rest reads the corrected set', async () => {
    await show();
    await logWith(1, '9');
    await screen.findByText("+3 reps vs last time.");
    await backToCard();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSetNoLeft', { number: '1', set: '62.5 kg × 9' }) }));
    const editor = within(screen.getByTestId('edit-set'));
    await fireEvent.press(editor.getByRole('button', { name: stepName('lessReps') }));
    await fireEvent.press(editor.getByRole('button', { name: t('workout.edit.done') }));
    await logWith(2, '6');
    expect(await screen.findByText("+2 reps vs last time.")).toBeOnTheScreen(); // the corrected 8 is the best now, not the 9
  });

  test('a set deleted takes its part of the line with it: the next rest reads the sets that are left', async () => {
    await show();
    await logWith(1, '9');
    await screen.findByText("+3 reps vs last time.");
    await backToCard();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSetNoLeft', { number: '1', set: '62.5 kg × 9' }) }));
    await fireEvent.press(within(screen.getByTestId('edit-set')).getByRole('button', { name: t('workout.edit.delete') }));
    await waitFor(() => expect(screen.queryByRole('button', { name: t('workout.doneSetNoLeft', { number: '1', set: '62.5 kg × 9' }) })).toBeNull());
    expect(screen.queryByTestId('insight')).toBeNull();
    await logWith(1, '6'); // the deleted set's row is the one under way again
    await screen.findByTestId('rest');
    expect(screen.queryByText("+3 reps vs last time.")).toBeNull(); // the 9 is gone: today is the 6
  });

  test('a set skipped is no set: no line', async () => {
    await show();
    await more(t('workout.skipSetLabel'));
    expect(screen.queryByTestId('insight')).toBeNull();
  });

  test('the same as last time, fewer reps, no earlier session, below the range', async () => {
    await show();
    await logWith(1, '6');
    expect(await screen.findByText(t('workout.insight.same'))).toBeOnTheScreen();
    await screen.unmount();
    mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
    serve({ ...BENCH, lastBestSet: { loadKg: 62.5, reps: 8, rir: 1 } });
    await show();
    await logWith(1, '7');
    expect(await screen.findByText(t('workout.insight.logged'))).toBeOnTheScreen();
    await screen.unmount();
    mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
    const { lastBestSet: _none, ...first } = BENCH;
    serve(first);
    await show();
    await logWith(1, '7');
    expect(await screen.findByText(t('workout.insight.logged'))).toBeOnTheScreen();
    await screen.unmount();
    mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
    serve(BENCH);
    await show();
    await logWith(1, '5');
    expect(await screen.findByText(t('workout.insight.below'))).toBeOnTheScreen();
  });

  test('a move whose load the weekly call holds: said again, as called', async () => {
    serve(BENCH, { loadHeldSince: '2026-10-05' });
    await show();
    await logWith(1, '8');
    expect(await screen.findByText(t('workout.insight.held', { reps: 8 }))).toBeOnTheScreen();
  });

  test('the weight of the next session only once every planned set is at the top: one set there promises nothing', async () => {
    await show();
    await logWith(1, '10');
    expect(await screen.findByText('+4 reps vs last time.')).toBeOnTheScreen();
    expect(screen.queryByText(/next time/)).toBeNull();
    await logWith(2, '10');
    await toSet(t('workout.log', { number: 3 }));
    expect(screen.queryByText(/next time/)).toBeNull();
    await logWith(3, '10');
    expect(await screen.findByText('+4 reps vs last time. Top of the range: 65 kg next time.')).toBeOnTheScreen();
  });

  test('every set done but the last short of the top: still no weight', async () => {
    await show();
    await logWith(1, '10');
    await logWith(2, '10');
    await logWith(3, '9');
    expect(await screen.findByText('+4 reps vs last time.')).toBeOnTheScreen();
    expect(screen.queryByText(/next time/)).toBeNull();
  });

  test('a lb user reads the weight in lb', async () => {
    mockUnits = 'IMPERIAL';
    await show();
    await logWith(1, '10');
    await logWith(2, '10');
    await logWith(3, '10');
    expect(await screen.findByText(`+4 reps vs last time. Top of the range: ${formatLoad(65, 'IMPERIAL')} next time.`)).toBeOnTheScreen();
  });

  test('"again, as called" only for the weight of last time at the weight called; a lighter weight is logged', async () => {
    serve(BENCH, { loadHeldSince: '2026-10-05' });
    await show();
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '60');
    await logWith(1, '8');
    expect(await screen.findByText(t('workout.insight.logged'))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.insight.held', { reps: 8 }))).toBeNull();
  });

  test('a move with no target gets the calibration\'s words, not this line', async () => {
    serve({ ...BENCH, nextLoadKg: undefined, nextReps: undefined, nextLoadAtTopKg: undefined, lastBestSet: undefined, calibrationStepKg: 2.5 });
    // Its first session: the phone has nothing of it.
    mockRecords = mockRecords.filter((r) => r.clientId === 'w1');
    await show();
    await fireEvent.changeText(screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '40');
    await logWith(1, '8');
    expect(await screen.findByText(t('workout.calibrate.found', { load: '40 kg' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.insight.logged'))).toBeNull();
  });
});

// K-973 (ADR-074 #3, ADR-075 #6): after the last move, the cardio the program plans after the weights today is the session's
// last step: Done, Later today or Skip today, then Finish. Time, not calories; the done is kept on the phone first.
describe('the last step: cardio (K-973, ADR-074 #3, ADR-075 #6)', () => {
  const CARDIO: Schemas['ProgramCardio'] = {
    source: 'GENERATED',
    minutes: 30,
    sessionsPerWeek: 3,
    sessions: [{ weekday: 'MONDAY', place: 'AFTER_LIFT' }],
    doneThisWeek: 0,
    afterLiftOverLine: false,
  };
  // One move of one set: the first set done is the last move done. The session's own day is its start's (a Monday).
  const ONE_SET = { ...DAY.exercises[0], baseSets: 1, sets: 1 };
  const serve = (cardio: Schemas['ProgramCardio'] | undefined, extra: Partial<Schemas['Program']> = {}) => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, ...extra, cardio, days: [{ ...DAY, exercises: [ONE_SET] }] } } };
  };
  const dock = () => within(screen.getByTestId('dock'));
  const cardioRecords = () => mockRecord.mock.calls.map(([o]) => o).filter((o) => o.kind === 'cardio');
  const lastSet = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.log', { number: 1 }) }));
  const toCardio = async () => {
    await lastSet();
    await fireEvent.press(await dock().findByRole('button', { name: t('workout.cardio.next') }));
  };
  beforeEach(() => serve(CARDIO));

  test('after the last move the dock says Next: cardio instead of Finish workout', async () => {
    await show();
    await lastSet();
    expect(await dock().findByRole('button', { name: t('workout.cardio.next') })).toBeOnTheScreen();
    expect(dock().queryByRole('button', { name: t('workout.finish') })).toBeNull();
  });

  test('the step: cardio, easy, its minutes, the pace; Done, Later today, Skip today, Finish; no calorie number', async () => {
    await show();
    await toCardio();
    expect(screen.getByText(t('workout.cardio.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('workout.cardio.length', { minutes: 30 }))).toBeOnTheScreen();
    expect(screen.getByText(t('workout.cardio.talk'))).toBeOnTheScreen();
    expect(dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeOnTheScreen();
    expect(dock().getByRole('button', { name: t('workout.cardio.later') })).toBeOnTheScreen();
    expect(dock().getByRole('button', { name: t('workout.cardio.skip') })).toBeOnTheScreen();
    expect(dock().getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    expect(screen.queryByText(/kcal|calorie/i)).toBeNull();
  });

  // K-1442 (ADR-242, the founder in the gym: on the bike the app had nothing to do, and Done had to be tapped with it open).
  describe('the cardio timed (K-1442)', () => {
    test('Start: the clock counts here and on the lock screen, "done" is set for the goal, and Done logs the minutes gone by', async () => {
      jest.useFakeTimers({ advanceTimers: true });
      jest.setSystemTime(new Date('2026-09-28T17:30:00Z')); // the fixture's session, open half an hour: it has its activity
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        expect(screen.getByTestId('cardio-clock')).toBeOnTheScreen();
        expect(mockServices.cardioClock.start).toHaveBeenCalledWith('2026-09-28', expect.objectContaining({ minutes: 30 }), expect.any(String));
        expect(lastLive()).toMatchObject({ phase: 'cardio', canDone: true });
        expect(dock().queryByRole('button', { name: t('workout.finish') })).toBeNull(); // the clock runs: Done or Stop
        jest.setSystemTime(Date.now() + 18 * 60_000 + 20_000);
        await act(async () => jest.advanceTimersByTime(1000));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 18 }) }));
        expect(cardioRecords()).toEqual([{ kind: 'cardio', body: expect.objectContaining({ day: '2026-09-28', minutes: 18 }) }]);
        expect(mockServices.cardioClock.stop).toHaveBeenCalled();
        expect(await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 18 }))).toBeOnTheScreen();
      } finally {
        jest.useRealTimers();
      }
    });

    test('Stop logs nothing and the step is as it was', async () => {
      await show();
      await toCardio();
      await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
      await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.stopLabel') }));
      expect(screen.queryByTestId('cardio-clock')).toBeNull();
      expect(cardioRecords()).toEqual([]);
      expect(mockServices.cardioClock.stop).toHaveBeenCalled();
      expect(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) })).toBeOnTheScreen();
    });

    test('"Log it" on the lock screen logs the cardio under way', async () => {
      jest.useFakeTimers({ advanceTimers: true });
      jest.setSystemTime(new Date('2026-09-28T17:30:00Z'));
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        expect(lastLive()).toMatchObject({ phase: 'cardio' });
        await act(async () => mockLive.handler?.('done', 'bench_press-1')); // a press drawn for a set: not this cardio's
        expect(cardioRecords()).toEqual([]);
        await act(async () => mockLive.handler?.('done', lastLive().doneKey));
        expect(cardioRecords()).toEqual([{ kind: 'cardio', body: expect.objectContaining({ minutes: 1 }) }]);
      } finally {
        jest.useRealTimers();
      }
    });

    // K-1443 (ADR-245): a watch's workout of the same time is offered at Done.
    test('Health connected: the reason and Continue first, then a workout of the same time offered; Use logs its minutes and kind from Health', async () => {
      jest.useFakeTimers({ advanceTimers: true });
      jest.setSystemTime(new Date('2026-09-28T17:30:00Z'));
      mockServices.health.available = true;
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        const start = Date.now();
        mockServices.health.readWorkouts.mockImplementationOnce(async () => [{ start: new Date(start - 60_000), end: new Date(start + 32 * 60_000), activityType: 13, seconds: 33 * 60 }]);
        jest.setSystemTime(start + 20 * 60_000);
        await act(async () => jest.advanceTimersByTime(1000));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 20 }) }));
        const card = within(await screen.findByTestId('cardio-health'));
        expect(card.getByText(t('workout.cardio.health.askTitle'))).toBeOnTheScreen();
        expect(cardioRecords()).toEqual([]); // nothing logged while it asks
        await fireEvent.press(card.getByRole('button', { name: t('workout.cardio.health.askYes') }));
        await waitFor(() => expect(mockServices.health.requestWorkouts).toHaveBeenCalled());
        const found = within(await screen.findByTestId('cardio-health'));
        expect(found.getByText(t('workout.cardio.health.found', { kind: t('cardio.kind.BIKE'), minutes: 33 }))).toBeOnTheScreen();
        await fireEvent.press(found.getByRole('button', { name: t('workout.cardio.health.use', { minutes: 33 }) }));
        expect(cardioRecords()).toEqual([{ kind: 'cardio', body: expect.objectContaining({ minutes: 33, kind: 'BIKE', source: 'APPLE_HEALTH' }) }]);
      } finally {
        mockServices.health.available = false;
        jest.useRealTimers();
      }
    });

    test('Health connected, already asked, nothing there: Done logs the timed minutes at once', async () => {
      mockServices.health.available = true;
      mockServices.cardioClock.workoutsAnswer.mockImplementation(async () => 'yes');
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 1 }) }));
        await waitFor(() => expect(cardioRecords()).toEqual([{ kind: 'cardio', body: expect.objectContaining({ minutes: 1, source: 'MANUAL' }) }]));
        expect(mockServices.health.requestWorkouts).not.toHaveBeenCalled();
      } finally {
        mockServices.health.available = false;
        mockServices.cardioClock.workoutsAnswer.mockImplementation(async () => null);
      }
    });

    test('Not now logs the timed minutes, and is not asked again', async () => {
      mockServices.health.available = true;
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 1 }) }));
        await fireEvent.press(within(await screen.findByTestId('cardio-health')).getByRole('button', { name: t('workout.cardio.health.askNo') }));
        await waitFor(() => expect(cardioRecords()).toEqual([{ kind: 'cardio', body: expect.objectContaining({ source: 'MANUAL' }) }]));
        expect(mockServices.cardioClock.answerWorkouts).toHaveBeenCalledWith('no');
        expect(mockServices.health.requestWorkouts).not.toHaveBeenCalled();
      } finally {
        mockServices.health.available = false;
      }
    });

    test('Not now kept: Health is never read on a later cardio (Codex review, V3)', async () => {
      mockServices.health.available = true;
      mockServices.cardioClock.workoutsAnswer.mockImplementation(async () => 'no');
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 1 }) }));
        await waitFor(() => expect(cardioRecords()).toHaveLength(1));
        expect(mockServices.health.readWorkouts).not.toHaveBeenCalled();
        expect(screen.queryByTestId('cardio-health')).toBeNull();
      } finally {
        mockServices.health.available = false;
        mockServices.cardioClock.workoutsAnswer.mockImplementation(async () => null);
      }
    });

    test('Stop while Health is asked: the card goes and nothing is logged (Codex review)', async () => {
      mockServices.health.available = true;
      try {
        await show();
        await toCardio();
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.startLabel', { minutes: 30 }) }));
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 1 }) }));
        await screen.findByTestId('cardio-health');
        await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.stopLabel') }));
        expect(screen.queryByTestId('cardio-health')).toBeNull();
        expect(cardioRecords()).toEqual([]);
      } finally {
        mockServices.health.available = false;
      }
    });

    test('a clock kept on the phone for the day (the app killed meanwhile) is found again', async () => {
      mockServices.cardioClock.read.mockImplementation(async () => ({ startedAt: Date.now() - 5 * 60_000, minutes: 30, kind: undefined, effort: undefined }));
      try {
        await show();
        await lastSet(); // the step opens by itself on the kept clock: no Next: cardio pressed (review of K-1442)
        expect(await screen.findByTestId('cardio-clock')).toBeOnTheScreen();
        expect(dock().getByRole('button', { name: t('workout.cardio.running', { minutes: 5 }) })).toBeOnTheScreen();
      } finally {
        mockServices.cardioClock.read.mockImplementation(async () => null);
      }
    });
  });

  test('Done is kept on the phone first: the day, the minutes, typed; offline too; and said', async () => {
    mockData = { ...mockData, kept: true };
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      await show();
      await toCardio();
      await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) }));
      expect(cardioRecords()).toEqual([{ kind: 'cardio', body: { clientId: expect.any(String), day: '2026-09-28', minutes: 30, source: 'MANUAL' } }]);
      expect(await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }))).toBeOnTheScreen();
      expect(said).toHaveBeenCalledWith(t('workout.cardio.loggedSaid', { minutes: 30 }));
      // K-1274: where it goes is said once, the same line as the Train tab's Plan / Done.
      expect(screen.getByText(t('train.cardioGoes'))).toBeOnTheScreen();
      expect(mockPOST).not.toHaveBeenCalled();
      // Done once: it is not offered again, and the way on is Finish.
      expect(dock().queryByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeNull();
      expect(dock().getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    } finally {
      said.mockRestore();
    }
  });

  test('two taps in one frame log it once', async () => {
    await show();
    await toCardio();
    const done = dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) });
    await fireEvent.press(done);
    await fireEvent.press(done);
    expect(cardioRecords()).toHaveLength(1);
  });

  test('Later today and Skip today send nothing and need no catch-up; Finish is the way on', async () => {
    await show();
    await toCardio();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.later') }));
    expect(screen.getByText(t('workout.cardio.laterSaid'))).toBeOnTheScreen();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.skip') }));
    expect(screen.getByText(t('workout.cardio.skipSaid'))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.cardio.laterSaid'))).toBeNull();
    expect(cardioRecords()).toEqual([]);
    expect(dock().getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
  });

  // Final walk of phase 7 (#684): a choice can be taken back, and one primary button shows at a time.
  const filled = () => screen.getAllByRole('button').filter((b) => StyleSheet.flatten(b.props.style)?.backgroundColor === palettes.light.cta).map((b) => b.props.accessibilityLabel);

  test('Later today and Skip today offer Undo (the Undo bar), and undone, the step is as it was', async () => {
    await show();
    await toCardio();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.later') }));
    const bar = within(screen.getByTestId('undo-bar'));
    expect(bar.getByText(t('workout.cardio.laterSaid'))).toBeOnTheScreen();
    expect(screen.getAllByText(t('workout.cardio.laterSaid'))).toHaveLength(1);
    await fireEvent.press(bar.getByRole('button', { name: t('workout.undoLabel') }));
    expect(screen.queryByTestId('undo-bar')).toBeNull();
    expect(screen.queryByText(t('workout.cardio.laterSaid'))).toBeNull();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.skip') }));
    expect(within(screen.getByTestId('undo-bar')).getByText(t('workout.cardio.skipSaid'))).toBeOnTheScreen();
  });

  // K1 (K-1442, ADR-242): the one primary was Done; it is Start now (Done, the minutes chosen, stays one tap away).
  // K1 (K-1585, ADR-288 §3): beside the header's Finish, filled on every page.
  test('one primary button at a time under the header: Start until a choice is made, then Finish workout', async () => {
    await show();
    await toCardio();
    expect(filled()).toEqual([t('workout.endLabel'), t('workout.cardio.startLabel', { minutes: 30 })]);
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.later') }));
    expect(filled()).toEqual([t('workout.endLabel'), t('workout.finish')]);
  });

  test('a choice made, Next: cardio does not come back; the moves are one tap away on their dots', async () => {
    await show();
    await toCardio();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.skip') }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp('^Bench press, ') }));
    expect(screen.getByTestId('move-head')).toBeOnTheScreen();
    expect(dock().queryByRole('button', { name: t('workout.cardio.next') })).toBeNull();
    expect(dock().getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
  });

  // K1 (9b; ADR-094 Ek 2 › Uygulama #5, the founder chose to ask on the move's card): every move is done here, so its form was asked on
  // its card. K1 (K-1585): with nothing left to do no sheet opens at all, Finish is the finish.
  test('Finish from the step finishes the workout at once: no sheet, no form question of moves already asked', async () => {
    await show();
    await toCardio();
    await fireEvent.press(dock().getByRole('button', { name: t('workout.finish') }));
    expect(screen.queryByTestId('end-sheet')).toBeNull();
    expect(screen.queryByText(t('workout.form.title'))).toBeNull();
    expect(mockRecord.mock.calls.map(([o]) => o).filter((o) => o.kind === 'finish')).toHaveLength(1);
  });

  test('a cardio that cannot be kept is said, and the step stays', async () => {
    await show();
    await toCardio();
    mockRecord.mockImplementationOnce(async () => {
      throw new Error('disk');
    });
    await fireEvent.press(dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) }));
    expect(await screen.findByText(t('workout.cardio.failed'))).toBeOnTheScreen();
    expect(dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeEnabled();
  });

  describe('Done taken back, and Done kept once (review)', () => {
    const done = () => dock().getByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) });
    const undo = () => screen.queryByRole('button', { name: t('workout.cardio.undoLabel') });
    const cardioStored = () => mockRecords.filter((r) => r.kind === 'cardio');

    test('Done not sent yet has an Undo: the record is forgotten, the step is as before, and it is said', async () => {
      const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
      try {
        mockData = { ...mockData, kept: true };
        await show();
        await toCardio();
        await fireEvent.press(done());
        await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
        const button = undo();
        expect(button).toBeOnTheScreen();
        expect(button).toHaveStyle({ minHeight: tokens.size.touch });
        await fireEvent.press(button as NonNullable<typeof button>);
        expect(mockServices.workoutEdits.forgetUnsent).toHaveBeenCalledWith(cardioRecords()[0].body.clientId);
        expect(cardioStored()).toEqual([]);
        expect(said).toHaveBeenCalledWith(t('workout.cardio.undoneSaid'));
        expect(await dock().findByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeEnabled();
        expect(screen.queryByText(t('workout.cardio.loggedSaid', { minutes: 30 }))).toBeNull();
        expect(undo()).toBeNull();
        // Done again after taking it back: one record on the phone.
        await fireEvent.press(done());
        await waitFor(() => expect(cardioStored()).toHaveLength(1));
      } finally {
        said.mockRestore();
      }
    });

    test('Done already sent has no Undo: the contract has no delete for it', async () => {
      await show();
      await toCardio();
      mockRecord.mockImplementationOnce(async (o) => {
        await keep(o);
        mockRecords = mockRecords.map((r) => (r.kind === 'cardio' ? { ...r, state: 'SYNCED' } : r));
        return true;
      });
      await fireEvent.press(done());
      await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
      await waitFor(() => expect(undo()).toBeNull()); // once the record is read back as sent
      expect(dock().getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    });

    test('sent while the Undo was on the screen: it says so and the cardio stays logged', async () => {
      await show();
      await toCardio();
      await fireEvent.press(done());
      await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
      mockServices.workoutEdits.forgetUnsent.mockImplementationOnce(async () => false);
      await fireEvent.press(undo() as NonNullable<ReturnType<typeof undo>>);
      expect(await screen.findByText(t('workout.cardio.undoLate'))).toBeOnTheScreen();
      expect(cardioStored()).toHaveLength(1);
      expect(dock().queryByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeNull();
    });

    test('the record kept but the records not read back: Done is not offered again, and a second tap is not a second cardio', async () => {
      await show();
      await toCardio();
      mockWorkoutRecords.mockImplementationOnce(async () => {
        throw new Error('read');
      });
      await fireEvent.press(done());
      await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
      expect(dock().queryByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) })).toBeNull();
      expect(cardioStored()).toHaveLength(1);
    });

    test('a save that failed and is tried again is the same cardio: one clientId, however many taps', async () => {
      await show();
      await toCardio();
      mockRecord.mockImplementationOnce(async () => {
        throw new Error('disk'); // it may have reached the store before it failed: the id must not change
      });
      await fireEvent.press(done());
      expect(await screen.findByText(t('workout.cardio.failed'))).toBeOnTheScreen();
      await fireEvent.press(done());
      await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
      const ids = cardioRecords().map((o) => o.body.clientId);
      expect(ids).toHaveLength(2);
      expect(ids[1]).toBe(ids[0]);
      expect(cardioStored()).toHaveLength(1);
    });

    test('taken back and logged again, it is a new cardio (a new clientId)', async () => {
      await show();
      await toCardio();
      await fireEvent.press(done());
      await screen.findByText(t('workout.cardio.loggedSaid', { minutes: 30 }));
      await fireEvent.press(undo() as NonNullable<ReturnType<typeof undo>>);
      await fireEvent.press(await dock().findByRole('button', { name: t('workout.cardio.done', { minutes: 30 }) }));
      await waitFor(() => expect(cardioStored()).toHaveLength(1));
      const ids = cardioRecords().map((o) => o.body.clientId);
      expect(ids).toHaveLength(2);
      expect(ids[1]).not.toBe(ids[0]);
    });
  });

  describe('a workout discarded with cardio logged in it (ADR-075 Ek 9): the cardio is its own record and stays, and it says so', () => {
    const end = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.endLabel') }));
    const choose = (key: string) => fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t(key)}`) }));

    test('the discard says the cardio stays, and so does the page after it; nothing is deleted of the cardio', async () => {
      mockRecords = [
        ...mockRecords,
        record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, side: 'BOTH' }, 'w1'),
        record('cardio', 'c1', { clientId: 'c1', day: '2026-09-28', minutes: 30, source: 'MANUAL' }),
      ];
      await show();
      await more(t('workout.ending.discard')); // K1 (K-1585): every set is done, so Finish opens no sheet; the way to delete is in More
      expect(screen.getByText(t('workout.ending.discardNoteCardio'))).toBeOnTheScreen();
      expect(screen.queryByText(t('workout.ending.discardNote'))).toBeNull();
      await choose('workout.ending.discard');
      await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
      expect(await screen.findByText(t('workout.ending.discardedCardio'))).toBeOnTheScreen();
      expect(mockRecords.filter((r) => r.kind === 'cardio')).toHaveLength(1);
    });

    test('without a cardio logged, nothing is written under Discard ("nothing is saved" goes without saying)', async () => {
      mockRecords = [
        ...mockRecords,
        record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, side: 'BOTH' }, 'w1'),
      ];
      await show();
      await end();
      expect(screen.queryByText(t('workout.ending.discardNote'))).toBeNull();
      expect(screen.queryByText(t('workout.ending.discardNoteCardio'))).toBeNull();
    });
  });

  test('already logged today (the step was done and the screen opened again): straight to Finish', async () => {
    mockRecords = [
      ...mockRecords,
      record('cardio', 'c1', { clientId: 'c1', day: '2026-09-28', minutes: 30, source: 'MANUAL' }),
    ];
    await show();
    await lastSet();
    expect(await dock().findByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
    expect(dock().queryByRole('button', { name: t('workout.cardio.next') })).toBeNull();
  });

  test('the short version says the cardio is optional today', async () => {
    serve(CARDIO, { week: [{ programDayId: 'day-a', date: '2026-09-28', exerciseIds: ['bench_press'], short: true }] });
    await show();
    await toCardio();
    expect(screen.getByText(t('workout.cardio.optional'))).toBeOnTheScreen();
  });

  test('no step where the program has none that day: no cardio, turned off, another weekday, an easy day with no weights', async () => {
    for (const cardio of [
      undefined,
      { ...CARDIO, sessionsPerWeek: 0, sessions: [] },
      { ...CARDIO, sessions: [{ weekday: 'TUESDAY' as const, place: 'AFTER_LIFT' as const }] },
      { ...CARDIO, sessions: [{ weekday: 'MONDAY' as const, place: 'OFF_DAY_LOW_INTENSITY' as const }] },
    ]) {
      serve(cardio);
      await show();
      await lastSet();
      expect(await dock().findByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
      expect(dock().queryByRole('button', { name: t('workout.cardio.next') })).toBeNull();
      await screen.unmount();
      mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
    }
  });

  test('no step before the last move is done', async () => {
    serve(CARDIO);
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, cardio: CARDIO, days: [DAY] } } };
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.log', { number: 1 }) }));
    expect(screen.queryByText(t('workout.cardio.next'))).toBeNull();
  });
});

// K-1013 PR B (10 Oct walkthrough, round 3): the session's small findings.
describe('walkthrough round 3: the session (K-1013)', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');

  describe("a superset partner picked keeps the move's links in one piece", () => {
    const linked = async () => {
      await show();
      await more(t('superset.link'));
      await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: rowName }) }));
    };

    // K1 (K-1207): the "one row of links" is gone with the links; the partner line is under the move's name and More, and Not a superset
    // and Skip move are rows of the More sheet.
    test('the partner line has a line of its own under the name; Not a superset and Skip move are rows of the More sheet', async () => {
      await linked();
      const head = within(screen.getByTestId('move-head'));
      const line = head.getByText(t('superset.with', { names: rowName }));
      // Across the whole line, under the name (never squeezed beside it).
      expect(line).toHaveStyle({ flexBasis: '100%' });
      expect(screen.queryByRole('button', { name: t('superset.unlink') })).toBeNull();
      await openMore();
      const sheet = within(screen.getByTestId('more-sheet'));
      const unlink = sheet.getByRole('button', { name: t('superset.unlink') });
      const skip = sheet.getByRole('button', { name: t('workout.skipMoveLabel', { name: 'Bench press' }) });
      expect(unlink).toHaveStyle({ minHeight: tokens.size.touch });
      expect(skip).toHaveStyle({ minHeight: tokens.size.touch });
      expect(unlink.parent).toBe(skip.parent);
    });

    test('Not a superset still takes the link away, and Skip move is still there', async () => {
      await linked();
      await more(t('superset.unlink'));
      expect(screen.queryByText(t('superset.with', { names: rowName }))).toBeNull();
      await openMore();
      const sheet = within(screen.getByTestId('more-sheet'));
      expect(sheet.getByRole('button', { name: t('superset.link') })).toBeOnTheScreen();
      expect(sheet.getByRole('button', { name: t('workout.skipMoveLabel', { name: 'Bench press' }) })).toBeOnTheScreen();
    });
  });

  describe('a bodyweight move (pull-up): no weight to pick, no warm-up to log', () => {
    const PULL = { id: 'pull_up', nameKey: 'exercises.pull_up.name', load: 'BODYWEIGHT_PLUS_EXTERNAL', unilateral: false } as Schemas['Exercise'];
    const PUSH = { id: 'push_up', nameKey: 'exercises.push_up.name', load: 'BODYWEIGHT', unilateral: false } as Schemas['Exercise'];
    const serve = (exerciseId: string) => {
      mockData = {
        ...mockData,
        exercises: { state: 'ready', value: [...EXERCISES, PULL, PUSH] },
        program: {
          state: 'ready',
          // No target of its own (its first session): where "Pick a weight" used to be said.
          value: { ...PROGRAM, days: [{ ...DAY, exercises: [{ exerciseId, baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, calibrationStepKg: 2.5 }, DAY.exercises[1]] }] },
        },
      };
    };

    test.each(['pull_up', 'push_up'])('%s: the target line does not tell the person to pick a weight', async (id) => {
      serve(id);
      await show();
      const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
      expect(said).toContain(t('workout.goal.first'));
      expect(said).not.toContain(t('workout.goal.pick'));
      expect(screen.queryByText(t('workout.pick.why'))).toBeNull();
      expect(screen.queryByTestId('pick-weight')).toBeNull();
    });

    test.each(['pull_up', 'push_up'])('%s: no warm-up line, though it is the first move of the day', async (id) => {
      serve(id);
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(screen.queryByText(t('workout.warmup.title'))).toBeNull();
    });

    const withPlanned = (extra: Partial<Schemas['PlannedExercise']>) => {
      serve('pull_up');
      const day = (mockData.program as { value: Schemas['Program'] }).value.days[0];
      mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...day, exercises: [{ ...day.exercises[0], ...extra }, day.exercises[1]] }] } } };
    };

    test('a pull-up with a weight added (the server has +20 kg for it) keeps its warm-up: one easy set, the body alone', async () => {
      withPlanned({ nextLoadKg: 20, nextReps: 6 });
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(screen.getByText(t('workout.warmup.title'))).toBeOnTheScreen();
      expect(screen.getByText(t('workout.warmup.log', { number: 1 }))).toBeOnTheScreen();
    });

    test("last time's best set with a weight added is a known added load too", async () => {
      withPlanned({ lastBestSet: { loadKg: 10, reps: 6, rir: 1 } });
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(screen.getByText(t('workout.warmup.title'))).toBeOnTheScreen();
    });

    test('a weighted move (the bench) keeps its warm-ups and its weight to pick', async () => {
      mockData = {
        ...mockData,
        program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [{ exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, calibrationStepKg: 2.5 }, DAY.exercises[1]] }] } },
      };
      await show();
      const goalNode = await screen.findByTestId('goal');
    const said = String(goalNode.props.accessibilityLabel); // K1 (K-1207): the kind of target is the line's spoken label, not a second text
      expect(said).toContain(t('workout.goal.pick'));
      expect(screen.getByText(t('workout.warmup.title'))).toBeOnTheScreen();
    });
  });

  describe('a skip is said on the weights, not on the cardio step; a discarded session is not paused', () => {
    const ONE_SET = { ...DAY.exercises[0], baseSets: 1, sets: 1 };
    const CARDIO: Schemas['ProgramCardio'] = {
      source: 'GENERATED',
      minutes: 30,
      sessionsPerWeek: 3,
      sessions: [{ weekday: 'MONDAY', place: 'AFTER_LIFT' }],
      doneThisWeek: 0,
      afterLiftOverLine: false,
    };

    test('Skip move, then on to the cardio: the skipped band was there, and is gone on the cardio step', async () => {
      // The cardio comes after a session with a work set: the bench done, the row skipped.
      mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, cardio: CARDIO, days: [{ ...DAY, exercises: [ONE_SET, { ...DAY.exercises[1], baseSets: 1, sets: 1 }] }] } } };
      await show();
      await fireEvent.press(await screen.findByRole('button', { name: t('workout.log', { number: 1 }) }));
      await fireEvent.press(await screen.findByRole('button', { name: t('workout.next', { name: rowName }) }));
      await more(t('workout.skipMoveLabel', { name: rowName }));
      expect(await screen.findByText(t('workout.moveSkipped'))).toBeOnTheScreen();
      await fireEvent.press(await within(screen.getByTestId('dock')).findByRole('button', { name: t('workout.cardio.next') }));
      expect(screen.getByText(t('workout.cardio.title'))).toBeOnTheScreen();
      expect(screen.queryByText(t('workout.moveSkipped'))).toBeNull();
      expect(screen.queryByRole('button', { name: t('workout.undoLabel') })).toBeNull();
      // Back to the weights by a dot: the skip is said by its move, the old Undo band does not come back.
      await pickMove(rowName);
      expect(await screen.findByText(t('workout.moveIsSkipped'))).toBeOnTheScreen();
      expect(screen.queryByText(t('workout.moveSkipped'))).toBeNull();
      expect(screen.queryByRole('button', { name: t('workout.undoLabel') })).toBeNull();
    });

    test('discarded while paused: no "Paused" band over the Undo screen', async () => {
      const startedAt = new Date(Date.now() - 20 * 60_000).toISOString();
      mockRecords = [
        ...lastWeek(),
        record('workout', 'w2', { clientId: 'w2', startedAt, programDayId: 'day-a' }),
        record('set', 'b1', { clientId: 'b1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, rir: 1, side: 'BOTH' }, 'w2'),
      ];
      mockPause = { workout: 'w2', pause: { pausedAt: Date.now() - 60_000, pausedMs: 0 } };
      await show();
      expect(await screen.findByText(t('workout.paused'))).toBeOnTheScreen(); // paused to begin with
      expect(screen.getByTestId('session-clock').props.accessibilityLabel).toMatch(/paused/);
      await fireEvent.press(screen.getByRole('button', { name: t('workout.endLabel') }));
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${t('workout.ending.discard')}`) }));
      await fireEvent.press(screen.getByRole('button', { name: t('workout.ending.confirm') }));
      expect(await screen.findByText(t('workout.ending.discarded'))).toBeOnTheScreen();
      expect(screen.queryByText(t('workout.paused'))).toBeNull();
      // The clock in the header is not "paused" either, nor is Resume offered.
      expect(screen.getByTestId('session-clock').props.accessibilityLabel).not.toMatch(/paused/);
      expect(screen.queryByRole('button', { name: t('workout.resumeLabel') })).toBeNull();
    });
  });

  describe('"Add a move" lists the catalog before anything is typed', () => {
    const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    const CURL = { id: 'dumbbell_curl', nameKey: 'exercises.dumbbell_curl.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
    beforeEach(() => {
      mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT, CURL] } };
    });
    const pick = (name: string) => screen.queryByRole('button', { name: t('workout.add.pick', { name }) });

    test('opened, the moves not in the session are there by name; typing narrows them; clearing brings them back', async () => {
      await show();
      await more(t('workout.add.open'));
      expect(pick(t('exercises.lat_pulldown.name'))).toBeOnTheScreen();
      expect(pick(t('exercises.dumbbell_curl.name'))).toBeOnTheScreen();
      expect(pick('Bench press')).toBeNull(); // already in the session
      expect(screen.queryByText(t('workout.add.none'))).toBeNull();
      await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
      expect(pick(t('exercises.dumbbell_curl.name'))).toBeNull();
      await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), '');
      expect(pick(t('exercises.dumbbell_curl.name'))).toBeOnTheScreen();
    });

    test('Close is above the list, not at the foot of it', async () => {
      await show();
      await more(t('workout.add.open'));
      const order = (node: unknown): string[] =>
        typeof node === 'string' ? [node] : Array.isArray(node) ? node.flatMap(order) : order((node as { children?: unknown } | null)?.children ?? []);
      const texts = order(screen.toJSON());
      expect(texts.indexOf(t('workout.add.close'))).toBeGreaterThan(-1);
      expect(texts.indexOf(t('workout.add.close'))).toBeLessThan(texts.indexOf(t('exercises.lat_pulldown.name')));
    });

    test('a move picked from the list is added like a found one', async () => {
      await show();
      await more(t('workout.add.open'));
      await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.lat_pulldown.name') }) }));
      await fireEvent.press(await screen.findByText(t('addMove.justToday')));
      expect(await screen.findByRole('button', { name: new RegExp(`^${t('exercises.lat_pulldown.name')}, `) })).toBeOnTheScreen();
    });
  });
});

// A workout the server had open that this phone kept as its own (K-999, openSession.ts): the server's clientIds, SYNCED with its ids.
describe('continued from the server (K-999)', () => {
  const kept = () => {
    const startedAt = new Date(Date.now() - 30 * 60_000).toISOString();
    mockRecords = [
      ...lastWeek(),
      { ...record('workout', 'other-phone-w', { clientId: 'other-phone-w', startedAt, programDayId: 'day-a' }), serverId: 'srv-w' },
      {
        ...record('set', 'other-phone-s1', { clientId: 'other-phone-s1', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, rir: 2, side: 'BOTH' }, 'other-phone-w'),
        serverId: 'srv-s1',
      },
    ];
  };

  test("opens on the server's sets: the first is done, the next is the second", async () => {
    kept();
    await show();
    expect(await toSet(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test("the next set goes under the server's workout, and the set the server has is not logged again", async () => {
    kept();
    await show();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(sets()).toHaveLength(1);
    const [next] = sets();
    expect(next.workoutClientId).toBe('other-phone-w');
    expect(next.body.clientId).not.toBe('other-phone-s1');
    expect(mockRecord.mock.calls.map(([o]) => o.kind)).not.toContain('workout');
  });
});

// K-1047 (ADR-070 Ek 2 #1, #5; prototype 8): the set card on the one Stepper, the header's More menu, the keyboard after a set.
describe('the workout screen on the system (K-1047)', () => {
  const loadField = () => screen.getByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') }));
  const repsField = () => screen.getByLabelText(t('workout.repsLabel'));

  describe("the move's icon says only its equipment class (ADR-070 Ek 2 #3)", () => {
    test('a move whose equipment the catalog knows has the icon of that class', async () => {
      mockData = { ...mockData, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, equipment: 'DUMBBELL' })) as Schemas['Exercise'][] } };
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(within(screen.getByTestId('move-head')).getByTestId('move-thumb-DUMBBELL', { includeHiddenElements: true })).toBeTruthy(); // hidden from VoiceOver: the name is beside it
    });

    test('a move with no equipment known has none: no guessed icon', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(within(screen.getByTestId('move-head')).queryByTestId(/^move-thumb-/, { includeHiddenElements: true })).toBeNull();
    });
  });

  // K1 (K-1207): More is no longer a two-row menu under the head but the sheet with everything the set screen leaves off the page.
  describe('More', () => {
    test('opens the sheet: the rarer rows with the move\'s own, closed by the dim or by a choice', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(screen.queryByTestId('more-sheet')).toBeNull();
      await openMore();
      const sheet = within(screen.getByTestId('more-sheet'));
      expect(sheet.getByText('Bench press')).toBeOnTheScreen();
      expect(sheet.getByText(t('superset.link'))).toBeOnTheScreen();
      expect(sheet.getByText(t('workout.skipMove'))).toBeOnTheScreen();
      expect(sheet.getByText(t('workout.skipSet'))).toBeOnTheScreen();
      expect(sheet.getByText(t('workout.note.add'))).toBeOnTheScreen();
      expect(sheet.getByText(t('workout.add.open'))).toBeOnTheScreen();
      await closeMore();
      expect(screen.queryByTestId('more-sheet')).toBeNull();
      await more(t('superset.link'));
      expect(screen.queryByTestId('more-sheet')).toBeNull(); // a choice closes it
      expect(screen.getByText(t('superset.choose'))).toBeOnTheScreen();
    });

    test('Skip move from the sheet skips the move, as it did as a link', async () => {
      await show();
      await more(t('workout.skipMoveLabel', { name: 'Bench press' }));
      expect(screen.getByText(t('workout.moveSkipped'))).toBeOnTheScreen();
      expect(sets()).toEqual([]);
    });

    test('another move has its own rows', async () => {
      await show();
      await openMore();
      await closeMore();
      await pickMove(t('exercises.one_arm_dumbbell_row.name'));
      expect(screen.queryByTestId('more-sheet')).toBeNull();
      await openMore();
      expect(within(screen.getByTestId('more-sheet')).getByText(t('exercises.one_arm_dumbbell_row.name'))).toBeOnTheScreen();
    });

    test('a move outside the plan has no Skip set, Skip move, Swap or Taken in the sheet: there is no count, no plan to swap', async () => {
      const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
      mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
      await show();
      await more(t('workout.add.open'));
      await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
      await fireEvent.press(screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.lat_pulldown.name') }) }));
      await fireEvent.press(await screen.findByText(t('addMove.justToday')));
      await openMore();
      const sheet = within(screen.getByTestId('more-sheet'));
      expect(sheet.getByText(t('superset.link'))).toBeOnTheScreen();
      for (const text of [t('workout.skipMove'), t('workout.skipSet'), t('workout.swap'), t('taken.open')]) expect(sheet.queryByText(text)).toBeNull();
    });
  });

  describe('the set card: the shared Stepper for the weight and the reps', () => {
    test('both are adjustable controls with the Stepper\'s own buttons, the weight with its unit', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      for (const field of [loadField(), repsField()]) expect(field.props.accessibilityRole).toBe('adjustable');
      expect(loadField().props.accessibilityValue).toEqual({ text: '62.5 kg' });
      // K1 (K-1585): the buttons are the number pad's, for the box that is open.
      for (const which of ['moreLoad', 'lessLoad', 'moreReps', 'lessReps'] as const) {
        await openBox(which.endsWith('Load') ? 'load' : 'reps');
        expect(screen.getByRole('button', { name: stepName(which) })).toBeOnTheScreen();
      }
      // VoiceOver steps them the way the buttons do (the gym's loads, the reps one at a time).
      await fireEvent(loadField(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
      expect(loadField().props.value).toBe('65');
      await fireEvent(repsField(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
      expect(repsField().props.value).toBe('5');
    });

    test('typing allows a comma or a dot: "62,5" is 62.5, and is what is logged', async () => {
      await show();
      await fireEvent(await screen.findByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), 'focus');
      await fireEvent.changeText(loadField(), '62,5');
      expect(loadField().props.value).toBe('62,5'); // as typed, while it is typed
      await fireEvent(loadField(), 'blur');
      expect(loadField().props.value).toBe('62.5');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 62.5 });
    });

    test('a weight with two decimals is kept as typed (11.34 kg is a 25 lb dumbbell)', async () => {
      await show();
      await fireEvent.changeText(await screen.findByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '11,34');
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
      expect(sets()[0].body).toMatchObject({ loadKg: 11.34 });
    });

    test('a tap on + with the keyboard still up shows the new weight, not what was typed', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await fireEvent(loadField(), 'focus');
      await fireEvent.changeText(loadField(), '50');
      expect(loadField().props.value).toBe('50');
      await step('moreLoad');
      expect(loadField().props.value).toBe('52.5');
    });

    // K1 (K-1585, ADR-288 §3): the header's Finish is filled too, on every page.
    test('reps left stays 0, 1 and 2+ under the sets, and the page\'s one primary is Log set', async () => {
      await show();
      await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
      await toSet(t('workout.log', { number: 2 })); // K1 (K-1585): the first set of three that asks
      for (const choice of ['0', '1', '2+']) expect(screen.getByRole('button', { name: choice })).toBeOnTheScreen();
      const filled = screen.getAllByRole('button').filter((b) => StyleSheet.flatten(b.props.style)?.backgroundColor === palettes.light.cta);
      expect(filled.map((b) => b.props.accessibilityLabel)).toEqual([t('workout.endLabel'), t('workout.log', { number: 2 })]);
    });
  });

  describe('the keyboard', () => {
    test('Log set dismisses it, so it does not cover the next set', async () => {
      const dismiss = jest.spyOn(Keyboard, 'dismiss');
      try {
        await show();
        await fireEvent.changeText(await screen.findByLabelText(t('workout.loadLabel', { unit: t('units.kgUnit') })), '60');
        expect(dismiss).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
        await toSet(t('workout.log', { number: 2 }));
        expect(dismiss).toHaveBeenCalledTimes(1);
      } finally {
        dismiss.mockRestore();
      }
    });

    test('a set that was not logged (no reps) keeps it: the numbers still need fixing', async () => {
      const dismiss = jest.spyOn(Keyboard, 'dismiss');
      try {
        await show();
        await fireEvent.changeText(await screen.findByLabelText(t('workout.repsLabel')), '');
        await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
        expect(await screen.findByText(t('workout.invalid'))).toBeOnTheScreen();
        expect(dismiss).not.toHaveBeenCalled();
      } finally {
        dismiss.mockRestore();
      }
    });
  });
});

// K-1048 (ADR-070 Ek 2 #1; prototype 8): the first view of a set. The set card through "Reps left" is above the dock on an
// iPhone SE (375 x 667), where the page had a band for a rest that was not there, labels over the steppers, and Skip set
// under Log set. Layout is not measured in Jest: these hold the structure that makes the room, and the reveal that is the
// guarantee when the room is still short (a move with warm-ups, a larger text size).
describe('the first view of a set (K-1048)', () => {
  const card = () => within(screen.getByTestId('active-set'));
  const TARGET: Schemas['PlannedExercise'] = { ...DAY.exercises[0], lighterLoadKg: 60, heavierLoadKg: 65 };
  const layout = (testID: string, frame: { y?: number; height: number }) =>
    act(async () => {
      fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: frame.y ?? 0, width: 375, height: frame.height } } });
    });
  const scrolls = jest.spyOn(ScrollView.prototype, 'scrollTo');
  beforeEach(() => scrolls.mockClear());

  // K1 (K-1207): was "Log set and Skip set share one row of the dock". Skip set is a row of the More sheet; the dock is Log set, full width.
  test('Log set is the one button of the set\'s row: Skip set is not beside it', async () => {
    await show();
    const log = await screen.findByRole('button', { name: t('workout.log', { number: 1 }) });
    // K1 (K-1585): the button is the tick at the end of the set's own row, and the row's one button.
    expect(within(screen.getByTestId('set-now')).getAllByRole('button')).toEqual([log]);
    expect(screen.queryByTestId('dock')).toBeNull();
    expect(screen.queryByTestId('dock-row')).toBeNull();
    expect(screen.queryByRole('button', { name: t('workout.skipSetLabel') })).toBeNull();
    expect(log).toHaveStyle({ minHeight: tokens.size.setRow, width: tokens.size.setTick });
  });

  // K1 (K-1238, ADR-094 Ek 2): was "compact steppers, the field named in the box". The two are tall boxes side by side: the number alone
  // in the middle, no caption on it (the field's name is the screen reader's), the minus and the plus under it as full touch targets.
  test('the weight and the reps are two boxes of one row: the number alone, the minus and plus on the number pad', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    // K1 (K-1585): the two boxes stand in the set's row; the minus and the plus are the number pad's, up once a box is opened.
    const weight = t('workout.loadLabel', { unit: t('units.kgUnit') });
    const now = within(screen.getByTestId('set-now'));
    // No caption over the number: the name is the field's, said once.
    expect(screen.queryAllByText(weight, { includeHiddenElements: true })).toHaveLength(0);
    for (const name of [weight, t('workout.repsLabel')]) expect(now.getByLabelText(name)).toHaveStyle({ minHeight: tokens.size.setRow });
    expect(screen.queryByTestId('keypad')).toBeNull();
    await openBox('load');
    expect(card().queryByTestId('keypad')).toBeNull();
    for (const which of ['lessLoad', 'moreLoad'] as const) expect(StyleSheet.flatten(screen.getByRole('button', { name: stepName(which) }).props.style)).toMatchObject({ minHeight: tokens.size.padKey });
  });

  test('"Reps left in the tank" is one optional row under the set to do now, in the table', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 })); // K1 (K-1585): the first set of three that asks
    expect(card().getByText(t('workout.rir.title'))).toBeOnTheScreen();
    expect(aimSaid()).toBe(t('workout.targetRir', { max: 1 }));
    expect(card().queryByText(t('workout.targetRir', { max: 1 }))).toBeNull(); // K1 (K-1207): said to a screen reader, not written
  });

  // K1 (K-1207): was ""Too heavy?" and "Add note" are links of the card's head row". The card has no head row; both are rows of the sheet.
  test('the card has no head row of links; "Too heavy?" and "Add a note" are rows of the More sheet', async () => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [TARGET, DAY.exercises[1]] }] } } };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('set-head')).toBeNull();
    expect(card().queryByRole('button', { name: t('workout.tooHeavy.label') })).toBeNull();
    expect(card().queryByRole('button', { name: t('workout.note.add') })).toBeNull();
    await openMore();
    const sheet = within(screen.getByTestId('more-sheet'));
    expect(sheet.getByRole('button', { name: t('workout.tooHeavy.label') })).toHaveStyle({ minHeight: tokens.size.touch });
    expect(sheet.getByRole('button', { name: t('workout.note.add') })).toHaveStyle({ minHeight: tokens.size.touch });
  });

  describe('the set card is brought into view when it would end under the dock', () => {
    const SE_VIEWPORT = 478; // 667 - status bar 20 - header 54 - dock 115, by the tokens (the dock is one button tall now)
    test('hidden by 120 pt: the page scrolls by that, with a little air', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await layout('session-scroll', { height: SE_VIEWPORT });
      await layout('active-set', { y: 230, height: 340 }); // ends at 570, 92 under the viewport's bottom
      expect(scrolls).toHaveBeenLastCalledWith({ y: 570 + tokens.space.sm - SE_VIEWPORT, animated: false });
    });

    test('it fits: the page is not moved', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await layout('session-scroll', { height: 691 }); // a Pro Max
      await layout('active-set', { y: 230, height: 340 });
      expect(scrolls).not.toHaveBeenCalled();
    });

    test('the viewport shrinks (the rest shows, the keyboard comes): it is brought into view again', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await layout('session-scroll', { height: 640 });
      await layout('active-set', { y: 230, height: 340 });
      expect(scrolls).not.toHaveBeenCalled();
      await layout('session-scroll', { height: 500 });
      expect(scrolls).toHaveBeenLastCalledWith({ y: 570 + tokens.space.sm - 500, animated: false });
    });

    test('a person who scrolled it into view already is not pulled', async () => {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      await layout('session-scroll', { height: SE_VIEWPORT });
      await act(async () => {
        fireEvent.scroll(screen.getByTestId('session-scroll'), { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
      });
      await layout('active-set', { y: 230, height: 340 });
      expect(scrolls).not.toHaveBeenCalled();
    });
  });
});

// Taken, in the workout (ADR-090 Ek 2, K-1064; G1 K-77): the move's equipment is busy; do it later, or a few moves of the same
// muscles on other equipment.
describe('Taken: a move whose equipment is busy', () => {
  const PULLDOWN_DAY: Schemas['ProgramDay'] = {
    id: 'day-a',
    nameKey: 'programDays.upper_a.name',
    weekday: 'MONDAY',
    exercises: [
      {
        exerciseId: 'lat_pulldown',
        baseSets: 3,
        sets: 3,
        reps: { min: 8, max: 12 },
        targetRir: 1,
        swapOptions: ['pull_up', 'close_grip_lat_pulldown', 'barbell_row', 'chest_supported_row', 'one_arm_dumbbell_row', 'seated_row'],
        swapTables: [
          { exerciseId: 'pull_up' },
          { exerciseId: 'close_grip_lat_pulldown' },
          { exerciseId: 'barbell_row' },
          { exerciseId: 'chest_supported_row', lastBestSet: { loadKg: 40, reps: 10, rir: 1 }, lighterLoadKg: 37.5, heavierLoadKg: 42.5, calibrationStepKg: 2.5 },
          { exerciseId: 'one_arm_dumbbell_row' },
          { exerciseId: 'seated_row' },
        ],
      },
      { exerciseId: 'bench_press', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 62.5, nextReps: 6 },
      { exerciseId: 'overhead_press', baseSets: 2, sets: 2, reps: { min: 6, max: 10 }, targetRir: 1 },
    ],
  };
  const CATALOG = [
    { id: 'lat_pulldown', load: 'EXTERNAL', unilateral: false, equipment: 'CABLE' },
    { id: 'close_grip_lat_pulldown', load: 'EXTERNAL', unilateral: false, equipment: 'CABLE' },
    { id: 'seated_row', load: 'EXTERNAL', unilateral: false, equipment: 'CABLE' },
    { id: 'pull_up', load: 'BODYWEIGHT_PLUS_EXTERNAL', unilateral: false, equipment: 'BODYWEIGHT' },
    { id: 'barbell_row', load: 'EXTERNAL', unilateral: false, equipment: 'BARBELL' },
    { id: 'chest_supported_row', load: 'EXTERNAL', unilateral: false, equipment: 'MACHINE' },
    { id: 'one_arm_dumbbell_row', load: 'EXTERNAL', unilateral: true, equipment: 'DUMBBELL' },
    { id: 'bench_press', load: 'EXTERNAL', unilateral: false, equipment: 'BARBELL' },
    { id: 'overhead_press', load: 'EXTERNAL', unilateral: false, equipment: 'BARBELL' },
  ] as Schemas['Exercise'][];
  const PULLDOWN = t('exercises.lat_pulldown.name');
  // K1 (K-1207): Up next (and so the next move's Taken?) is for the move done, whose Next is in the dock, not for the sets of it: the
  // three sets of the pulldown first.
  const pulldownDone = async () => {
    for (const number of [1, 2, 3]) {
      const log = await toSet(t('workout.log', { number }));
      await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '50');
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(log);
    }
    await screen.findByRole('button', { name: /^Next: / });
  };
  const PULL_UP = t('exercises.pull_up.name');
  const CHEST_ROW = t('exercises.chest_supported_row.name');
  const DB_ROW = t('exercises.one_arm_dumbbell_row.name');
  const BARBELL_ROW = t('exercises.barbell_row.name');
  const CLOSE_GRIP = t('exercises.close_grip_lat_pulldown.name');
  const BENCH = t('exercises.bench_press.name');
  const OVERHEAD = t('exercises.overhead_press.name');
  const head = () => within(screen.getByTestId('move-head'));
  // The dots, in the session's order, by the name each says first.
  const order = () =>
    within(screen.getByTestId('move-dots'))
      .getAllByRole('button')
      .map((b) => String(b.props.accessibilityLabel).split(',')[0]);
  const takenOptions = () => screen.getAllByTestId('taken-option').map((o) => String(o.props.accessibilityLabel));
  const openTaken = async () => more(t('taken.openLabel', { move: PULLDOWN }));

  test('a move done with nothing but the body is never taken: the row is not there', async () => {
    mockData = { ...mockData, exercises: { state: 'ready', value: CATALOG.map((e) => (e.id === 'lat_pulldown' ? { ...e, load: 'BODYWEIGHT' as const, equipment: 'BODYWEIGHT' as const } : e)) } };
    await show();
    await openMore();
    const sheet = within(screen.getByTestId('more-sheet'));
    expect(sheet.getByText(t('workout.skipMove'))).toBeOnTheScreen();
    expect(sheet.queryByText(t('taken.open'))).toBeNull();
  });

  beforeEach(() => {
    mockData = {
      program: { state: 'ready', value: { ...PROGRAM, days: [PULLDOWN_DAY] } },
      exercises: { state: 'ready', value: CATALOG },
      kept: false,
    };
    mockRecords = [record('workout', 'w1', { clientId: 'w1', startedAt: '2026-09-28T17:00:00Z', programDayId: 'day-a' })];
  });

  test("Taken is on the move's row; one tap opens the sheet: do it later, and at most three moves on other equipment", async () => {
    await show();
    await openTaken();
    expect(screen.getByText(t('taken.title', { move: PULLDOWN }))).toBeOnTheScreen();
    expect(screen.getByTestId('taken-later')).toBeOnTheScreen();
    // Never the cable machines again; the one done before first (the server has a best set of it), then the server's order.
    expect(takenOptions()).toEqual([`${CHEST_ROW}. ${t('taken.done')}`, PULL_UP, BARBELL_ROW]);
    expect(takenOptions().join()).not.toContain(CLOSE_GRIP);
    expect(screen.queryByText(DB_ROW)).toBeNull(); // a fourth is not shown
    // The other swaps are one more tap away.
    expect(screen.getByRole('button', { name: t('taken.more') })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('swap.close') }));
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  test('two taps: Taken, then a move on other equipment; it stands in the place and nothing is sent', async () => {
    await show();
    await openTaken();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${PULL_UP}`) }));
    expect(head().getByText(PULL_UP)).toBeOnTheScreen();
    expect(screen.getByText(t('workout.swapped', { name: PULL_UP }))).toBeOnTheScreen();
    expect(mockSwaps).toEqual({ workout: 'w1', swaps: { lat_pulldown: 'pull_up' } });
    expect(mockMore).toEqual({ workout: 'w1', behind: [], taken: ['lat_pulldown'] });
    expect(mockPOST).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  test('the move chosen has the starting point the workout already gives: its own history if it has one, else the first-session rule', async () => {
    await show();
    await openTaken();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${CHEST_ROW}`) }));
    // Done before (the server's table): the weight to start from is its last best set.
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('40');
    await more(t('swap.label', { move: CHEST_ROW }));
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${DB_ROW}`) }));
    // Never done: no weight guessed; the sheet asks to pick it, as for a first session.
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('');
  });

  test('Undo takes the swap back and the move is not taken any more', async () => {
    await show();
    await openTaken();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${PULL_UP}`) }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
    expect(head().getByText(PULLDOWN)).toBeOnTheScreen();
    expect(mockMore).toEqual({ workout: 'w1', behind: [], taken: [] });
  });

  test('Do it later: the move goes to the end of today, the next move is under way, and it is said with its Undo', async () => {
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      await show();
      await screen.findByLabelText(t('workout.log', { number: 1 }));
      expect(order()).toEqual([PULLDOWN, BENCH, OVERHEAD]);
      await openTaken();
      await fireEvent.press(screen.getByTestId('taken-later'));
      expect(order()).toEqual([BENCH, OVERHEAD, PULLDOWN]);
      expect(head().getByText(BENCH)).toBeOnTheScreen();
      expect(said).toHaveBeenLastCalledWith(t('taken.laterSaid', { name: PULLDOWN }));
      expect(mockMore).toEqual({ workout: 'w1', behind: ['lat_pulldown'], taken: ['lat_pulldown'] });
      await fireEvent.press(screen.getByRole('button', { name: t('workout.undoLabel') }));
      expect(order()).toEqual([PULLDOWN, BENCH, OVERHEAD]);
      expect(head().getByText(PULLDOWN)).toBeOnTheScreen();
      expect(mockMore).toEqual({ workout: 'w1', behind: [], taken: [] });
    } finally {
      said.mockRestore();
    }
  });

  test('kept with the workout: opened again, the order is still the one it was left in', async () => {
    mockSwaps = { workout: 'w1', swaps: {} };
    mockMore = { workout: 'w1', behind: ['lat_pulldown'], taken: ['lat_pulldown'] };
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(order()).toEqual([BENCH, OVERHEAD, PULLDOWN]);
  });

  test('the moves found taken go with the finish', async () => {
    await show();
    await openTaken();
    await fireEvent.press(screen.getByTestId('taken-later'));
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await openEnd();
    await saveFromEnd();
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    expect(finish?.kind === 'finish' && finish.body).toMatchObject({ takenExerciseIds: ['lat_pulldown'] });
  });

  test('a workout where nothing was taken sends no such list', async () => {
    await show();
    await fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '50');
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    await openEnd();
    await saveFromEnd();
    const finish = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'finish');
    expect(finish?.kind).toBe('finish');
    expect(finish?.kind === 'finish' && finish.body).not.toHaveProperty('takenExerciseIds');
  });

  test('Taken? on the Up next row: the next move is taken, said before walking there; the person stays on the move under way', async () => {
    await show();
    await pulldownDone();
    await fireEvent.press(screen.getByTestId('up-next-taken'));
    expect(screen.getByText(t('taken.title', { move: BENCH }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('taken-later'));
    expect(order()).toEqual([PULLDOWN, OVERHEAD, BENCH]);
    expect(head().getByText(PULLDOWN)).toBeOnTheScreen(); // still where they were
    expect(within(screen.getByTestId('up-next')).getByText(OVERHEAD)).toBeOnTheScreen();
  });

  test('Taken? closed: back on the move under way, nothing kept', async () => {
    await show();
    await pulldownDone();
    await fireEvent.press(screen.getByTestId('up-next-taken'));
    await fireEvent.press(screen.getByRole('button', { name: t('swap.close') }));
    // K1 (K-1440): the move under way is the pulldown just done, whose rest before the next move has the page.
    expect(screen.getByTestId('rest-between')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: `${PULLDOWN}: ${t('workout.form.notClean')}` })).toBeOnTheScreen();
    expect(mockMore).toBeNull();
  });
});

// Final walk of phase 7 (#684): what moved under the finger, and what the last step did not offer.
describe('the page does not move under the finger (final pass 3)', () => {
  const skipSet = () => more(t('workout.skipSetLabel'));

  test('the Undo bar is an overlay above the dock: not in the scrolled content, absolute, and Undo still works', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await skipSet();
    const bar = screen.getByTestId('undo-bar');
    expect(within(screen.getByTestId('session-scroll')).queryByTestId('undo-bar')).toBeNull();
    expect(StyleSheet.flatten(bar.props.style)).toMatchObject({ position: 'absolute' });
    await fireEvent.press(within(bar).getByRole('button', { name: t('workout.undoLabel') }));
    expect(screen.queryByTestId('undo-bar')).toBeNull();
    expect(screen.getByLabelText(t('workout.log', { number: 1 }))).toBeOnTheScreen();
  });

  // K1 (K-1207): was "the Finish link has its place from the start" (a hidden link kept the page from moving when it arrived). Finish is a
  // row of the More sheet now, so there is no link on the page to arrive: nothing is reserved, nothing appears under the finger.
  test('Finish is no link on the page: nothing is reserved for it, and the first set adds nothing to the page; the sheet offers it from then', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('finish-link', { includeHiddenElements: true })).toBeNull();
    await openMore();
    expect(screen.queryByRole('button', { name: t('workout.finish') })).toBeNull();
    await closeMore();
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByTestId('finish-link', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole('button', { name: t('workout.finish') })).toBeNull();
    await openMore();
    expect(screen.getByRole('button', { name: t('workout.finish') })).toBeOnTheScreen();
  });

  // K1 (K-1207): was "while the rest timer shows ... rest-slot". The rest is the page now and takes no footer; the one thing that stands over the
  // foot of the page with the dock is the pause's bar, and the page leaves room for it as measured.
  test('while the pause bar shows, the page leaves room for the footer it takes (measured), and gives it back', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    const padding = () => StyleSheet.flatten(screen.getByTestId('session-scroll').props.contentContainerStyle).paddingBottom as number;
    const base = padding();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.pauseLabel') }));
    await screen.findByTestId('rest-slot');
    await fireEvent(screen.getByTestId('rest-slot'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 90 } } });
    expect(padding()).toBe(base + 90);
    await fireEvent.press(within(screen.getByTestId('session-header')).getByRole('button', { name: t('workout.resumeLabel') }));
    expect(padding()).toBe(base);
  });
});

describe('finishing says what it is doing (final pass 3)', () => {
  test('while the finish is being kept the button says Saving… and cannot be pressed again', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await openEnd();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    mockRecord.mockImplementation(async (outbound: Outbound) => {
      if (outbound.kind === 'finish') await gate;
      return keep(outbound);
    });
    await saveFromEnd();
    const saving = await within(screen.getByTestId('end-sheet')).findByRole('button', { name: t('workout.saving') });
    expect(saving).toBeDisabled();
    expect(screen.queryByRole('button', { name: new RegExp(`^${t('workout.ending.finish')}`) })).toBeNull();
    await act(async () => release());
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  });

  test('Finish with every move skipped and nothing logged says so on the way out, not nothing', async () => {
    await render(
      <ThemeProvider>
        <WithSaved>
          <WorkoutScreen />
        </WithSaved>
      </ThemeProvider>,
    );
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.more') }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.skipMoveLabel', { name: 'Bench press' }) }));
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.more') }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.skipMoveLabel', { name: t('exercises.one_arm_dumbbell_row.name') }) }));
    await fireEvent.press(await within(screen.getByTestId('dock')).findByRole('button', { name: t('workout.finish') }));
    expect(mockBack).toHaveBeenCalled();
    expect(within(screen.getByTestId('undo-banner')).getByText(t('workout.nothingSaved'))).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('the foot of the page', () => {
  const HOME_INDICATOR = 34;
  const under = () =>
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 59, bottom: HOME_INDICATOR, left: 0, right: 0 }}>
        <ThemeProvider>
          <WorkoutScreen />
        </ThemeProvider>
      </SafeAreaInsetsContext.Provider>,
    );
  const strip = () => screen.getByTestId('screen').props.edges.bottom;
  const room = () => StyleSheet.flatten(screen.getByTestId('session-scroll').props.contentContainerStyle).paddingBottom as number;

  test('nothing docked: the page runs to the phone\'s edge, not cut above an empty strip, and its last row still clears the edge', async () => {
    await under();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(screen.queryByTestId('dock')).toBeNull();
    expect(strip()).toBe('off');
    expect(room()).toBe(tokens.space.lg + HOME_INDICATOR);
  });

  test('a rest docked: the dock keeps clear of the edge, and the page gives it no room twice', async () => {
    await under();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('dock');
    expect(strip()).toBe('additive');
    expect(room()).toBe(tokens.space.lg);
  });
});

describe('Add a move opens where it can be used (final pass 3)', () => {
  const scrolls = jest.spyOn(ScrollView.prototype, 'scrollTo');
  beforeEach(() => scrolls.mockClear());
  const LAT = { id: 'lat_pulldown', nameKey: 'exercises.lat_pulldown.name', load: 'EXTERNAL', unilateral: false, equipment: 'MACHINE' } as Schemas['Exercise'];
  const open = async () => {
    mockData = { ...mockData, exercises: { state: 'ready', value: [...EXERCISES, LAT] } };
    await show();
    await more(t('workout.add.open'));
  };

  test('the search field takes the keyboard at once, and the page scrolls to the panel (once per opening)', async () => {
    await open();
    expect(screen.getByLabelText(t('workout.add.search')).props.autoFocus).toBe(true);
    await act(async () => {
      fireEvent(screen.getByTestId('add-panel'), 'layout', { nativeEvent: { layout: { x: 0, y: 640, width: 375, height: 300 } } });
    });
    expect(scrolls).toHaveBeenCalledTimes(1);
    expect(scrolls).toHaveBeenCalledWith({ y: 640 - tokens.space.sm, animated: false });
    await act(async () => {
      fireEvent(screen.getByTestId('add-panel'), 'layout', { nativeEvent: { layout: { x: 0, y: 640, width: 375, height: 420 } } });
    });
    expect(scrolls).toHaveBeenCalledTimes(1); // a list that grows while typing does not pull the page again
  });

  test('Close and Create stand together under the field, as text buttons; the results are rows with the move\'s icon', async () => {
    await open();
    await fireEvent.changeText(screen.getByLabelText(t('workout.add.search')), 'lat');
    const actions = within(screen.getByTestId('add-actions'));
    expect(actions.getByRole('button', { name: t('workout.add.close') })).toBeOnTheScreen();
    expect(actions.getByRole('button', { name: t('workout.add.create', { name: 'lat' }) })).toBeOnTheScreen();
    const row = screen.getByRole('button', { name: t('workout.add.pick', { name: t('exercises.lat_pulldown.name') }) });
    expect(within(row).getByTestId('move-thumb-MACHINE', { includeHiddenElements: true })).toBeTruthy(); // decorative: hidden from VoiceOver
    expect(StyleSheet.flatten(row.props.style).minHeight).toBe(tokens.size.touch);
  });
});

// K-1207, PR A: one thing on the set screen (the founder: "too much text on screen, especially the set sequence").
describe('the set screen shows one thing (K-1207)', () => {
  /** A move half done: the first set of the bench press kept, the second under way. */
  const midMove = () => {
    mockRecords = [
      ...mockRecords,
      record('set', 's-done', { clientId: 's-done', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 62.5, reps: 6, rir: 1, side: 'BOTH' }, 'w1'),
    ];
  };
  const TARGET: Schemas['PlannedExercise'] = { ...DAY.exercises[0], lighterLoadKg: 60, heavierLoadKg: 65, lastBestSet: { loadKg: 60, reps: 8 } };
  const withTarget = () => {
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [TARGET, DAY.exercises[1]] }] } } };
  };

  test('during a set no more than the budget is on the screen, and Up next is not one of them', async () => {
    withTarget();
    midMove();
    await show();
    await toSet(t('workout.log', { number: 2 }));
    const { count, labels } = countElements(screen.toJSON(), true);
    // The budget is the card's "about ten": the bar, the dots, the name (its set count is said by it), More, the plan's reps, the rest and
    // the move's sets, one table (K1, K-1585: the target, two boxes, reps left and Log set stood beside it; they are in it now).
    expect(labels).toEqual(['[session-header]', '[move-dots]', 'Bench press', '[button More]', '6-10 reps', '2:00 rest', '+2.5 kg', '[set-rows]', '[block]', '[button Add exercise]']);
    expect(labels.filter((l) => l.includes(t('workout.upNext')))).toEqual([]);
    expect(count).toBeLessThanOrEqual(workoutParams.setScreenMaxElements);
    // The looser second guard: with no unit, every dot, stepper button and chip counted on its own.
    expect(countElements(screen.toJSON(), false).count).toBeLessThanOrEqual(workoutParams.setScreenMaxRawElements);
  });

  test('a move the app does not know: More is still there, with Finish and Add a move', async () => {
    midMove();
    mockData = { ...mockData, exercises: { state: 'ready', value: [EXERCISES[1]] } };
    mockRecords = mockRecords.filter((r) => r.clientId !== 's-done');
    await show();
    await screen.findByTestId('move-dots');
    await fireEvent.press(within(screen.getByTestId('move-dots')).getAllByRole('button')[0]); // the bench: not in this catalog
    await screen.findByText(t('workout.unknownMove'));
    await openMore();
    const sheet = within(screen.getByTestId('more-sheet'));
    expect(sheet.getByRole('button', { name: t('workout.add.open') })).toBeOnTheScreen();
  });

  test('the sheet holds every action that left the page, in the order of the card', async () => {
    withTarget();
    // A move the server offers in its place, and the catalog knows.
    mockData = {
      ...mockData,
      exercises: { state: 'ready', value: [...EXERCISES, { id: 'dumbbell_bench_press', load: 'EXTERNAL', unilateral: false }] as Schemas['Exercise'][] },
      program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [{ ...TARGET, swapOptions: ['dumbbell_bench_press'] }, DAY.exercises[1]] }] } },
    };
    midMove();
    await show();
    await toSet(t('workout.log', { number: 2 }));
    await openMore();
    const rows = within(screen.getByTestId('more-sheet')).getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(rows).toEqual([
      t('demo.openLabel', { exercise: 'Bench press' }),
      t('history.openLabel', { exercise: 'Bench press' }),
      t('swap.label', { move: 'Bench press' }),
      t('taken.openLabel', { move: 'Bench press' }),
      t('workout.tooHeavy.label'),
      t('workout.note.add'),
      t('workout.skipSetLabel'),
      t('workout.skipMoveLabel', { name: 'Bench press' }),
      t('superset.link'),
      t('workout.add.open'),
      t('workout.finish'),
    ]);
  });

  test('the set card has no outline and no near-white frame; the page\'s one filled button is Log set', async () => {
    withTarget();
    midMove();
    await show();
    await toSet(t('workout.log', { number: 2 }));
    const card = StyleSheet.flatten(screen.getByTestId('active-set').props.style) ?? {};
    expect(card.borderWidth ?? 0).toBe(0);
    expect(card.borderColor).toBeUndefined();
    const filled = screen.getAllByRole('button').filter((b) => StyleSheet.flatten(b.props.style)?.backgroundColor === palettes.light.cta);
    expect(filled.map((b) => b.props.accessibilityLabel)).toEqual([t('workout.endLabel'), t('workout.log', { number: 2 })]);
  });

  test('the counter itself: a unit is one, a hidden thing is none', () => {
    const tree = {
      type: 'View',
      props: {},
      children: [
        { type: 'View', props: { testID: 'move-dots' }, children: [{ type: 'View', props: { accessibilityRole: 'button', accessibilityLabel: 'a' }, children: null }] },
        { type: 'Text', props: {}, children: ['Hello'] },
        { type: 'View', props: { accessibilityRole: 'button', accessibilityLabel: 'Go' }, children: [{ type: 'Text', props: {}, children: ['Go'] }] },
        { type: 'View', props: { style: { opacity: 0 } }, children: [{ type: 'Text', props: {}, children: ['unseen'] }] },
      ],
    } as never;
    expect(countElements(tree, true).count).toBe(3);
    expect(countElements(tree, false).count).toBe(3);
  });
});

// K-1207, PR B: the rest is its own state.
describe('the rest is its own state (K-1207)', () => {
  const READY = /ready for set/;
  const withBest = () => {
    const bench = { ...DAY.exercises[0], nextReps: 7, lastBestSet: { loadKg: 62.5, reps: 6, rir: 1 } };
    mockData = { ...mockData, program: { state: 'ready', value: { ...PROGRAM, days: [{ ...DAY, exercises: [bench, DAY.exercises[1]] }] } } };
  };
  const logFirst = async () => {
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
  };

  // K1 (K-1585, ADR-288 §3): was "after a set the card is gone: the strip, the clock, the set just done, the next set and one Ready". The
  // rest takes nothing away: the sets stay, the one done among them with its tick, the next with its numbers and its own tick.
  test('after a set the page stays: the set done, the next one ready to log, and the rest as a bar at the foot with Skip', async () => {
    withBest();
    await show();
    await logFirst();
    expect(screen.getByTestId('move-dots')).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.doneSetNoLeft', { number: '1', set: '62.5 kg × 7' }))).toBeOnTheScreen();
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('62.5');
    expect(screen.getByLabelText('Reps').props.value).toBe('7');
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeEnabled();
    expect(screen.queryByTestId('up-next')).toBeNull();
    const bar = within(within(screen.getByTestId('dock')).getByTestId('rest'));
    expect(bar.getByText('2:00')).toBeOnTheScreen();
    expect(bar.getByTestId('rest-left', { includeHiddenElements: true })).toHaveStyle({ width: '100%' });
    const ready = bar.getByRole('button', { name: READY });
    expect(ready).toHaveTextContent(t('workout.rest.end'));
    expect(ready.props.accessibilityLabel).toBe(t('workout.rest.readyLabel', { number: 2 }));
  });

  test('the next set logged while it runs keeps the rest as taken so far, and starts its own', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await logFirst();
      jest.setSystemTime(Date.now() + 75_000);
      await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 2 })));
      await screen.findByLabelText(t('workout.log', { number: 3 }));
      const second = sets()[1];
      expect(second.kind === 'set' ? second.body.restSeconds : null).toBeCloseTo(75, 0);
      expect(within(screen.getByTestId('rest')).getByText('2:00')).toBeOnTheScreen();
      expect(mockServices.restAlert.start).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  test('a number can be typed while it runs: the pad takes the bar\'s place, and the rest goes on under it', async () => {
    await show();
    await logFirst();
    await openBox('reps');
    expect(screen.getByTestId('keypad')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.pad.close') }));
    expect(screen.getByTestId('rest')).toBeOnTheScreen();
    expect(mockServices.restAlert.stop).not.toHaveBeenCalled();
  });

  test('what is on the screen during the rest is the set\'s page and one bar, within the budget', async () => {
    withBest();
    await show();
    await logFirst();
    const { count, labels } = countElements(screen.toJSON(), true);
    // K1 (K-1585): the page stays, where the dial, the set done and the next set were. Counted as before: the clock and each button of the bar.
    expect(labels).toEqual(['[session-header]', '[move-dots]', 'Bench press', '[button More]', '+1 rep vs last time.', '[set-rows]', '[block]', '[button Rest 15 seconds shorter]', '2:00', '[button Rest 15 seconds longer]', '[button Skip rest, ready for set 2]']);
    expect(count).toBeLessThanOrEqual(workoutParams.restScreenMaxElements);
    expect(countElements(screen.toJSON(), false).count).toBeLessThanOrEqual(workoutParams.restScreenMaxRawElements);
    // Every control of the bar is a full touch target.
    const steps = within(screen.getByTestId('rest-steps')).getAllByRole('button');
    expect(steps).toHaveLength(3);
    for (const b of steps) expect(Number(StyleSheet.flatten(b.props.style).minHeight)).toBeGreaterThanOrEqual(tokens.size.touch);
    expect(within(screen.getByTestId('rest-clock')).queryByRole('button')).toBeNull();
  });

  // K-1556: nothing stands between the sets and the clock, so the weight to load is never pushed under the dock.
  test('the sets come before the rest', async () => {
    withBest();
    await show();
    await logFirst();
    expect(order('insight', 'set-rows', 'rest')).toEqual(['insight', 'set-rows', 'rest']);
  });

  test('Skip takes the timer and its alert away', async () => {
    await show();
    await logFirst();
    mockServices.restAlert.stop.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: READY }));
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(mockServices.restAlert.stop).toHaveBeenCalled();
    expect(screen.getByTestId('active-set')).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(screen.getByLabelText('Weight (kg)')).toBeOnTheScreen();
  });

  test('over, the clock stops at 0:00 and says so in the accent, and waits for Skip or the next set', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await logFirst();
      await act(async () => jest.advanceTimersByTime((workoutParams.restSecondsMin + 30) * 1000));
      const rest = within(screen.getByTestId('rest'));
      expect(rest.getByText('0:00')).toHaveStyle({ color: palettes.light.accent });
      expect(rest.getByText(t('workout.rest.over'))).toBeOnTheScreen();
      expect(screen.getByTestId('active-set')).toBeOnTheScreen(); // K1 (K-1585): the page is there all along
      await fireEvent.press(screen.getByRole('button', { name: READY }));
      expect(screen.queryByTestId('rest')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('the last three seconds are felt, once each, and a stronger one at zero', async () => {
    const tick = jest.spyOn(haptics, 'restTick');
    const end = jest.spyOn(haptics, 'restEnd');
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await show();
      await logFirst();
      expect(tick).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime((workoutParams.restSecondsMin - workoutParams.restTickLastSeconds - 1) * 1000 + 100));
      expect(tick).not.toHaveBeenCalled(); // 4 seconds left
      for (const [left, ticks] of [[3, 1], [2, 2], [1, 3]] as const) {
        await act(async () => jest.advanceTimersByTime(1000));
        expect([left, tick.mock.calls.length]).toEqual([left, ticks]);
      }
      expect(end).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(1000));
      expect(end).toHaveBeenCalledTimes(1);
      expect(tick).toHaveBeenCalledTimes(workoutParams.restTickLastSeconds);
      await act(async () => jest.advanceTimersByTime(5000));
      expect(end).toHaveBeenCalledTimes(1); // once, not every second after
    } finally {
      jest.useRealTimers();
      tick.mockRestore();
      end.mockRestore();
    }
  });

  test('15 seconds either way is a tap beside the clock, a press and hold on it, or a swipe for a screen reader, told to the background timer', async () => {
    await show();
    await logFirst();
    const clock = screen.getByTestId('rest-clock');
    // Visible next to the clock: a tap; the press and hold is the other way, and both move the same background timer.
    await fireEvent.press(screen.getByRole('button', { name: t('workout.rest.moreLabel', { seconds: 15 }) }));
    expect(within(screen.getByTestId('rest')).getByText('2:15')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.rest.lessLabel', { seconds: 15 }) }));
    expect(clock.props.accessibilityHint).toBe(t('workout.rest.adjustHint'));
    mockServices.restAlert.start.mockClear();
    await fireEvent(clock, 'longPress');
    const sheet = within(screen.getByTestId('rest-adjust'));
    await fireEvent.press(sheet.getByRole('button', { name: t('workout.rest.moreLabel', { seconds: 15 }) }));
    expect(within(screen.getByTestId('rest')).getAllByText('2:15').length).toBeGreaterThan(0);
    expect(mockServices.restAlert.start).toHaveBeenLastCalledWith(expect.any(Number), 120); // the band's low end, the move's own (K-1214)
    await fireEvent.press(sheet.getByRole('button', { name: t('workout.rest.lessLabel', { seconds: 15 }) }));
    await fireEvent.press(sheet.getByRole('button', { name: t('workout.rest.lessLabel', { seconds: 15 }) }));
    await fireEvent.press(screen.getByRole('button', { name: t('modal.dismiss') }));
    expect(within(screen.getByTestId('rest')).getByText('1:45')).toBeOnTheScreen();
    await fireEvent(clock, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(within(screen.getByTestId('rest')).getByText('2:00')).toBeOnTheScreen();
  });

  test('the move after this one is not said between the sets of one move; End still works from the rest', async () => {
    await show();
    await logFirst();
    expect(screen.queryByTestId('up-next')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.endLabel') }));
    expect(await screen.findByTestId('end-sheet')).toBeOnTheScreen();
  });

  test('in a superset the page is the next move\'s while it rests, with Taken? in its menu', async () => {
    const rowName = t('exercises.one_arm_dumbbell_row.name');
    const rowSide = (side: 'LEFT' | 'RIGHT') => t('workout.logSide', { number: 1, side: t(`workout.sideName.${side}`) });
    await show();
    await more(t('superset.link'));
    await fireEvent.press(screen.getByRole('button', { name: t('superset.pick', { name: rowName }) }));
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    for (const side of ['LEFT', 'RIGHT'] as const) {
      const log = await toSet(rowSide(side));
      await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '20');
      await fireEvent.changeText(screen.getByLabelText('Reps'), '10');
      await fireEvent.press(log);
    }
    await screen.findByTestId('rest');
    // K1 (K-1585): was a line "Up next" on the rest's page, with its own Taken?.
    expect(within(screen.getByTestId('move-head')).getByText('Bench press')).toBeOnTheScreen();
    await openMore();
    expect(within(screen.getByTestId('more-sheet')).getByRole('button', { name: t('taken.openLabel', { move: 'Bench press' }) })).toBeOnTheScreen();
  });

  test('a move done keeps its Up next with Taken? (the next move, before walking there), where Next is the dock', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    await screen.findByRole('button', { name: /^Next: / });
    expect(within(screen.getByTestId('up-next')).getByText(t('exercises.one_arm_dumbbell_row.name'))).toBeOnTheScreen();
    expect(screen.getByTestId('up-next-taken')).toBeOnTheScreen();
  });
});

describe('the session on the lock screen and the Dynamic Island (K-1390)', () => {
  const logFirst = async () => fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
  // A session begun now: the fixture's is from September, open longer than the server keeps one (no time shown, no activity).
  beforeEach(() => {
    mockRecords = [...lastWeek(), record('workout', 'w1', { clientId: 'w1', startedAt: new Date().toISOString(), programDayId: 'day-a' })];
  });

  test('a session open longer than the server keeps one has no activity: it can only be finished or discarded', async () => {
    reset();
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(mockLive.show).not.toHaveBeenCalled();
  });

  // K1 (K-1441, ADR-241): the detail was "Set 1 of 3"; it now carries the set's target too, what "Set done" logs.
  test('the session screen opens the activity on its move: the name, which set and its target, the move after it, and no clock', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(lastLive()).toMatchObject({
      phase: 'set',
      move: t('exercises.bench_press.name'),
      detail: expect.stringMatching(new RegExp(`^${t('workout.setOf', { number: 1, count: 3 })} · [\\d.]+ kg × \\d+$`)),
      canDone: true,
      canRest: false,
      count: t('workout.live.count', { number: 1, count: 3 }),
      then: t('workout.live.then', { name: t('exercises.one_arm_dumbbell_row.name') }),
      since: 0,
      endsAt: 0,
    });
    expect(mockLive.stop).not.toHaveBeenCalled();
  });

  test("a rest carries its clock (from its start to the band's low end) and the next set, as the rest screen shows it", async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    const live = lastLive();
    expect(live.phase).toBe('rest');
    expect(live.endsAt - live.since).toBe(workoutParams.restSecondsMin * 1000);
    expect(live.detail).toBe(t('workout.rest.upNext', { number: '2', set: '62.5 kg × 6' })); // K1 (K-1585): read off the rest's page before
    expect(live.count).toBe(t('workout.live.count', { number: 2, count: 3 }));
  });

  test("the screen's +15 moves the clock, the background alert and the activity by the same 15 seconds (one rest, one end)", async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    const before = lastLive().endsAt;
    mockServices.restAlert.start.mockClear();
    const step = workoutParams.restAdjustSeconds;
    await fireEvent.press(screen.getAllByRole('button', { name: t('workout.rest.moreLabel', { seconds: step }) })[0]);
    expect(lastLive().endsAt).toBe(before + step * 1000);
    expect(mockServices.restAlert.start).toHaveBeenCalledWith(lastLive().since + step * 1000, workoutParams.restSecondsMin);
  });

  test('between two moves the activity is the next move with the same rest clock (K-1370)', async () => {
    await show();
    await logFirst();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    await screen.findByRole('button', { name: /^Next: / });
    const row = t('exercises.one_arm_dumbbell_row.name');
    // K1 (K-1441): the detail was "Rest before One-arm row"; it is now that move's first set, as the rest's page says it.
    expect(lastLive()).toMatchObject({ phase: 'rest', move: row, detail: expect.stringMatching(/^Set 1/), canRest: true }); // K1 (K-1585): read off the rest's page before
    expect(lastLive().endsAt - lastLive().since).toBe(workoutParams.restSecondsMin * 1000);
  });

  // K-1441 (ADR-241): the session run from the lock screen; each press does what the screen's own button does.
  test('"Set done" on the lock screen logs the set under way, as Log set does, and the rest begins', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await act(async () => mockLive.handler?.('done', lastLive().doneKey));
    expect(await screen.findByTestId('rest')).toBeOnTheScreen();
    expect(sets()).toHaveLength(1);
    expect(lastLive()).toMatchObject({ phase: 'rest', canDone: false, canRest: true });
  });

  test('"+15 s" moves the rest; "Skip rest" ends it as Ready does', async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    const before = lastLive().endsAt;
    await act(async () => mockLive.handler?.('more'));
    expect(lastLive().endsAt).toBe(before + workoutParams.restAdjustSeconds * 1000);
    await act(async () => mockLive.handler?.('skip'));
    expect(screen.queryByTestId('rest')).toBeNull();
    expect(await screen.findByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('"Skip rest" between two moves goes on to the next move, as Next does', async () => {
    await show();
    await logFirst();
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 3 })));
    await screen.findByTestId('rest-between');
    await act(async () => mockLive.handler?.('skip'));
    expect(screen.queryByTestId('rest-between')).toBeNull();
    expect(lastLive()).toMatchObject({ phase: 'set', move: t('exercises.one_arm_dumbbell_row.name') });
  });

  test('two "+15 s" faster than a render are 30 s', async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    const before = lastLive().endsAt;
    await act(async () => {
      mockLive.handler?.('more');
      mockLive.handler?.('more');
    });
    expect(lastLive().endsAt).toBe(before + 2 * workoutParams.restAdjustSeconds * 1000);
  });

  test('"Set done" drawn for a set since done, or for another set, logs nothing', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await act(async () => mockLive.handler?.('done', 'bench_press-99'));
    expect(sets()).toHaveLength(0);
  });

  test('a press that is not for the moment does nothing: "Set done" during a rest logs no set', async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    await act(async () => mockLive.handler?.('done'));
    expect(sets()).toHaveLength(1);
  });

  test('a pause says so and has no clock', async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    await fireEvent.press(screen.getByRole('button', { name: t('workout.pauseLabel') }));
    expect(lastLive()).toMatchObject({ phase: 'paused', detail: t('workout.paused'), since: 0, endsAt: 0 });
  });

  test('leaving the session screen ends the activity', async () => {
    await show();
    await logFirst();
    await screen.findByTestId('rest');
    mockLive.stop.mockClear();
    await screen.unmount();
    expect(mockLive.stop).toHaveBeenCalled();
  });
});

describe('the set table and its number pad on the workout (K-1585)', () => {
  const key = (name: string) => fireEvent.press(within(screen.getByTestId('keypad')).getByLabelText(name));
  const next = () => fireEvent.press(screen.getByTestId('keypad-next'));

  test('typed on the pad: the first key takes the number\'s place, Next goes to the reps, then saves the set and closes the pad', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await openBox('load');
    for (const k of ['7', '0', '.', '5']) await key(k);
    expect(screen.getByLabelText('Weight (kg)').props.value).toBe('70.5');
    await next();
    await key('9');
    expect(screen.getByLabelText('Reps').props.value).toBe('9');
    expect(screen.getByTestId('keypad-next').props.accessibilityLabel).toBe(t('workout.pad.save'));
    await next();
    await screen.findByTestId('rest');
    expect(sets()).toHaveLength(1);
    expect(sets()[0].body).toMatchObject({ loadKg: 70.5, reps: 9 });
    await toSet(t('workout.log', { number: 2 }));
    expect(screen.queryByTestId('keypad')).toBeNull();
  });

  test('a second tap where the pad\'s Next was does not skip the rest that comes up under it; a tap a moment later does', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await openBox('reps');
    await next();
    await screen.findByTestId('rest');
    const skip = () => fireEvent.press(screen.getByRole('button', { name: t('workout.rest.readyLabel', { number: 2 }) }));
    await skip();
    expect(screen.getByTestId('rest')).toBeOnTheScreen();
    const later = Date.now() + workoutParams.padSecondTapMs + 1;
    const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
    await skip();
    clock.mockRestore();
    expect(screen.queryByTestId('rest')).toBeNull();
  });

  test('a set that asks for reps left is saved by its tick alone, unanswered; the question stands under the row and never moves the tick', async () => {
    await show();
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await toSet(t('workout.log', { number: 2 }));
    const tick = screen.getByLabelText(t('workout.log', { number: 2 }));
    expect(tick).toBeEnabled();
    const row = within(screen.getByTestId('set-now'));
    expect(row.getByTestId('rir-row')).toBeOnTheScreen();
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf('"testID":"set-tick"')).toBeLessThan(drawn.indexOf('"testID":"rir-row"'));
    await fireEvent.press(tick);
    await waitFor(() => expect(sets()).toHaveLength(2));
    expect(sets()[1].body).not.toHaveProperty('rir');
  });

  test('a set to come filled ahead keeps what was typed until its turn, and nothing is saved for it before', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.changeText(screen.getByLabelText(t('workout.boxOf', { number: '2', name: 'Reps' })), '4');
    expect(sets()).toEqual([]);
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await fireEvent.press(await toSet(t('workout.log', { number: 2 })));
    expect(sets().map((s) => s.body.reps)).toEqual([6, 4]);
  });

  test('Add set gives a planned move one more, filled like the others, and the move is done after it', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.addSet') }));
    expect(setSaid()).toContain(t('workout.setOf', { number: 1, count: 4 }));
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    for (const number of [2, 3, 4]) await fireEvent.press(await toSet(t('workout.log', { number })));
    expect(await screen.findByRole('button', { name: /^Next: / })).toBeOnTheScreen();
    expect(sets()).toHaveLength(4);
  });

  test('a note being written has the phone\'s keyboard to itself: the pad goes', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await more(t('workout.note.add'));
    await openBox('reps');
    expect(screen.getByTestId('keypad')).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText('Note on this set'), 'focus');
    expect(screen.queryByTestId('keypad')).toBeNull();
  });
});

describe('every move on one page (K-1585, ADR-288 §3)', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const logFirst = async () => {
    await fireEvent.press(await screen.findByLabelText(t('workout.log', { number: 1 })));
    await screen.findByTestId('rest');
  };
  const others = () => screen.getAllByTestId('block');
  const rowLog = () => screen.getByLabelText(t('workout.ofMove', { said: t('workout.logSide', { number: 1, side: t('workout.sideName.LEFT') }), name: rowName }));

  test('the moves of the day stand under one another, the one under way lit, the others with their own sets', async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    expect(within(screen.getByTestId('block-now')).getByText('Bench press')).toBeOnTheScreen();
    expect(others()).toHaveLength(DAY.exercises.length - 1);
    expect(within(others()[0]).getByText(rowName)).toBeOnTheScreen();
    expect(within(others()[0]).getByTestId('other-set-rows')).toBeOnTheScreen();
    expect(screen.getAllByTestId('set-now')).toHaveLength(1);
  });

  test("another move's set is saved with one tap, on that move, and the page is then on it", async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    const box = within(others()[0]).getAllByLabelText(new RegExp(t('workout.repsLabel')))[0];
    await fireEvent.changeText(box, '8');
    const load = within(others()[0]).getAllByLabelText(/Weight/)[0];
    await fireEvent.changeText(load, '20');
    await fireEvent.press(rowLog());
    await waitFor(() => expect(sets()).toHaveLength(1));
    expect(sets()[0].body).toMatchObject({ exerciseId: 'one_arm_dumbbell_row', loadKg: 20, reps: 8, side: 'LEFT' });
    expect(within(screen.getByTestId('block-now')).getByText(rowName)).toBeOnTheScreen();
  });

  test("a touch in another move's box opens the pad on that move, and the keys type there", async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent(within(others()[0]).getAllByLabelText(new RegExp(t('workout.repsLabel')))[0], 'focus');
    expect(within(screen.getByTestId('block-now')).getByText(rowName)).toBeOnTheScreen();
    await fireEvent.press(within(screen.getByTestId('keypad')).getByLabelText('9'));
    expect(screen.getByLabelText('Reps').props.value).toBe('9');
    expect(sets()).toEqual([]);
  });

  test("another move's menu opens on that move", async () => {
    await show();
    await screen.findByLabelText(t('workout.log', { number: 1 }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.moreOf', { name: rowName }) }));
    expect(within(screen.getByTestId('more-sheet')).getByText(rowName)).toBeOnTheScreen();
    expect(within(screen.getByTestId('block-now')).getByText(rowName)).toBeOnTheScreen();
  });

  test('the way down leaves the workout open, and Finish is always in reach', async () => {
    mockParams = { day: 'day-a' };
    mockRecords = lastWeek();
    await show();
    await logFirst();
    expect(screen.getByRole('button', { name: t('workout.endLabel') })).toHaveTextContent(t('workout.end'));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.leaveLabel') }));
    expect(mockRecord.mock.calls.map(([o]) => o.kind)).not.toContain('finish');
    expect(mockPause?.pause.pausedAt).not.toBeNull();
  });
});

describe('a workout without a program (K-1585, ADR-286)', () => {
  const rowName = t('exercises.one_arm_dumbbell_row.name');
  const benchPick = () => screen.getByRole('button', { name: t('workout.add.pick', { name: 'Bench press' }) });
  const openEmpty = async () => {
    mockParams = { empty: '1' };
    mockRecords = [];
    mockData = { ...mockData, program: { state: 'none' }, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, nameKey: `exercises.${m.id}.name` })) } };
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.add.exercise') }));
  };

  test('it opens with nothing in it: what to do, one button, and nothing kept', async () => {
    mockParams = { empty: '1' };
    mockRecords = [];
    mockData = { ...mockData, program: { state: 'none' }, exercises: { state: 'ready', value: EXERCISES.map((m) => ({ ...m, nameKey: `exercises.${m.id}.name` })) } };
    await show();
    expect(await screen.findByText(t('workout.empty.line'))).toBeOnTheScreen();
    expect(screen.queryByTestId('set-rows')).toBeNull();
    expect(screen.queryByText(t('workout.dayGone'))).toBeNull();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  test('a move picked is in it at once, with no question about a program; its first set starts a workout of no program day', async () => {
    await openEmpty();
    await fireEvent.press(benchPick());
    expect(screen.queryByTestId('add-move-card')).toBeNull();
    expect(await screen.findByTestId('set-rows')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '8');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await waitFor(() => expect(sets()).toHaveLength(1));
    const workout = mockRecord.mock.calls.map(([o]) => o).find((o) => o.kind === 'workout');
    expect(workout?.body).not.toHaveProperty('programDayId');
    expect(sets()[0].body).toMatchObject({ exerciseId: 'bench_press', loadKg: 60, reps: 8 });
    expect(await screen.findByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
  });

  test('left before the first set and opened again, the moves added and their superset are still there; Finish drops them', async () => {
    await openEmpty();
    await fireEvent.press(benchPick());
    await more(t('workout.add.open'));
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.add.pick', { name: rowName }) }));
    await more(t('superset.link'));
    await fireEvent.press(await screen.findByRole('button', { name: t('superset.pick', { name: 'Bench press' }) }));
    expect(await screen.findByText(t('superset.with', { names: 'Bench press' }))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.leaveLabel') }));
    expect(mockRecord).not.toHaveBeenCalled(); // still no workout: nothing was logged
    await screen.unmount();

    await show();
    expect(await screen.findByText(t('superset.with', { names: rowName }))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.empty.line'))).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.endLabel') }));
    await screen.unmount();

    await show();
    expect(await screen.findByText(t('workout.empty.line'))).toBeOnTheScreen();
  });

  test('a move added and not yet done is still in a workout under way when it is opened again', async () => {
    await openEmpty();
    await fireEvent.press(benchPick());
    await fireEvent.changeText(await screen.findByLabelText('Weight (kg)'), '60');
    await fireEvent.changeText(screen.getByLabelText('Reps'), '8');
    await fireEvent.press(screen.getByLabelText(t('workout.log', { number: 1 })));
    await waitFor(() => expect(sets()).toHaveLength(1));
    await more(t('workout.add.open'));
    await fireEvent.press(await screen.findByRole('button', { name: t('workout.add.pick', { name: rowName }) }));
    await act(async () => undefined);
    await screen.unmount();

    mockParams = {};
    await show();
    expect(await screen.findAllByText(rowName)).not.toHaveLength(0);
  });

  test('opened again it goes on with its sets, beside a program too, and never says its day is gone', async () => {
    mockParams = {};
    mockRecords = [
      record('workout', 'w9', { clientId: 'w9', startedAt: new Date(Date.now() - 5 * 60_000).toISOString() }),
      record('set', 's9', { clientId: 's9', exerciseId: 'bench_press', setType: 'WORKING', loadKg: 60, reps: 8, side: 'BOTH' }, 'w9'),
    ];
    await show();
    expect(await screen.findByLabelText(t('workout.log', { number: 2 }))).toBeOnTheScreen();
    expect(screen.queryByText(t('workout.dayGone'))).toBeNull();
    expect(screen.queryByText(rowName)).toBeNull();
    expect(screen.getByRole('button', { name: t('workout.add.exercise') })).toBeOnTheScreen();
  });
});
