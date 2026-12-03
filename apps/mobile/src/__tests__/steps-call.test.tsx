/**
 * The way to count steps while none are counted (ADR-271, the ADR-221 pattern): under "Not counted", why in one line and Continue;
 * Apple Health first (its sheet, then the consent), else the iPhone's counter (Motion & Fitness); refused, one tap to iOS Settings,
 * read again on return. Nothing without the health data consent, nothing where neither source can be, never asked by itself.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';

import { t } from '@/copy';
import { createHealthAsk } from '@/health/justInTime';
import { motionAccessFor, type PedometerModule } from '@/health/phoneSteps';
import { stepsWay } from '@/health/stepsAccess';
import { ThemeProvider } from '@/theme/theme';
import { StepsCall } from '@/today/StepsCall';
import { TodayBlock } from '@/today/TodayBlock';

const kept = new Map<string, string>();
const kv = {
  getItemAsync: async (key: string) => kept.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void kept.set(key, value),
  removeItemAsync: async (key: string) => void kept.delete(key),
};
let mockAvailable = true;
let mockGranted: Record<string, boolean> = {};
let mockMotion: 'unavailable' | 'undetermined' | 'granted' | 'denied' = 'undetermined';
const mockRequestRead = jest.fn(async () => {});
const mockAsk = jest.fn(async () => {
  mockMotion = 'granted';
  return mockMotion;
});
const mockServices = {
  api: { PUT: jest.fn(async (_path: string, _init?: unknown) => ({ data: { status: 'GRANTED' }, response: new Response(null, { status: 200 }) })) },
  get health() {
    return { available: mockAvailable, requestRead: mockRequestRead };
  },
  consents: {
    granted: jest.fn(async (kind: string) => mockGranted[kind] ?? false),
    remember: jest.fn(async (kind: string, _status: string) => {
      mockGranted[kind] = true;
    }),
  },
  healthAsk: createHealthAsk({ kv }),
  motion: { state: jest.fn(async () => mockMotion), ask: mockAsk },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);

beforeEach(() => {
  jest.clearAllMocks();
  kept.clear();
  mockAvailable = true;
  mockGranted = { HEALTH_DATA: true };
  mockMotion = 'undetermined';
});

async function show(onCounted = jest.fn()) {
  await render(
    <ThemeProvider scheme="light">
      <StepsCall onCounted={onCounted} />
    </ThemeProvider>,
  );
  await act(async () => {});
  return onCounted;
}

describe('which way is offered', () => {
  const deps = (granted: Record<string, boolean>, available: boolean, motion: typeof mockMotion) => ({
    health: { available },
    consents: { granted: async (kind: string) => granted[kind] ?? false },
    motion: { state: async () => motion },
  });

  test('no health data consent: nothing (the consent line asks first)', async () => {
    expect(await stepsWay(deps({}, true, 'undetermined'))).toBeNull();
  });

  test('Apple Health in the build and not connected: Apple Health first', async () => {
    expect(await stepsWay(deps({ HEALTH_DATA: true }, true, 'undetermined'))).toBe('health');
  });

  test('Apple Health connected or not in the build: the iPhone counter, asked or refused', async () => {
    expect(await stepsWay(deps({ HEALTH_DATA: true, APPLE_HEALTH: true }, true, 'undetermined'))).toBe('motion');
    expect(await stepsWay(deps({ HEALTH_DATA: true }, false, 'denied'))).toBe('motionOff');
  });

  test('nothing left to offer: allowed already, or no counter on this phone', async () => {
    expect(await stepsWay(deps({ HEALTH_DATA: true, APPLE_HEALTH: true }, true, 'granted'))).toBeNull();
    expect(await stepsWay(deps({ HEALTH_DATA: true }, false, 'unavailable'))).toBeNull();
  });
});

describe('the counter permission is read and asked, never asked by a read', () => {
  const pedometer = (status: 'granted' | 'denied' | 'undetermined', available = true): PedometerModule => ({
    isAvailableAsync: jest.fn(async () => available),
    getPermissionsAsync: jest.fn(async () => ({ status, granted: status === 'granted', canAskAgain: status === 'undetermined' })),
    requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' as const, granted: true, canAskAgain: false })),
    getStepCountAsync: jest.fn(async () => ({ steps: 0 })),
  });

  test('state reads without asking; ask asks', async () => {
    const p = pedometer('undetermined');
    const access = motionAccessFor(() => p);
    expect(await access.state()).toBe('undetermined');
    expect(p.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(await access.ask()).toBe('granted');
    expect(p.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  test('refused, and no counter (or no native module) is unavailable, never a crash', async () => {
    expect(await motionAccessFor(() => pedometer('denied')).state()).toBe('denied');
    expect(await motionAccessFor(() => pedometer('granted', false)).state()).toBe('unavailable');
    expect(
      await motionAccessFor(() => {
        throw new Error('ExponentPedometer is not in this binary');
      }).state(),
    ).toBe('unavailable');
  });
});

describe('the line under "Not counted"', () => {
  test('Apple Health: why, Continue; Continue is Apple sheet then the consent, and the steps are read again', async () => {
    const onCounted = await show();
    expect(screen.getByText(t('thisWeek.stepsCall.health'))).toBeOnTheScreen();
    expect(mockRequestRead).not.toHaveBeenCalled(); // never asked by itself
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('thisWeek.stepsCall.continue') })));
    expect(mockRequestRead).toHaveBeenCalledTimes(1);
    expect(mockServices.consents.remember).toHaveBeenCalledWith('APPLE_HEALTH', 'GRANTED');
    expect(onCounted).toHaveBeenCalledTimes(1);
  });

  test('the iPhone counter: Continue asks Motion & Fitness; allowed, the steps are read again and the line goes', async () => {
    mockGranted = { HEALTH_DATA: true, APPLE_HEALTH: true };
    const onCounted = await show();
    expect(screen.getByText(t('thisWeek.stepsCall.motion'))).toBeOnTheScreen();
    expect(mockAsk).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('thisWeek.stepsCall.continue') })));
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(onCounted).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('steps-call')).toBeNull();
  });

  test('refused: one tap to iOS Settings; back on, the steps are read again', async () => {
    mockGranted = { HEALTH_DATA: true, APPLE_HEALTH: true };
    mockMotion = 'denied';
    const listeners: ((state: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: string) => void);
      return { remove: jest.fn() } as never;
    });
    const onCounted = await show();
    expect(screen.getByText(t('thisWeek.stepsCall.motionOff'))).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: t('thisWeek.stepsCall.settings') })));
    expect(openSettings).toHaveBeenCalledTimes(1);
    mockMotion = 'granted';
    await act(async () => listeners.forEach((listener) => listener('active')));
    expect(onCounted).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('steps-call')).toBeNull();
    spy.mockRestore();
  });

  test('nothing to offer: nothing drawn', async () => {
    mockGranted = { HEALTH_DATA: true, APPLE_HEALTH: true };
    mockMotion = 'unavailable';
    await show();
    expect(screen.queryByTestId('steps-call')).toBeNull();
  });
});

describe('on This week, only while the steps say "Not counted"', () => {
  const targets = { state: 'ready', value: { stepsPerDay: 8000, proteinG: 150 } } as never;
  const budget = { state: 'none' } as never;
  const block = (stepsToday: number | null) => (
    <ThemeProvider scheme="light">
      <TodayBlock budget={budget} targets={targets} stepsToday={stepsToday} units="METRIC" stepsCall={<StepsCall onCounted={jest.fn()} />} />
    </ThemeProvider>
  );

  test('not counted: the line is there', async () => {
    await render(block(null));
    await act(async () => {});
    expect(screen.getByTestId('steps-call')).toBeOnTheScreen();
  });

  test('counted: no line', async () => {
    await render(block(4200));
    await act(async () => {});
    expect(screen.queryByTestId('steps-call')).toBeNull();
  });
});
