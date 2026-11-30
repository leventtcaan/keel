/**
 * The phone's permissions as one word each (ADR-221): on, not asked yet, refused for good, not on this phone. Motion & Fitness through
 * the pedometer: its state without a sheet, and the sheet only when asked for; no counter or no module is "unavailable", never a crash.
 */
import { type PedometerModule, motionAccess } from '@/health/phoneSteps';
import { accessOf, phoneAccessUnavailable } from '@/permissions/phoneAccess';

type Answer = { status: 'granted' | 'denied' | 'undetermined'; granted: boolean; canAskAgain: boolean };
const answer = (status: Answer['status'], canAskAgain = true): Answer => ({ status, granted: status === 'granted', canAskAgain });

function pedometer(over: Partial<PedometerModule> = {}): PedometerModule {
  return {
    isAvailableAsync: async () => true,
    getPermissionsAsync: async () => answer('undetermined'),
    requestPermissionsAsync: async () => answer('granted'),
    getStepCountAsync: async () => ({ steps: 0 }),
    ...over,
  };
}

test.each([
  [{ granted: true, canAskAgain: true }, 'granted'],
  [{ granted: true, canAskAgain: false }, 'granted'],
  [{ granted: false, canAskAgain: true }, 'ask'],
  [{ granted: false, canAskAgain: false }, 'denied'],
] as const)('%p is %s', (given, word) => {
  expect(accessOf(given)).toBe(word);
});

describe('Motion & Fitness', () => {
  test('its state is read without iOS asking anything', async () => {
    const request = jest.fn(async () => answer('granted'));
    const access = motionAccess(() => pedometer({ requestPermissionsAsync: request }));
    expect(await access.status()).toBe('ask');
    expect(request).not.toHaveBeenCalled();
  });

  test('asked: iOS answers, and the answer is the word', async () => {
    expect(await motionAccess(() => pedometer()).request()).toBe('granted');
    expect(await motionAccess(() => pedometer({ requestPermissionsAsync: async () => answer('denied', false) })).request()).toBe('denied');
  });

  test('refused before: denied, and only iOS Settings can change it', async () => {
    expect(await motionAccess(() => pedometer({ getPermissionsAsync: async () => answer('denied', false) })).status()).toBe('denied');
  });

  test('no counter on this phone (a simulator), no module in the build, or a read that fails: unavailable', async () => {
    expect(await motionAccess(() => pedometer({ isAvailableAsync: async () => false })).status()).toBe('unavailable');
    const missing = motionAccess(() => {
      throw new Error('ExponentPedometer is not in this binary');
    });
    expect(await missing.status()).toBe('unavailable');
    expect(await missing.request()).toBe('unavailable');
    expect(await motionAccess(() => pedometer({ getPermissionsAsync: () => Promise.reject(new Error('x')) })).status()).toBe('unavailable');
  });
});

test('where there is no device (tests, Expo Go): nothing to ask', async () => {
  expect(await phoneAccessUnavailable.camera.status()).toBe('unavailable');
  expect(await phoneAccessUnavailable.motion.request()).toBe('unavailable');
});
