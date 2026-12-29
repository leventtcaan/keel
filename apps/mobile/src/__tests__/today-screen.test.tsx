/**
 * What reading Today does (K-401, K-402): when it reads again, what goes first, and what the reminders and the widgets are given. The
 * state's card and the coach's own questions are drawn here on their own, from the same read (`showPart`). The screen's own parts:
 * this-week-screen.test.tsx and today-two-logs.test.tsx. The rules of the call card that was here: weekly-update-rules.test.tsx (K-1591).
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import TodayScreen from '@/app/(tabs)/index';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { PromptCard } from '@/today/PromptCard';
import { StateCard } from '@/today/StateCard';
import type { TodayData } from '@/today/today';
import { useToday } from '@/today/useToday';
import { ThemeProvider } from '@/theme/theme';
import { palettes } from '@/theme/tokens';

type Schemas = components['schemas'];
type Answer = {
  data?: unknown;
  error?: { code: string; message: string };
  response: Response;
};
const ok = (data: unknown): Answer => ({
  data,
  response: new Response(null, { status: 200 }),
});
const refused = (status: number, code: string): Answer => ({
  error: { code, message: 'x' },
  response: new Response(null, { status }),
});

const CONSISTENCY: Schemas['Consistency'] = {
  weekOf: '2026-09-28',
  training: { planned: 3, done: 2 },
  protein: { planned: 4, done: 3 },
  steps: { planned: 5, done: 5 },
  weighIns: { planned: 7, done: 6 },
  planned: 19,
  done: 16,
  percent: 84,
  record: { onTrackWeeks: 2, countedWeeks: 3, currentRun: 2, forgivenWeeks: 0 },
  weeks: [],
};
const decision = (copyKey: string, extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-09-28',
  action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
  reasons: [
    {
      rule: copyKey.split('.')[2],
      source: { tag: 'EXPERIENCE' },
    },
  ],
  confidence: 'HIGH',
  nextReview: '2026-10-12',
  nextCallOn: '2026-10-05',
  copyKey,
  application: { state: 'NOT_NEEDED' },
  declinable: false,
  changes: [],
  ...extra,
});
const PROGRAM: Schemas['Program'] = {
  id: 'p1',
  source: 'GENERATED',
  days: [{ id: 'a', nameKey: 'programDays.upper_a.name', weekday: 'TUESDAY', exercises: [] }],
  // This week's sessions by date, as the server always sends them (K-964).
  week: [{ programDayId: 'a', date: '2026-09-29', exerciseIds: [] }],
};

let mockAnswers: Record<string, Answer | 'offline'> = {};
let mockPreviousOpen: string | null = null;
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockPush = jest.fn();
// The screen reads on focus, as on expo-router: the effect runs when the screen comes into view, and again each time.
let mockRefocus: () => void = () => {};
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockRefocus = effect;
      effect();
    }, [effect]);
  },
}));
// The app coming back to the front (AppState), captured so a test can send it.
let mockForeground: (state: string) => void = () => {};
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      mockForeground = listener;
      return { remove: () => {} };
    },
    currentState: 'active',
  },
}));
// One object for the life of the test, as the real services are built once per process: the screen depends on it.
const mockSyncHealth = jest.fn(async () => 0);
const mockDrain = jest.fn(async () => {});
const mockKeepRestUntil = jest.fn(async (_day: string | null, _era?: number) => {});
const mockKeepFirstCall = jest.fn(async (_firstCall: unknown, _era?: number) => {});
// An answer to one of the coach's questions (K-520): what the server says back.
let mockPost: Answer | 'offline' = { data: {}, response: new Response(null, { status: 200 }) } as Answer;
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockPost === 'offline') throw new TypeError('Network request failed');
  return mockPost;
});
const mockServices = {
  api: { GET: mockGET, POST: mockPOST },
  syncHealth: mockSyncHealth,
  queue: { drain: mockDrain },
  report: () => {},
  // The reminders follow the program's week off (ADR-037 › 51b).
  reminders: { keepRestUntil: mockKeepRestUntil, keepFirstCall: mockKeepFirstCall, keepWeighInWeek: async () => {}, era: () => 0 },
  // The state read is kept on the phone for the reminders (K-518).
  state: { keep: jest.fn(async (_loaded: unknown) => {}), back: jest.fn(async () => {}) },
  opens: { previous: async () => mockPreviousOpen },
  // The phone's own records (K-969 reads a workout under way); none here.
  workoutRecords: async () => [],
};
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useUnits: () => 'METRIC',
}));
// The home and lock screen widgets (K-1391): the screen is checked by what it hands the port.
const mockWidgets = jest.fn((_snapshot: { lines: { call: string } }) => {});
jest.mock('@/widgets/homeWidgets', () => ({ homeWidgets: { show: (snapshot: { lines: { call: string } }) => mockWidgets(snapshot), clear: () => {} } }));

beforeAll(() => {
  // Tuesday 29 Sep 2026, morning, on the phone's calendar; only the date is fake, timers are real.
  jest.useFakeTimers({
    now: new Date(2026, 8, 29, 9, 0),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});
afterAll(() => jest.useRealTimers());

function reset() {
  jest.clearAllMocks();
  mockPost = ok({});
  mockAnswers = {
    '/v1/consistency': ok(CONSISTENCY),
    '/v1/decisions/current': ok(decision('decision.continue.toward_goal')),
    '/v1/program': ok(PROGRAM),
    '/v1/weigh-ins': ok([
      {
        id: 'w',
        clientId: 'c',
        measuredAt: '2026-09-29T05:12:00Z',
        kg: 81.4,
        source: 'MANUAL',
      },
    ]),
    '/v1/targets': ok({
      stepsPerDay: 8000,
      trainingSessionsPerWeek: 3,
      targetKcal: 2300,
      proteinG: 160,
    }),
  };
}
beforeEach(reset);

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <TodayScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}

// The screen's first render loads and compiles what it draws: past Jest's 5 s on CI's runner (three runs, 4 Oct). Paid
// once here, under its own budget, so no test carries it; each test still has 5 s.
const COLD_START_MS = 30_000;
beforeAll(async () => {
  reset();
  await show();
  await screen.unmount();
}, COLD_START_MS);
/** A part as the old Today screen drew it, from the same read (useToday): on focus, again on each focus. */
type Part = (data: TodayData, day: string, reload: () => void) => ReactNode;
function Parts({ of }: { of: Part }) {
  const { day, data, reload } = useToday();
  return <>{data === null ? null : of(data, day, reload)}</>;
}
async function showPart(of: Part) {
  await render(
    <ThemeProvider scheme="light">
      <Parts of={of} />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const statePart: Part = ({ state }, _day, reload) => <StateCard state={state} onChanged={reload} />;
const promptPart: Part = ({ prompts }) => (prompts?.state === 'ready' ? <PromptCard read={prompts} /> : null);

const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};

test('offline: it says so, and trying again reads again', async () => {
  for (const path of Object.keys(mockAnswers)) mockAnswers[path] = 'offline';
  await show();
  expect(screen.getByText(t('today.failed'))).toBeOnTheScreen();
  const calls = mockGET.mock.calls.length;
  mockAnswers['/v1/program'] = ok(PROGRAM);
  await press(t('today.retry'));
  expect(mockGET.mock.calls.length).toBeGreaterThan(calls);
  expect(screen.getByText(t('programDays.upper_a.name'))).toBeOnTheScreen(); // K1 (K-1586): was the weeks on track, which left Today
});

test("the coach's chips are off This week (ADR-069 #3, K-953; were K-509)", async () => {
  await show();
  expect(screen.queryByRole('button', { name: t('today.chips.why') })).toBeNull();
  expect(screen.queryByRole('button', { name: t('today.chips.swap') })).toBeNull();
});

test('back on Today after giving the consent in Settings, it reads again and shows the number (K-401 review)', async () => {
  // K1 (K-1586): was the weeks on track, which left Today; the food left is the number the consent opens here.
  mockAnswers['/v1/days/{day}/budget'] = refused(403, 'CONSENT_REQUIRED');
  await show();
  expect(screen.getByText(t('thisWeek.food.locked'))).toBeOnTheScreen();
  const range = (n: number) => ({ low: n, high: n });
  mockAnswers['/v1/days/{day}/budget'] = ok({
    day: '2026-09-29',
    targetKcal: 2300,
    targetProteinG: 160,
    eaten: { kcal: range(500), proteinG: range(40), carbsG: range(50), fatG: range(10) },
    left: { kcal: range(1800), proteinG: range(120) },
  });

  await act(async () => mockRefocus());

  expect(screen.queryByText(t('thisWeek.food.locked'))).toBeNull();
  expect(screen.getByText('1,800')).toBeOnTheScreen();
});

test('the app back in front reads again: a new day, new logs (K-401 review)', async () => {
  await show();
  const calls = mockGET.mock.calls.length;
  await act(async () => mockForeground('background'));
  expect(mockGET.mock.calls.length).toBe(calls);

  await act(async () => mockForeground('active'));

  expect(mockGET.mock.calls.length).toBeGreaterThan(calls);
});

test("Apple Health's new weigh-ins go in before Today reads; a failing Health read never blanks Today (K-402)", async () => {
  let finish: (added: number) => void = () => {};
  mockSyncHealth.mockImplementationOnce(() => new Promise<number>((resolve) => (finish = resolve)));
  await show();
  expect(mockGET).not.toHaveBeenCalled(); // Today waits for the weigh-ins Health brought

  await act(async () => finish(1));
  expect(mockGET).toHaveBeenCalled();

  mockSyncHealth.mockRejectedValueOnce(new Error('HealthKit'));
  await act(async () => mockRefocus());
  expect(screen.getByText(t('programDays.upper_a.name'))).toBeOnTheScreen(); // K1 (K-1586): was the weeks on track, which left Today
});

test('what waits on the phone is sent before Today reads: a weigh-in just saved shows as done (K-402 review)', async () => {
  let sent: () => void = () => {};
  mockDrain.mockImplementationOnce(() => new Promise<void>((resolve) => (sent = resolve)));
  await show();
  expect(mockGET).not.toHaveBeenCalled();
  await act(async () => sent());
  expect(mockGET).toHaveBeenCalled();
});

test('Settings is still one tap from Today', async () => {
  await show();
  await press(t('settings.entry'));
  expect(mockPush).toHaveBeenCalledWith('/settings');
});

test("Today's read is what the widgets are given (K-1391): the call's label, and no request of their own", async () => {
  mockAnswers['/v1/decisions/current'] = ok(decision('decision.continue.toward_goal'));
  await show();
  await waitFor(() => expect(mockWidgets).toHaveBeenCalled());
  const [snapshot] = mockWidgets.mock.calls[mockWidgets.mock.calls.length - 1];
  expect(snapshot.lines.call).toBe(t('decision.continue.label'));
  expect(mockGET.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('widget'))).toEqual([]);
});

describe("the program's week off reaches the reminders (ADR-037 › 51b)", () => {
  test('a week off in the program: its last day; none: null; unread: nothing said', async () => {
    mockAnswers['/v1/program'] = ok({ ...PROGRAM, restUntil: '2026-10-04' });
    await show();
    expect(mockKeepRestUntil).toHaveBeenLastCalledWith('2026-10-04', 0);
    await screen.unmount();

    jest.clearAllMocks();
    mockAnswers['/v1/program'] = ok(PROGRAM);
    await show();
    expect(mockKeepRestUntil).toHaveBeenLastCalledWith(null, 0);
    await screen.unmount();

    jest.clearAllMocks();
    delete mockAnswers['/v1/program']; // no program on the server (404): none
    await show();
    expect(mockKeepRestUntil).toHaveBeenLastCalledWith(null, 0);
    await screen.unmount();

    jest.clearAllMocks();
    mockAnswers['/v1/program'] = 'offline';
    await show();
    expect(mockKeepRestUntil).not.toHaveBeenCalled();
  });
});

describe("the first call's day reaches the reminders (K-992)", () => {
  test('its day still to come: the day; made or the flow over: weekly; no consent: off; unread: nothing said', async () => {
    mockAnswers['/v1/first-weeks'] = ok({ week: 1, risk: [], readsRisk: false, training: true, firstCallOn: '2026-10-05' });
    await show();
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith({ on: '2026-10-05' }, 0);
    await screen.unmount();

    jest.clearAllMocks();
    mockAnswers['/v1/first-weeks'] = ok({ week: 3, contentKey: 'first_weeks.week3', risk: [], readsRisk: false, training: true });
    await show();
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith('weekly', 0);
    await screen.unmount();

    jest.clearAllMocks();
    delete mockAnswers['/v1/first-weeks']; // the first weeks over (404)
    await show();
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith('weekly', 0);
    await screen.unmount();

    jest.clearAllMocks();
    mockAnswers['/v1/first-weeks'] = refused(403, 'CONSENT_REQUIRED');
    await show();
    expect(mockKeepFirstCall).toHaveBeenLastCalledWith('off', 0);
    await screen.unmount();

    jest.clearAllMocks();
    mockAnswers['/v1/first-weeks'] = 'offline';
    await show();
    expect(mockKeepFirstCall).not.toHaveBeenCalled();
  });
});

describe('state mode on Today (K-518, ADR-038)', () => {
  test('a state in force: the week is paused, since when, and "I\'m back" ends it — read again, the welcome stays', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'SICK', since: '2026-09-28' });
    mockServices.state.back.mockImplementationOnce(async () => {
      mockAnswers['/v1/state'] = refused(404, 'NOT_FOUND');
    });
    await showPart(statePart);
    expect(screen.getByText(t('today.state.paused', { state: t('state.kind.sick.name'), since: 'Mon, Sep 28' }))).toBeOnTheScreen();
    await press(t('today.state.back'));
    expect(mockServices.state.back).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t('today.state.paused', { state: t('state.kind.sick.name'), since: 'Mon, Sep 28' }))).toBeNull();
    expect(screen.getByText(t('today.state.welcomeBack'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('today.state.declare') })).toBeOnTheScreen();
  });

  // Evre 7 final pass (#684): the banner says how long, when the server gave an end, and "I'm back" is the teal text button.
  test('a state with a last day says until when; without one it says since when', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'SICK', since: '2026-09-28', until: '2026-10-03' });
    await showPart(statePart);
    expect(screen.getByText(t('today.state.pausedUntil', { state: t('state.kind.sick.name'), until: 'Sat, Oct 3' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('today.state.paused', { state: t('state.kind.sick.name'), since: 'Mon, Sep 28' }))).toBeNull();
  });

  test('"I\'m back" is the tertiary text button: the accent as words, no fill', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'SICK', since: '2026-09-28' });
    await showPart(statePart);
    const back = screen.getByRole('button', { name: t('today.state.back') });
    expect(StyleSheet.flatten(back.props.style)?.backgroundColor).toBeUndefined();
    expect(within(back).getByText(t('today.state.back'))).toHaveStyle({ color: palettes.light.accent });
  });

  test('a note belongs to the state it was said for: a new state shows no old welcome', async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'SICK', since: '2026-09-28' });
    mockServices.state.back.mockImplementationOnce(async () => {
      mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-09-29' });
    });
    await show();
    await press(t('today.state.back'));
    expect(screen.queryByText(t('today.state.welcomeBack'))).toBeNull();
  });

  test('no state: one quiet way to say life got in the way', async () => {
    await showPart(statePart);
    await press(t('today.state.declare'));
    expect(mockPush).toHaveBeenCalledWith('/state');
  });

  test("what the server said is kept on the phone, so the reminders know (ADR-036 #7)", async () => {
    mockAnswers['/v1/state'] = ok({ kind: 'BUSY', since: '2026-09-28' });
    await show();
    expect(mockServices.state.keep).toHaveBeenCalledWith({ state: 'ready', value: { kind: 'BUSY', since: '2026-09-28' } });
  });

});

describe("the coach's own questions (K-520, ADR-039)", () => {
  const STEPS: Schemas['Prompt'] = {
    rule: 'steps_dropped',
    key: '2026-09-21',
    copyKey: 'prompt.steps_dropped',
    choices: ['BUSY', 'LESS'],
    source: { tag: 'EXPERIENCE' },
  };
  const MISSED: Schemas['Prompt'] = {
    rule: 'sessions_missed',
    key: '2026-09-24',
    copyKey: 'prompt.sessions_missed',
    choices: ['FIXED_TIME', 'LIFE', 'NOT_NOW'],
    source: { tag: 'EXPERIENCE' },
  };

  test('one question at a time, in its own words, with its answers', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS, MISSED]);
    await showPart(promptPart);
    expect(screen.getByText(t('prompt.steps_dropped.title'))).toBeOnTheScreen();
    expect(screen.getByText(t('prompt.steps_dropped.body'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('prompt.steps_dropped.choice.busy') })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('prompt.steps_dropped.choice.less') })).toBeOnTheScreen();
    // U9: the second waits for the first to be answered.
    expect(screen.queryByText(t('prompt.sessions_missed.title'))).toBeNull();
  });

  test('an answer goes to the server once, for that occurrence; its reply is shown in place of the answers', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    mockPost = ok({ replyCopyKey: 'prompt.steps_dropped.reply.less' });
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.less'));
    expect(mockPOST).toHaveBeenCalledTimes(1);
    expect(mockPOST).toHaveBeenCalledWith('/v1/prompts/{rule}/answers', {
      params: { path: { rule: 'steps_dropped' } },
      body: { key: '2026-09-21', choice: 'LESS' },
    });
    expect(screen.getByText(t('prompt.steps_dropped.reply.less'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('prompt.steps_dropped.choice.less') })).toBeNull();
  });

  test('life got in the way: answered, then the state screen (K-518)', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.busy'));
    expect(mockPOST).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/state');
  });

  test('a fixed time: answered, then the reminders in Settings; life: the state screen', async () => {
    mockAnswers['/v1/prompts'] = ok([MISSED]);
    await showPart(promptPart);
    await press(t('prompt.sessions_missed.choice.fixed_time'));
    expect(mockPush).toHaveBeenCalledWith('/settings');

    mockPush.mockClear();
    mockAnswers['/v1/prompts'] = ok([{ ...MISSED, key: '2026-09-28' }]);
    await act(async () => mockRefocus());
    await press(t('prompt.sessions_missed.choice.life'));
    expect(mockPush).toHaveBeenCalledWith('/state');
  });

  test('not sent: said once, the answers stay to try again, and nowhere is opened', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    mockPost = 'offline';
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.busy'));
    expect(screen.getByText(t('today.prompt.failed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('prompt.steps_dropped.choice.busy') })).toBeOnTheScreen();
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('refused by the server: said so, not "check your connection"', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    mockPost = refused(500, 'INTERNAL');
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.less'));
    expect(screen.getByText(t('today.prompt.refused'))).toBeOnTheScreen();
    expect(screen.queryByText(t('today.prompt.failed'))).toBeNull();
  });

  test('a note that it was not sent goes once Today reads again', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    mockPost = 'offline';
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.less'));
    expect(screen.getByText(t('today.prompt.failed'))).toBeOnTheScreen();
    await act(async () => mockRefocus());
    expect(screen.queryByText(t('today.prompt.failed'))).toBeNull();
    expect(screen.getByRole('button', { name: t('prompt.steps_dropped.choice.less') })).toBeOnTheScreen();
  });

  test('an answer that leads elsewhere leaves no question behind', async () => {
    mockAnswers['/v1/prompts'] = ok([STEPS]);
    await showPart(promptPart);
    await press(t('prompt.steps_dropped.choice.busy'));
    expect(screen.queryByText(t('prompt.steps_dropped.title'))).toBeNull();
  });

  test('no questions, or none could be read: nothing is shown and nothing said failed', async () => {
    mockAnswers['/v1/prompts'] = ok([]);
    await showPart(promptPart);
    expect(screen.queryByText(t('today.failed'))).toBeNull();
    mockAnswers['/v1/prompts'] = 'offline';
    await act(async () => mockRefocus());
    expect(screen.queryByText(t('prompt.steps_dropped.title'))).toBeNull();
  });
});
