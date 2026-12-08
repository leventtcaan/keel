/**
 * The coach's meal to choose (K-1484, ADR-277 Ek 5): the server found the foods but not the amount ("bir muz", a measure the food does
 * not have) or not which food ("pide": two dishes alike). The card shows the foods, a sure one picked and the others to pick, and one
 * way: the meal screen with the picks, the amount chosen there. No energy, no Save, nothing written. On logging talk whose words the
 * server dropped, the card still comes, under the app's own sentence.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CoachScreen from '@/app/coach';
import type { components } from '@/api/schema';
import type { ApiClient } from '@/api/client';
import { MealPickCard } from '@/coach/ActionCards';
import { ask } from '@/coach/conversation';
import { mealDrafts, mealPicks } from '@/coach/mealDraft';
import { t } from '@/copy';
import { itemsHanded } from '@/food/draft';
import { handedSlot, takeMeal } from '@/food/handoff';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });

const PIDE: Schemas['CoachMealPickDraft'] = {
  kind: 'MEAL_PICK',
  id: '00000000-0000-4000-8000-0000000000c1',
  slot: 'LUNCH',
  items: [
    { food: 'pide', confident: false, candidates: [{ id: 'tr:kiymali-pide', name: 'Kıymalı pide' }, { id: 'tr:kasarli-pide', name: 'Kaşarlı pide' }] },
    { food: 'ayran', confident: true, amount: { quantity: 1, unit: 'tr:su-bardagi' }, candidates: [{ id: 'tr:ayran', name: 'Ayran' }] },
  ],
};
const CALL = { decisionId: 'd1', copyKey: 'decision.adjust_calories.not_toward_goal', nextReview: '2026-10-05', nextCallOn: '2026-10-12' };

const mockRecord = jest.fn(async (_record: unknown) => true);
const mockPush = jest.fn();
let mockSent: Answer = ok({ mode: 'MODEL', topic: 'LOG', call: CALL, drafts: [PIDE] });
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

beforeEach(() => {
  jest.clearAllMocks();
  mockSent = ok({ mode: 'MODEL', topic: 'LOG', call: CALL, drafts: [PIDE] });
  takeMeal();
});

const date = (day: string) => `on ${day}`;

describe('the answer', () => {
  test('a meal to choose is its own kind: not a meal to save', () => {
    expect(mealPicks([PIDE])).toEqual([PIDE]);
    expect(mealDrafts([PIDE])).toEqual([]);
  });

  test("logging talk whose words the server dropped still carries its card, under the app's sentence", async () => {
    const asked = await ask({ POST: mockPOST } as unknown as ApiClient, 'öğlen pide ve ayran', date);
    expect(asked).toEqual({ state: 'ready', standard: false, said: { lines: [{ key: 'coach.topic.log' }], text: undefined, call: undefined, picks: [PIDE] } });
  });

  test('no card off logging talk without shown words, nor with the engine\'s own words', async () => {
    mockSent = ok({ mode: 'MODEL', topic: 'OFF_TOPIC', call: CALL, drafts: [PIDE] });
    const aside = await ask({ POST: mockPOST } as unknown as ApiClient, 'pide', date);
    expect(aside.state === 'ready' && aside.said.picks).toBeUndefined();
    mockSent = ok({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.call', topic: 'LOG', call: CALL, drafts: [PIDE] });
    const engine = await ask({ POST: mockPOST } as unknown as ApiClient, 'pide', date);
    expect(engine.state === 'ready' && engine.said.picks).toBeUndefined();
  });
});

describe('the card', () => {
  async function card() {
    await render(
      <ThemeProvider scheme="light">
        <MealPickCard draft={PIDE} />
      </ThemeProvider>,
    );
  }

  test('the foods, the dishes alike to pick from, no energy and no Save', async () => {
    await card();
    expect(screen.getByText(t('coach.draft.pick.title', { slot: t('food.slot.LUNCH') }))).toBeOnTheScreen();
    expect(screen.getByText('pide')).toBeOnTheScreen();
    expect(screen.getByText('Kıymalı pide')).toBeOnTheScreen();
    expect(screen.getByText('Kaşarlı pide')).toBeOnTheScreen();
    expect(screen.queryByText(/kcal/)).toBeNull();
    expect(screen.queryByRole('button', { name: t('coach.draft.save') })).toBeNull();
  });

  test('nothing opens before the dish is picked; then the meal screen gets the picks, the amount left to choose there', async () => {
    await card();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.draft.pick.open') })));
    expect(mockPush).not.toHaveBeenCalled();

    await act(async () => fireEvent.press(screen.getByText('Kaşarlı pide')));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.draft.pick.open') })));

    expect(handedSlot()).toBe('LUNCH'); // the meal the card named (K-1491)
    const handed = takeMeal();
    expect(handed).toEqual([
      { foodId: 'tr:kasarli-pide', name: 'Kaşarlı pide', quantity: null, unit: 'g' },
      { foodId: 'tr:ayran', name: 'Ayran', quantity: 1, unit: 'tr:su-bardagi' },
    ]);
    expect(mockPush).toHaveBeenCalledWith('/meal');
    expect(mockRecord).not.toHaveBeenCalled();
    expect(mockPOST).not.toHaveBeenCalled();
    // On the meal screen the amount to choose is an empty field, never a guessed one.
    expect(itemsHanded(handed).map((item) => item.quantity)).toEqual(['', '1']);
  });
});

describe('in the conversation', () => {
  test("the app's sentence and the card under it", async () => {
    await render(
      <ThemeProvider scheme="light">
        <CoachScreen />
      </ThemeProvider>,
    );
    await act(async () => {});
    await act(async () => fireEvent.changeText(screen.getByLabelText(t('coach.input')), 'öğlen pide yedim'));
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('coach.send') })));

    expect(screen.getByText(t('coach.topic.log'))).toBeOnTheScreen();
    expect(screen.getByTestId('coach-action-pick')).toBeOnTheScreen();
    expect(screen.queryByTestId('coach-call')).toBeNull();
  });
});
