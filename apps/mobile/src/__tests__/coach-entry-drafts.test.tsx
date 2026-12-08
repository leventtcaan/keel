/**
 * The coach's other drafts (ADR-277 #3, #8; K-1481): a weigh-in, sets, cardio, today's swap and something to remember come back as
 * cards. Save sends each the way the app's own form does — the offline queue's weigh-in, set and cardio records, the swap sheet's POST
 * /v1/program/swap, "Remember this" — and nothing is written before it; Edit opens that form with it filled in. Sets with no workout open
 * start nothing on their own: the card opens today's session with the move and its rows filled in.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { EntryCard } from '@/coach/EntryCards';
import { ask } from '@/coach/conversation';
import { WEIGH_IN_MIN_KG } from '@/weighIn/kept';
import { type EntryDraft, entryDrafts, newSetsOf, newWeighInOf, setGroups, swapOf, weighInKg } from '@/coach/entryDrafts';
import { t } from '@/copy';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import { takeHandedSets } from '@/train/handedSets';
import { takeWeight } from '@/weighIn/handoff';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number): Answer => ({ error: { code: 'CONFLICT', message: 'x' }, response: new Response(null, { status }) });

const NOW = new Date(2026, 11, 4, 9, 30);
const WEIGH_IN: Schemas['CoachWeighInDraft'] = { kind: 'WEIGH_IN', id: '00000000-0000-4000-8000-0000000000c1', weight: 82.4 };
const CARDIO: Schemas['CoachCardioDraft'] = { kind: 'CARDIO', id: '00000000-0000-4000-8000-0000000000c2', day: '2026-12-04', minutes: 30, cardioKind: 'BIKE' };
const SETS: Schemas['CoachSetsDraft'] = {
  kind: 'SETS',
  id: '00000000-0000-4000-8000-0000000000c3',
  exerciseId: 'bench_press',
  setType: 'WORKING',
  sets: [
    { load: 80, reps: 8 },
    { load: 80, reps: 8 },
    { load: 80, reps: 8 },
  ],
};
const PICK: Schemas['CoachSetsPickDraft'] = { ...SETS, kind: 'SETS_PICK', id: '00000000-0000-4000-8000-0000000000c4', exercise: 'bench', candidates: ['bench_press', 'incline_bench_press'] };
const SWAP: Schemas['CoachSwapDraft'] = { kind: 'SWAP', id: '00000000-0000-4000-8000-0000000000c5', programDayId: 'pd-legs', exerciseId: 'squat', to: 'leg_press' };
const MEMORY: Schemas['CoachMemoryDraft'] = { kind: 'MEMORY', id: '00000000-0000-4000-8000-0000000000c6', text: 'I train fasted' };
const CALL = { decisionId: 'd1', copyKey: 'decision.adjust_calories.not_toward_goal', nextReview: '2026-12-07', nextCallOn: '2026-12-14' };

const OPEN_WORKOUT: LocalRecord = {
  seq: 1,
  clientId: 'w-open',
  kind: 'workout',
  parentClientId: null,
  body: { clientId: 'w-open', startedAt: new Date(NOW.getTime() - 20 * 60 * 1000).toISOString(), programDayId: 'pd-push' },
  state: 'PENDING',
  serverId: null,
  serverBody: null,
  errorCode: null,
} as LocalRecord;

const mockRecord = jest.fn(async (_record: unknown) => true);
const mockPush = jest.fn();
let mockRecords: LocalRecord[] = [];
let mockSent: Answer = ok({});
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => mockSent);
const mockWeighInSaved = jest.fn(async () => {});
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: () => {} }, useLocalSearchParams: () => ({}) }));
const mockServices = {
  api: { POST: mockPOST, DELETE: jest.fn() },
  queue: { record: mockRecord },
  takeBack: jest.fn(),
  report: () => {},
  workoutRecords: async () => mockRecords,
  healthWriting: { weighInSaved: mockWeighInSaved, shown: () => 'off' },
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeAll(() => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback',
      'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
  });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  mockRecords = [];
  mockSent = ok({});
  takeWeight();
  takeHandedSets();
});

async function card(draft: EntryDraft, session?: string) {
  await render(
    <ThemeProvider scheme="light">
      <EntryCard draft={draft} session={session} />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));

describe('the drafts as the forms would save them', () => {
  test('only the kinds this app knows; a meal is the meal cards\'', () => {
    const meal = { kind: 'MEAL', id: 'm', slot: 'LUNCH', items: [], kcal: { low: 1, high: 2 }, proteinG: { low: 1, high: 2 } } as unknown as Schemas['CoachDraft'];
    expect(entryDrafts([meal, WEIGH_IN, SWAP])).toEqual([WEIGH_IN, SWAP]);
    expect(entryDrafts(undefined)).toEqual([]);
  });

  test('a weight in the unit the person wrote, else the app\'s; read in kg as the weigh-in screen reads it', () => {
    expect(weighInKg(WEIGH_IN, 'METRIC', 500)).toBe(82.4);
    expect(weighInKg({ ...WEIGH_IN, weight: 181, unit: 'lb' }, 'METRIC', 500)).toBeCloseTo(82.1, 1);
    expect(weighInKg({ ...WEIGH_IN, weight: 181 }, 'IMPERIAL', 500)).toBeCloseTo(82.1, 1);
    expect(weighInKg({ ...WEIGH_IN, weight: 900 }, 'METRIC', 500)).toBeNull();
    expect(newWeighInOf(82.4, NOW)).toEqual({ clientId: expect.any(String), measuredAt: NOW.toISOString(), kg: 82.4, source: 'MANUAL' });
  });

  test('a weight under the lowest the app takes is no weigh-in, as on the weigh-in screen (K-1490)', () => {
    expect(weighInKg({ ...WEIGH_IN, weight: 8.7 }, 'METRIC', 500)).toBeNull();
    expect(weighInKg({ ...WEIGH_IN, weight: WEIGH_IN_MIN_KG }, 'METRIC', 500)).toBe(WEIGH_IN_MIN_KG);
  });

  test('sets as the workout logs them, one clientId each; grouped to be read; the swap the sheet sends for today', () => {
    const sets = newSetsOf('bench_press', { setType: 'WORKING', sets: [{ load: 225, unit: 'lb', reps: 5 }] }, 'METRIC');
    expect(sets).toEqual([{ clientId: expect.any(String), exerciseId: 'bench_press', setType: 'WORKING', loadKg: expect.closeTo(102.06, 1), reps: 5, side: 'BOTH' }]);
    expect(setGroups(SETS.sets)).toEqual([{ count: 3, load: 80, reps: 8 }]);
    expect(swapOf(SWAP)).toEqual({ programDayId: 'pd-legs', exerciseId: 'squat', to: 'leg_press', scope: 'TODAY' });
  });

  test('a swap or something to remember goes with its own sentence and no call, like logging talk', async () => {
    mockSent = ok({ mode: 'MODEL', topic: 'SWAP', call: CALL, drafts: [SWAP] });
    const asked = await ask({ POST: mockPOST } as unknown as ApiClient, 'bugün squat yerine leg press yapayım', (day) => day);
    expect(asked).toEqual({ state: 'ready', standard: false, said: { lines: [{ key: 'coach.topic.swap' }], text: undefined, call: undefined, entries: [SWAP] } });
    mockSent = ok({ mode: 'MODEL', topic: 'OFF_TOPIC', call: CALL, drafts: [MEMORY] });
    const aside = await ask({ POST: mockPOST } as unknown as ApiClient, 'remember I train fasted', (day) => day);
    expect(aside.state === 'ready' && aside.said.entries).toBeUndefined();
  });
});

describe('a weigh-in', () => {
  test('nothing is written before Save; Save keeps it on the weigh-in screen\'s way, once', async () => {
    await card(WEIGH_IN);
    expect(screen.getByText(t('coach.draft.weighIn.title'))).toBeOnTheScreen();
    expect(mockRecord).not.toHaveBeenCalled();
    await press(t('coach.draft.save'));
    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockRecord).toHaveBeenCalledWith({ kind: 'weighIn', body: { clientId: expect.any(String), measuredAt: NOW.toISOString(), kg: 82.4, source: 'MANUAL' } });
    expect(mockWeighInSaved).toHaveBeenCalledTimes(1);
    expect(screen.getByText(t('coach.draft.weighIn.saved'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('coach.draft.save') })).toBeNull();
  });

  test('Edit opens the weigh-in screen with the weight filled in, in memory, and writes nothing', async () => {
    await card(WEIGH_IN);
    await press(t('coach.draft.edit'));
    expect(mockPush).toHaveBeenCalledWith('/weigh-in');
    expect(takeWeight()).toBe(82.4);
    expect(mockRecord).not.toHaveBeenCalled();
  });
});

describe('cardio', () => {
  test('Save keeps it through recordCardio, MANUAL, minutes and kind; Edit opens the cardio log filled in', async () => {
    await card(CARDIO);
    await press(t('coach.draft.save'));
    expect(mockRecord).toHaveBeenCalledWith({ kind: 'cardio', body: { clientId: expect.any(String), day: '2026-12-04', minutes: 30, source: 'MANUAL', kind: 'BIKE' } });
    expect(screen.getByText(t('coach.draft.cardio.saved'))).toBeOnTheScreen();
  });

  test('Edit', async () => {
    await card(CARDIO);
    await press(t('coach.draft.edit'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/cardio-log', params: { day: '2026-12-04', minutes: '30', kind: 'BIKE' } });
    expect(mockRecord).not.toHaveBeenCalled();
  });
});

describe('sets', () => {
  test('with a workout under way, Save adds each set to it on the queue, one record a set', async () => {
    mockRecords = [OPEN_WORKOUT];
    await card(SETS, 'pd-push');
    expect(screen.getByText(t('coach.draft.sets.title', { move: t('exercises.bench_press.name') }))).toBeOnTheScreen();
    await press(t('coach.draft.save'));
    expect(mockRecord).toHaveBeenCalledTimes(3);
    expect(mockRecord).toHaveBeenCalledWith({ kind: 'set', workoutClientId: 'w-open',
      body: { clientId: expect.any(String), exerciseId: 'bench_press', setType: 'WORKING', loadKg: 80, reps: 8, side: 'BOTH' } });
    expect(screen.getByText(t('coach.draft.sets.saved'))).toBeOnTheScreen();
  });

  test('with none, nothing starts on its own: the card opens today\'s session with the move and its rows filled in', async () => {
    await card(SETS, 'pd-push');
    expect(screen.queryByRole('button', { name: t('coach.draft.save') })).toBeNull();
    expect(screen.getByText(t('coach.draft.sets.start'))).toBeOnTheScreen();
    await press(t('coach.draft.sets.open'));
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout', params: { day: 'pd-push' } });
    expect(takeHandedSets()).toEqual({ exerciseId: 'bench_press', sets: [{ loadKg: 80, reps: 8 }, { loadKg: 80, reps: 8 }, { loadKg: 80, reps: 8 }] });
  });

  test('words that held several moves: the person picks the move, then it is the sets card of that move', async () => {
    mockRecords = [OPEN_WORKOUT];
    await card(PICK);
    expect(screen.getByText(t('coach.draft.sets.pick'))).toBeOnTheScreen();
    expect(mockRecord).not.toHaveBeenCalled();
    await press(t('exercises.incline_bench_press.name'));
    await act(async () => {});
    await press(t('coach.draft.save'));
    expect(mockRecord).toHaveBeenCalledWith(expect.objectContaining({ kind: 'set', body: expect.objectContaining({ exerciseId: 'incline_bench_press' }) }));
  });
});

describe("today's swap", () => {
  test('Save sends what the swap sheet sends, today only; Edit opens the sheet on the move', async () => {
    mockSent = ok({});
    await card(SWAP);
    expect(screen.getByText(t('coach.draft.swap.line', { from: t('exercises.squat.name'), to: t('exercises.leg_press.name') }))).toBeOnTheScreen();
    await press(t('coach.draft.save'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/program/swap', { body: { programDayId: 'pd-legs', exerciseId: 'squat', to: 'leg_press', scope: 'TODAY' } });
    expect(screen.getByText(t('coach.draft.swap.saved'))).toBeOnTheScreen();
  });

  test("the server's not now is said, and Save stays", async () => {
    mockSent = refused(409);
    await card(SWAP);
    await press(t('coach.draft.save'));
    expect(screen.getByText(t('swap.conflict'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('coach.draft.save') })).toBeOnTheScreen();
  });

  test('Edit', async () => {
    await card(SWAP);
    await press(t('coach.draft.edit'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/swap', params: { day: 'pd-legs', move: 'squat' } });
    expect(mockPOST).not.toHaveBeenCalled();
  });
});

describe('something to remember', () => {
  test('Save keeps it as "Remember this" does; Edit changes the words first', async () => {
    mockSent = { data: { id: 'm1', text: 'I train fasted early', createdAt: NOW.toISOString() }, response: new Response(null, { status: 201 }) };
    await card(MEMORY);
    expect(screen.getByText('I train fasted')).toBeOnTheScreen();
    await press(t('coach.draft.edit'));
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.draft.memory.field')), 'I train fasted early'));
    await press(t('coach.draft.save'));
    expect(mockPOST).toHaveBeenCalledWith('/v1/coach/memory', { body: { text: 'I train fasted early' } });
    expect(screen.getByText(t('coach.remembered'))).toBeOnTheScreen();
  });

  test('a full list is said, nothing else changes', async () => {
    mockSent = refused(409);
    await card(MEMORY);
    await press(t('coach.draft.save'));
    expect(screen.getByText(t('coach.rememberFull'))).toBeOnTheScreen();
  });
});
