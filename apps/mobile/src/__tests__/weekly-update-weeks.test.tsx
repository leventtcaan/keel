/** The weeks an update read, as a small line (9c-4a, K-1589): the server's points, the first and the latest labelled; not there, the update stands without it. */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-28',
  action: { type: 'STOP_LOAD_INCREASE' } as Schemas['Decision']['action'],
  reasons: [
    { rule: 'plateau', source: { tag: 'EXPERIENCE' } },
    { rule: 'toward_goal', source: { tag: 'LITERATURE' } },
    { rule: 'energy_floor', source: { tag: 'PRODUCT' } },
  ],
  confidence: 'MEDIUM',
  nextReview: '2027-01-11',
  nextCallOn: '2027-01-04',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});

let mockAnswers: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockAnswers[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockPost: Answer | 'offline' = ok({});
const mockPOST = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockPost === 'offline') throw new TypeError('Network request failed');
  return mockPost;
});
const mockBack = jest.fn();
const mockPush = jest.fn();
const mockDismiss = jest.fn();
let mockParams: { id?: string; from?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (to: unknown) => mockPush(to), dismissTo: (to: string) => mockDismiss(to) },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
const mockServices = { api: { GET: mockGET, POST: mockPOST }, report: jest.fn(), syncHealth: async () => ({ weighIns: 0, stepsToday: null }) };
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockUnits = 'METRIC';
  mockPost = ok({});
  mockAnswers = { '/v1/decisions/current': ok(decision()) };
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WithSaved>
        <WeeklyUpdateScreen />
      </WithSaved>
    </ThemeProvider>,
  );
  await act(async () => {});
}
beforeAll(async () => {
  mockAnswers = { '/v1/decisions/current': ok(decision()) };
  await show();
  await screen.unmount();
}, 30_000);


const BASIS = (kgs: number[]): Schemas['DecisionBasis'] => ({
  phase: 'CUT',
  weeks: kgs.map((kg, i) => ({ ends: new Date(Date.UTC(2026, 10, 2 + 7 * i)).toISOString().slice(0, 10), kg })),
  answers: {},
} as Schemas['DecisionBasis']);

describe('the weeks the update read (9c-4a)', () => {

  test("the weeks the call read are drawn from the server's basis, the first and the latest labelled", async () => {
    mockAnswers['/v1/decisions/{id}/basis'] = ok(BASIS([89.6, 89.0, 88.4, 88.0, 87.7, 87.4]));
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}/basis', { params: { path: { id: 'd1' } } });
    const chart = screen.getByTestId('update-weeks');
    // The chart is as wide as its box: drawn once the box is laid out.
    await act(async () => fireEvent(chart, 'layout', { nativeEvent: { layout: { width: 360, height: 120, x: 0, y: 0 } } }));
    expect(String(within(chart).getByTestId('trend-line', { includeHiddenElements: true }).props.d).match(/[ML]/g)).toHaveLength(6);
    expect(within(chart).getByText('89.6 kg')).toBeOnTheScreen();
    expect(within(chart).getByText('87.4 kg')).toBeOnTheScreen();
  });

  test('a basis with no weeks (a first-week or a waiting call): no chart and no axis, the call stands (review P1)', async () => {
    mockAnswers['/v1/decisions/{id}/basis'] = ok(BASIS([]));
    await show();
    expect(screen.queryByTestId('update-weeks')).toBeNull();
    expect(screen.getByTestId('update-block')).toBeOnTheScreen();
  });

  test.each([
    ['not allowed (no subscription)', refused(403, 'ENTITLEMENT_REQUIRED')],
    ['no consent', refused(403, 'CONSENT_REQUIRED')],
    ['not there', refused(404, 'NOT_FOUND')],
    ['offline', 'offline' as const],
  ])('a basis that cannot be read (%s): no chart, the call stands', async (_, answer) => {
    mockAnswers['/v1/decisions/{id}/basis'] = answer;
    await show();
    expect(screen.queryByTestId('update-weeks')).toBeNull();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
  });

  test('a past call opened read only draws its own weeks', async () => {
    mockParams = { id: 'd7' };
    mockAnswers['/v1/decisions/{id}'] = ok(decision({ id: 'd7' }));
    mockAnswers['/v1/decisions/{id}/basis'] = ok(BASIS([90, 89.5]));
    await show();
    expect(mockGET).toHaveBeenCalledWith('/v1/decisions/{id}/basis', { params: { path: { id: 'd7' } } });
    expect(screen.getByTestId('update-weeks')).toBeOnTheScreen();
  });

  test('no basis (not allowed, not there, one week): no chart, the rest of the call stands', async () => {
    mockAnswers['/v1/decisions/{id}/basis'] = ok(BASIS([88]));
    await show();
    expect(screen.queryByTestId('update-weeks')).toBeNull();
    expect(screen.getByText(t('decision.stop_load_increase.plateau.title'))).toBeOnTheScreen();
  });

});
