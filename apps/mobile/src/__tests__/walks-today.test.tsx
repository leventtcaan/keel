/**
 * Today's walk (K-1251, ADR-094 Ek 6): the steps left and which walk covers them, on a page of its own, opened from This week's walk line
 * and from the cardio sheet. The walk map left the app (ADR-254 Ek 1); a walk once kept from it keeps the name it was saved with.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { createWalks } from '@/walks/store';
import { walkOptions } from '@/walks/suggest';
import { WalkTodayScreen } from '@/walks/WalkTodayScreen';

const mockPush = jest.fn();
// Each screen's focus effects, so a test can bring the screen back into view (back from the paywall).
const mockFocus = new Set<() => void>();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      mockFocus.add(effect);
      effect();
      return () => void mockFocus.delete(effect);
    }, [effect]);
  },
}));

let mockServices: Record<string, unknown>;
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

function memoryKv() {
  const items = new Map<string, string>();
  return { getItemAsync: async (k: string) => items.get(k) ?? null, setItemAsync: async (k: string, v: string) => void items.set(k, v), removeItemAsync: async (k: string) => items.delete(k) };
}

type Subscription = { appUserId: string; active: boolean } | 'fails';
let subscription: Subscription;
let stepsToday: number | null;
const walk = jest.fn();
const answer = (data: unknown) => ({ data, response: { status: 200 } });

async function services() {
  const kv = memoryKv();
  const walks = await createWalks({ kv });
  return {
    report: jest.fn(),
    walks,
    syncHealth: async () => ({ stepsToday }),
    api: {
      GET: async (path: string) => {
        if (path === '/v1/targets') return answer({ stepsPerDay: 10000, trainingSessionsPerWeek: 3 });
        // 180 cm: 1,339 steps a km (stride 0.415 x height, data/parameters/walks.json)
        if (path === '/v1/profile') return answer({ heightCm: 180 });
        if (path === '/v1/subscription') {
          if (subscription === 'fails') throw new Error('offline');
          return answer(subscription);
        }
        return { data: undefined, response: { status: 404 } };
      },
    },
  };
}

beforeEach(async () => {
  mockPush.mockReset();
  walk.mockReset();
  walk.mockResolvedValue({ km: 3.165, approximate: false, path: [{ lat: 36.89, lng: 30.65 }, { lat: 36.9, lng: 30.67 }] });
  subscription = { appUserId: 'u', active: true };
  stepsToday = 4200;
  mockServices = await services();
});

/** A walk once kept from the map (it knows two place ids, the places themselves are gone), and a walk typed in km. */
async function keepWalks() {
  const walks = mockServices.walks as Awaited<ReturnType<typeof createWalks>>;
  await walks.add({ name: 'Gym', km: 3.165, from: 'p1', to: 'p2' });
  await walks.add({ name: 'Market', km: 0.6 });
}

const open = async () => {
  await render(
    <ThemeProvider scheme="light">
      <WalkTodayScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
};

describe('which walk covers the steps left (pure)', () => {
  const routes = [
    { id: '1', name: 'Gym', km: 3.165 },
    { id: '2', name: 'Market', km: 0.6 },
  ];
  test('each walk with its steps there and back and its own minutes; the engine’s pick covers it', () => {
    // 2 x 3.165 km x 1,339 = 8,476 steps, at 110 a minute 77 min; 2 x 0.6 x 1,339 = 1,607 steps, 15 min
    expect(walkOptions({ remaining: 5800, routes, stepsPerKm: 1339 })).toEqual([
      { route: routes[0], roundTripSteps: 8476, minutes: 77, covers: true },
      { route: routes[1], roundTripSteps: 1607, minutes: 15, covers: false },
    ]);
  });
  test('none covers it when nothing is left to cover, or no walk is in reach', () => {
    expect(walkOptions({ remaining: 300, routes, stepsPerKm: 1339 }).some((o) => o.covers)).toBe(false);
    // 8,476 is more than 1.5 x 5,000: too far over to be the walk for it
    expect(walkOptions({ remaining: 5000, routes, stepsPerKm: 1339 }).some((o) => o.covers)).toBe(false);
  });
});

describe("today's walk", () => {
  test('the steps left with the bar and the minutes, the walks with the one that covers it marked, and nothing said of the shortfall (U7)', async () => {
    await keepWalks();
    await open();
    expect(screen.getByText("Today's walk")).toBeTruthy();
    expect(screen.getByText('5,800 steps left')).toBeTruthy();
    // 5,800 at 110 a minute: 53 min
    expect(screen.getByText('4,200 of 10,000 · about 53 min of walking')).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue).toMatchObject({ now: 42 });
    expect(screen.getByText('Which walk covers it')).toBeTruthy();
    expect(screen.getByLabelText('Gym covers today’s steps: 8,476 steps there and back, about 77 minutes.')).toBeTruthy();
    expect(screen.getByLabelText('Market: 1,607 steps there and back, about 15 minutes.')).toBeTruthy();
    expect(screen.getAllByText('Covers it')).toHaveLength(1);
    expect(screen.queryByText(/short|missing|4,193/)).toBeNull();
  });

  test('the map left the product (ADR-254 #1): no map, no lock, no places asked for; the steps and the walks stay', async () => {
    await keepWalks();
    await open();
    expect(screen.queryByTestId('map')).toBeNull();
    expect(screen.queryByText(t('walks.today.locked'))).toBeNull();
    expect(screen.queryByText(t('walks.today.noPlaces'))).toBeNull();
    expect(walk).not.toHaveBeenCalled();
    expect(screen.getByText(t('walks.today.covers'))).toBeOnTheScreen();
  });

  test('without a count from Apple Health, the target alone and no steps said as left', async () => {
    stepsToday = null;
    await keepWalks();
    await open();
    // K1 (K-1518): was "Your target is 10,000 steps. With Apple Health on, this shows what is left." as one sentence. The target is now
    // the number up front and the rest one line; the same facts, nothing dropped.
    expect(screen.getByText('10,000 steps a day')).toBeTruthy();
    expect(screen.getByText('With Apple Health on, this shows what is left.')).toBeTruthy();
    expect(screen.queryByText(/steps left/)).toBeNull();
    expect(screen.queryByText('Covers it')).toBeNull();
  });

  test('a day whose steps are in says so', async () => {
    stepsToday = 9700;
    await open();
    expect(screen.getByText("Today's steps are in")).toBeTruthy();
    expect(screen.queryByText(/steps left/)).toBeNull();
  });

  test('the walks are added and changed on My walks', async () => {
    await open();
    expect(screen.getByText('No walks yet. Add the ones you really take.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add or change walks'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'walks' } });
  });
});
