/**
 * A meal read from words, for the meal screen (ADR-277 #3, Ek 5; K-1480, K-1484): the database's foods as the meal form logs them, or,
 * where the amount or the food was not sure, foods to pick with the amount left open. No energy is claimed and nothing is written here.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import { itemsHanded } from '@/food/draft';
import { DraftPicks } from '@/food/DraftPicks';
import { handedOf, mealDrafts, mealPicks, newMealOf } from '@/food/mealDraft';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];

jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));

const LUNCH: Schemas['CoachMealDraft'] = {
  kind: 'MEAL',
  id: '00000000-0000-4000-8000-0000000000a1',
  slot: 'LUNCH',
  items: [{ foodId: 'tr:pide', name: 'Pide', amount: { quantity: 2, unit: '1 slice' } }],
  kcal: { low: 470, high: 610 },
  proteinG: { low: 18, high: 26 },
};
const TO_CHOOSE: Schemas['CoachMealPickDraft'] = {
  kind: 'MEAL_PICK',
  id: '00000000-0000-4000-8000-0000000000c1',
  slot: 'LUNCH',
  items: [
    { food: 'pide', confident: false, candidates: [{ id: 'tr:kiymali-pide', name: 'Kıymalı pide' }, { id: 'tr:kasarli-pide', name: 'Kaşarlı pide' }] },
    { food: 'ayran', confident: true, amount: { quantity: 1, unit: 'tr:su-bardagi' }, candidates: [{ id: 'tr:ayran', name: 'Ayran' }] },
  ],
};
const NOW = new Date(2026, 8, 29, 13, 5);

describe('the draft as the meal form would log it', () => {
  test('a meal draft is the body POST /v1/meals takes: a new clientId, eaten now, its slot and its foods as ItemRequest', () => {
    const body = newMealOf(LUNCH, NOW);
    expect(body).toEqual({ clientId: expect.any(String), eatenAt: NOW.toISOString(), slot: 'LUNCH', items: [{ foodId: 'tr:pide', amount: { quantity: 2, unit: '1 slice' } }] });
    expect(newMealOf(LUNCH, NOW).clientId).not.toBe(body.clientId);
  });

  test('only the meal drafts this app knows; none is none', () => {
    const weighIn: Schemas['CoachDraft'] = { kind: 'WEIGH_IN', id: '00000000-0000-4000-8000-0000000000b2', weight: 82.4, unit: 'kg' };
    expect(mealDrafts([weighIn, LUNCH])).toEqual([LUNCH]);
    expect(mealDrafts(undefined)).toEqual([]);
  });

  test('handed to the meal screen: each food in its measure', () => {
    expect(handedOf(LUNCH)).toEqual([{ foodId: 'tr:pide', name: 'Pide', quantity: 2, unit: '1 slice' }]);
  });

  test('a meal to choose is its own kind: not a meal to save', () => {
    expect(mealPicks([TO_CHOOSE])).toEqual([TO_CHOOSE]);
    expect(mealDrafts([TO_CHOOSE])).toEqual([]);
  });
});

describe('the foods to pick', () => {
  const picked = jest.fn();
  beforeEach(() => picked.mockClear());
  const show = () =>
    render(
      <ThemeProvider scheme="light">
        <DraftPicks draft={TO_CHOOSE} describe={(item) => item.food} onLog={picked} label="Choose" />
      </ThemeProvider>,
    );
  const choose = () => act(async () => fireEvent.press(screen.getByRole('button', { name: 'Choose' })));

  test('the foods, the dishes alike to pick from, no energy', async () => {
    await show();
    for (const words of ['pide', 'Kıymalı pide', 'Kaşarlı pide']) expect(screen.getByText(words)).toBeOnTheScreen();
    expect(screen.queryByText(/kcal/)).toBeNull();
  });

  test('nothing goes on before the dish is picked; then the picks do, the amount left to choose', async () => {
    await show();
    await choose();
    expect(picked).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByText('Kaşarlı pide')));
    await choose();
    const handed = [
      { foodId: 'tr:kasarli-pide', name: 'Kaşarlı pide', quantity: null, unit: 'g' },
      { foodId: 'tr:ayran', name: 'Ayran', quantity: 1, unit: 'tr:su-bardagi' },
    ];
    expect(picked.mock.calls).toEqual([[handed]]);
    // On the meal screen the amount to choose is an empty field, never a guessed one.
    expect(itemsHanded(handed).map((item) => item.quantity)).toEqual(['', '1']);
  });
});
