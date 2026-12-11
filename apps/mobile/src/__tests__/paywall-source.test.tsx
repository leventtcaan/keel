/**
 * Where the plans were opened from (ADR-230 #3, ADR-279 #9): a locked call, Settings, the coach; any other feature is FEATURE. Counted
 * once as the screen opens, never what it held.
 */
import { render } from '@testing-library/react-native';

import PaywallScreen from '@/app/paywall';

const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
let mockParams: { week?: string; from?: string } = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('@/subscription/PaywallView', () => ({ Paywall: () => null }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => ({ planPreviews: { current: () => undefined } }) }));

beforeEach(() => mockTrack.mockClear());

test.each([
  [{ from: 'coach' }, 'COACH'],
  [{ from: 'settings' }, 'SETTINGS'],
  [{ week: '2026-12-07' }, 'LOCKED_CALL'],
  [{}, 'FEATURE'],
])('opened with %j: the source is %s', async (params, source) => {
  mockParams = params;
  await render(<PaywallScreen />);
  expect(mockTrack).toHaveBeenCalledWith('PAYWALL_VIEWED', { source });
});
