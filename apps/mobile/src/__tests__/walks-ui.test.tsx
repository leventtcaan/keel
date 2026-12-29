/** The "My walks" page (K-1216). */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { WalksEditor } from '@/settings/WalksEditor';
import { ThemeProvider } from '@/theme/theme';
import { createWalks } from '@/walks/store';

let mockSystem: 'METRIC' | 'IMPERIAL' = 'METRIC';
let mockWalks: Awaited<ReturnType<typeof createWalks>>;
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => ({ report: () => {}, walks: mockWalks }),
  useUnits: () => mockSystem,
}));

function memoryKv() {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => items.delete(key),
  };
}
beforeEach(async () => {
  mockSystem = 'METRIC';
  mockWalks = await createWalks({ kv: memoryKv() });
});

describe('My walks', () => {
  test('adds a walk in km, lists it, removes it', async () => {
    await render(
      <ThemeProvider scheme="light">
        <WalksEditor />
      </ThemeProvider>,
    );
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Gym');
    await fireEvent.changeText(screen.getByLabelText('Distance, one way'), '1.8');
    await fireEvent.press(screen.getByLabelText('Add this walk'));
    await waitFor(() => expect(mockWalks.current()).toEqual([{ id: '1', name: 'Gym', km: 1.8 }]));
    expect(screen.getByLabelText('Gym, 1.8 km one way')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Gym, 1.8 km one way'));
    await waitFor(() => expect(mockWalks.current()).toEqual([]));
  });

  test('in miles, the distance is converted once and shown back in miles', async () => {
    mockSystem = 'IMPERIAL';
    await render(
      <ThemeProvider scheme="light">
        <WalksEditor />
      </ThemeProvider>,
    );
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Park');
    await fireEvent.changeText(screen.getByLabelText('Distance, one way'), '1');
    await fireEvent.press(screen.getByLabelText('Add this walk'));
    await waitFor(() => expect(mockWalks.current()).toHaveLength(1));
    expect(mockWalks.current()[0].km).toBe(1.609);
    expect(screen.getByLabelText('Park, 1 mi one way')).toBeTruthy();
  });

  test('a missing name or a bad distance says so and saves nothing; at three, the form gives way to a line', async () => {
    await render(
      <ThemeProvider scheme="light">
        <WalksEditor />
      </ThemeProvider>,
    );
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Gym');
    await fireEvent.changeText(screen.getByLabelText('Distance, one way'), 'far');
    await fireEvent.press(screen.getByLabelText('Add this walk'));
    expect(mockWalks.current()).toEqual([]);
    expect(screen.getByText('Give it a name and a distance, like 1.8.')).toBeTruthy();
    for (const name of ['A', 'B', 'C']) await act(async () => mockWalks.add({ name, km: 1 }));
    expect(screen.getByText('Three walks is the most. Remove one to add another.')).toBeTruthy();
    expect(screen.queryByLabelText('Add this walk')).toBeNull();
  });
});
