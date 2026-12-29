/**
 * Settings › Training › Rest (K-1214): Recommended (the band) or the user's own value for compound and isolation moves.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { RestSection, restLine } from '@/settings/RestSection';
import { type RestChoice, defaultChoice } from '@/train/restBand';
import { ThemeProvider } from '@/theme/theme';

let mockChoice: RestChoice = defaultChoice();
const mockListeners = new Set<() => void>();
let mockSoundOn = false;
let mockAllowed = { granted: true, canAskAgain: false };
const mockServices = {
  left: { read: async () => [] },
  restSound: {
    current: () => mockSoundOn,
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
    set: jest.fn(async (next: boolean) => {
      mockSoundOn = next;
      mockListeners.forEach((listener) => listener());
    }),
    turnOn: jest.fn(async () => {
      mockSoundOn = true;
      mockListeners.forEach((listener) => listener());
      return mockAllowed;
    }),
    permission: jest.fn(async () => mockAllowed),
  },
  restPreference: {
    current: () => mockChoice,
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => mockListeners.delete(listener);
    },
    set: jest.fn(async (next: RestChoice) => {
      mockChoice = next;
      mockListeners.forEach((listener) => listener());
    }),
  },
};
jest.mock('@/services/ServicesProvider', () => ({
  useAppServices: () => mockServices,
  useRestChoice: () =>
    jest.requireActual<typeof import('react')>('react').useSyncExternalStore(mockServices.restPreference.subscribe, mockServices.restPreference.current),
  useRestSound: () => jest.requireActual<typeof import('react')>('react').useSyncExternalStore(mockServices.restSound.subscribe, mockServices.restSound.current),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSoundOn = false;
  mockAllowed = { granted: true, canAskAgain: false };
  mockChoice = defaultChoice();
  mockListeners.clear();
});

const show = () =>
  render(
    <ThemeProvider>
      <RestSection />
    </ThemeProvider>,
  );

test('Recommended until the person picks: the band is said, no steppers', async () => {
  await show();
  expect(screen.getByRole('button', { name: t('settings.rest.recommended') }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByText(t('settings.rest.recommendedNote', { band: '2-3 min' }))).toBeTruthy();
  expect(screen.queryByTestId('rest-COMPOUND')).toBeNull();
  expect(restLine(mockChoice)).toBe('2-3 min');
});

test('Your own: a stepper for each kind, a tap moves it by the rest step and keeps it', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('settings.rest.custom') }));
  expect(mockServices.restPreference.set).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'CUSTOM' }));
  expect(screen.getByTestId('rest-COMPOUND')).toBeTruthy();
  expect(screen.getByTestId('rest-ISOLATION')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: t('settings.rest.moreLabel', { what: t('settings.rest.isolation'), seconds: 15 }) }));
  expect(mockChoice.custom).toEqual({ COMPOUND: 120, ISOLATION: 135 });
  await fireEvent.press(screen.getByRole('button', { name: t('settings.rest.lessLabel', { what: t('settings.rest.compound'), seconds: 15 }) }));
  expect(mockChoice.custom).toEqual({ COMPOUND: 105, ISOLATION: 135 });
  expect(restLine(mockChoice)).toBe(t('settings.rest.custom'));
});

// K-1371 (ADR-170 #2): the rest's sound, off until turned on; on where iOS does not allow notifications, it says where to allow them.
describe("the rest's sound (K-1371)", () => {
  const soundSwitch = () => screen.getByLabelText(t('settings.rest.soundLabel'));

  test('off until turned on; on, it is kept, and nothing more is said where iOS allows it', async () => {
    await show();
    expect(soundSwitch().props.value).toBe(false);
    expect(screen.getByText(t('settings.rest.soundNote', { seconds: 10 }))).toBeTruthy();
    await fireEvent(soundSwitch(), 'valueChange', true);
    expect(mockServices.restSound.turnOn).toHaveBeenCalled();
    expect(soundSwitch().props.value).toBe(true);
    expect(screen.queryByText(t('settings.rest.soundBlocked'))).toBeNull();
  });

  test('turned on where iOS says no: the switch stays on and the way to allow it is there', async () => {
    mockAllowed = { granted: false, canAskAgain: false };
    await show();
    await fireEvent(soundSwitch(), 'valueChange', true);
    expect(await screen.findByText(t('settings.rest.soundBlocked'))).toBeTruthy();
    expect(screen.getByRole('button', { name: t('settings.rest.soundOpenSettings') })).toBeTruthy();
  });

  test('turned off: kept off, nothing asked', async () => {
    mockSoundOn = true;
    await show();
    await fireEvent(soundSwitch(), 'valueChange', false);
    expect(mockServices.restSound.set).toHaveBeenLastCalledWith(false);
    expect(mockServices.restSound.turnOn).not.toHaveBeenCalled();
  });
});
