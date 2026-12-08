/**
 * The coach's meal draft (ADR-277 #3, #8; K-1480): "two slices of pide at noon" comes back as a card of the database's foods with
 * their single numbers (U5). Save logs it the way the meal form does — the offline queue's meal record, POST /v1/meals — and
 * nothing is written before it; Edit hands the foods to the meal screen (handOffMeal). An answer without a draft shows no card.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CoachScreen from '@/app/coach';
import type { components } from '@/api/schema';
import { MealDraftCard } from '@/coach/ActionCards';
import { ask } from '@/coach/conversation';
import { handedOf, mealDrafts, newMealOf } from '@/coach/mealDraft';
import type { ApiClient } from '@/api/client';
import { t } from '@/copy';
import { handedSlot, takeMeal } from '@/food/handoff';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });

const PIDE: Schemas['CoachMealDraft'] = {
  kind: 'MEAL',
  id: '00000000-0000-4000-8000-0000000000a1',
  slot: 'LUNCH',
  items: [{ foodId: 'tr:pide', name: 'Pide', amount: { quantity: 2, unit: '1 slice' } }],
  kcal: { low: 470, high: 610 },
  proteinG: { low: 18, high: 26 },
};
const CALL = { decisionId: 'd1', copyKey: 'decision.adjust_calories.not_toward_goal', nextReview: '2026-10-05', nextCallOn: '2026-10-12' };
const READY = 'Your lunch is ready to save below.';
const NOW = new Date(2026, 8, 29, 13, 5);

const mockRecord = jest.fn(async (_record: unknown) => true);
const mockPush = jest.fn();
let mockSent: Answer = ok({ mode: 'MODEL', topic: 'LOG', reply: READY, call: CALL, drafts: [PIDE] });
const mockGET = jest.fn(async (path: string) => (path === '/v1/consents/ai-offer' ? ok({ provider: 'OpenAI', dataTypes: ['COACH_QUESTION'] })
  : path === '/v1/subscription' ? ok({ appUserId: 'u', active: true, status: 'ACTIVE' }) : { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) }));
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => mockSent);
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => {} },
  useLocalSearchParams: () => ({}),
}));
const mockServices = { api: { GET: mockGET, POST: mockPOST, DELETE: jest.fn() }, queue: { record: mockRecord }, takeBack: jest.fn(), report: () => {} };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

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
  mockSent = ok({ mode: 'MODEL', topic: 'LOG', reply: READY, call: CALL, drafts: [PIDE] });
  takeMeal();
});

const date = (day: string) => `on ${day}`;

describe('the draft as the meal form would log it', () => {
  test('a meal draft is the body POST /v1/meals takes: a new clientId, eaten now, its slot and its foods as ItemRequest', () => {
    const body = newMealOf(PIDE, NOW);
    expect(body).toEqual({ clientId: expect.any(String), eatenAt: NOW.toISOString(), slot: 'LUNCH', items: [{ foodId: 'tr:pide', amount: { quantity: 2, unit: '1 slice' } }] });
    expect(newMealOf(PIDE, NOW).clientId).not.toBe(body.clientId);
  });

  test('only the meal drafts this app knows; none is none', () => {
    const weighIn: Schemas['CoachDraft'] = { kind: 'WEIGH_IN', id: '00000000-0000-4000-8000-0000000000b2', weight: 82.4, unit: 'kg' };
    expect(mealDrafts([weighIn, PIDE])).toEqual([PIDE]);
    expect(mealDrafts(undefined)).toEqual([]);
  });

  test('handed to the meal screen: each food in its measure', () => {
    expect(handedOf(PIDE)).toEqual([{ foodId: 'tr:pide', name: 'Pide', quantity: 2, unit: '1 slice' }]);
  });

  test("ask() keeps a logging answer's checked words and its meal drafts, and no call card or call standing", async () => {
    const asked = await ask({ POST: mockPOST } as unknown as ApiClient, 'öğlen iki dilim pide yedim', date);
    expect(asked).toEqual({ state: 'ready', standard: false, said: { lines: [], text: READY, call: undefined, drafts: [PIDE] } });
  });

  test('drafts on a topic whose words are not shown, or the engine\'s own words, are not drafts the phone shows', async () => {
    mockSent = ok({ mode: 'MODEL', topic: 'OFF_TOPIC', call: CALL, drafts: [PIDE] });
    const aside = await ask({ POST: mockPOST } as unknown as ApiClient, 'pide', date);
    expect(aside.state === 'ready' && aside.said.drafts).toBeUndefined();
    mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.call', call: CALL, drafts: [PIDE] });
    const engine = await ask({ POST: mockPOST } as unknown as ApiClient, 'pide', date);
    expect(engine.state === 'ready' && engine.said.drafts).toBeUndefined();
  });
});

describe('the card', () => {
  async function card() {
    await render(
      <ThemeProvider scheme="light">
        <MealDraftCard draft={PIDE} />
      </ThemeProvider>,
    );
  }

  test('the foods and the single numbers of the ranges (U5); nothing is written before Save', async () => {
    await card();
    expect(screen.getByText(t('coach.draft.meal.title', { slot: t('food.slot.LUNCH') }))).toBeOnTheScreen();
    expect(screen.getByText('Pide · 2 × 1 slice')).toBeOnTheScreen();
    expect(screen.getByText(t('coach.draft.meal.numbers', { kcal: 540, protein: 22 }))).toBeOnTheScreen();
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockPOST).not.toHaveBeenCalled();
  });

  test("Save records the meal on the form's way, the offline queue's meal, once; then it says where it went", async () => {
    await card();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.draft.save') })));

    expect(mockRecord).toHaveBeenCalledTimes(1);
    expect(mockRecord).toHaveBeenCalledWith({ kind: 'meal', body: { clientId: expect.any(String), eatenAt: NOW.toISOString(), slot: 'LUNCH',
      items: [{ foodId: 'tr:pide', amount: { quantity: 2, unit: '1 slice' } }] } });
    expect(screen.getByText(t('coach.draft.meal.saved', { slot: t('food.slot.LUNCH') }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('coach.draft.save') })).toBeNull();
  });

  test('Edit hands the foods to the meal screen and writes nothing', async () => {
    await card();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.draft.edit') })));

    // The meal it named goes with it (K-1491): the meal screen logs into it, not into breakfast.
    expect(handedSlot()).toBe('LUNCH');
    expect(takeMeal()).toEqual([{ foodId: 'tr:pide', name: 'Pide', quantity: 2, unit: '1 slice' }]);
    expect(mockPush).toHaveBeenCalledWith('/meal');
    expect(mockRecord).not.toHaveBeenCalled();
  });

  test('a save that fails says so and keeps Save', async () => {
    mockRecord.mockRejectedValueOnce(new Error('disk'));
    await card();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.draft.save') })));

    expect(screen.getByText(t('meal.saveFailed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('coach.draft.save') })).toBeOnTheScreen();
  });
});

describe('in the conversation', () => {
  async function asked(words: string) {
    await render(
      <ThemeProvider scheme="light">
        <CoachScreen />
      </ThemeProvider>,
    );
    await act(async () => {});
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), words));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.send') })));
  }

  test('the checked words and the card under them', async () => {
    await asked('öğlen iki dilim pide yedim');
    expect(screen.getByText(READY)).toBeOnTheScreen();
    expect(screen.getByTestId('coach-action-draft')).toBeOnTheScreen();
    expect(screen.queryByTestId('coach-call')).toBeNull();
  });

  test('no draft, no card', async () => {
    mockSent = ok({ mode: 'MODEL', topic: 'WHY', reply: 'The call stands.', call: CALL });
    await asked('why?');
    expect(screen.getByText('The call stands.')).toBeOnTheScreen();
    expect(screen.queryByTestId('coach-action-draft')).toBeNull();
  });
});
