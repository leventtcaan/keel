/**
 * Where the one ad sits (K-1554, ADR-283): the last thing on the screen after a finished workout, under Done and Share and never
 * between or above them; not while the finish is on its way to the server, not beside a new best (the celebration, and the only
 * finish the rating prompt follows). Without it the screen is as it was: Done and Share at the foot, out of the scroll.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import WorkoutEndScreen from '@/app/workout-end';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import type { WorkoutEnd } from '@/train/workoutEnd';

type Summary = components['schemas']['WorkoutSummary'];
const SUMMARY: Summary = { workoutId: 'srv', minutes: 52, liftedKg: 4200, workingSets: 15, marks: [], moves: [], weekOf: '2026-09-28', muscles: [] };
const ready = (marks: Summary['marks'] = []): WorkoutEnd => ({ kind: 'ready', summary: { ...SUMMARY, marks }, program: null, programDayId: null, week: null, moves: new Map() });

let mockEnd: () => Promise<WorkoutEnd>;
jest.mock('@/train/workoutEnd', () => ({ loadWorkoutEnd: () => mockEnd() }));
jest.mock('@/train/haptics', () => ({ haptics: { record: () => undefined } }));

const mockPrepare = jest.fn();
let mockOpen = true;
let mockAnswer = 'none';
jest.mock('@/ads/adDoor', () => ({
  deviceAds: { open: () => mockOpen, answer: async () => mockAnswer, prepare: () => mockPrepare() },
}));
let mockSubscription: () => Promise<unknown>;
// The cards' own reads find nothing; only the subscription is answered.
const mockGet = jest.fn((path: string): Promise<unknown> => (path === '/v1/subscription' ? mockSubscription() : Promise.resolve({ error: { code: 'NOT_FOUND', message: 'x' }, response: { status: 404 } })));
const mockServices = {
  api: { GET: mockGet },
  workoutRecords: async () => [],
  bodyFigure: async () => 'male',
  reviewPrompt: { noteFinish: async () => {}, maybeAsk: async () => false },
  reminders: { lockScreenOffer: async () => false },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: (...a: unknown[]) => mockDismiss(...a) },
  useLocalSearchParams: () => ({ workout: 'w1' }),
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));

const answer = (active: boolean) => async () => ({ data: { appUserId: 'u', active }, response: { status: 200 } });
/** The workout's read comes after the subscription's, as its several requests do. */
const later = (end: WorkoutEnd) => async () => {
  await new Promise((resolve) => setImmediate(resolve));
  return end;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockOpen = true;
  mockAnswer = 'none';
  mockSubscription = answer(false);
  mockEnd = later(ready());
  mockPrepare.mockResolvedValue({ Banner: () => null, unitId: 'unit' });
});

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
async function show() {
  await render(
    <ThemeProvider>
      <WorkoutEndScreen />
    </ThemeProvider>,
  );
  await settle();
}
const asBefore = () => {
  expect(screen.queryByTestId('workout-end-ad')).toBeNull();
  expect(mockPrepare).not.toHaveBeenCalled();
  expect(within(screen.getByTestId('end-dock')).getByRole('button', { name: t('workoutEnd.done') })).toBeOnTheScreen();
  expect(within(screen.getByTestId('end-scroll')).queryByRole('button', { name: t('workoutEnd.done') })).toBeNull();
};

test('the ad is the last thing on the page, after Done and Share; nothing is pinned under or over it', async () => {
  await show();
  const page = JSON.stringify(screen.toJSON());
  const at = (text: string) => page.indexOf(text);
  expect(at('"end-actions"')).toBeGreaterThan(-1);
  expect(at(t('workoutEnd.done'))).toBeGreaterThan(at('"end-actions"'));
  const actions = within(screen.getByTestId('end-actions'));
  expect(actions.getByRole('button', { name: t('share.share') })).toBeOnTheScreen();
  expect(within(screen.getByTestId('end-scroll')).getByTestId('workout-end-ad')).toBeOnTheScreen();
  expect(at('"workout-end-ad"')).toBeGreaterThan(page.lastIndexOf(t('share.share')));
  expect(actions.queryByTestId('workout-end-ad')).toBeNull();
  expect(screen.queryByTestId('end-dock')).toBeNull();
  expect(screen.getAllByRole('button', { name: t('workoutEnd.done') })).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.done') }));
  expect(mockDismiss).toHaveBeenCalledWith('/train');
});

test('as shipped, with no ids: nothing is asked and the screen is as it was', async () => {
  mockOpen = false;
  await show();
  asBefore();
  expect(mockGet).not.toHaveBeenCalledWith('/v1/subscription');
});

test('a new best: no ad beside the celebration, nor under the rating prompt that may follow it', async () => {
  mockEnd = later(ready([{ exerciseId: 'squat', kind: 'RECORD', loadKg: 100, reps: 8 }]));
  await show();
  asBefore();
});

test.each([
  ['the finish is still on its way to the server', { kind: 'pending' } as WorkoutEnd],
  ['the numbers could not be read', { kind: 'failed', problem: 'ServerError' } as WorkoutEnd],
])('%s: no ad', async (_, end) => {
  mockEnd = later(end);
  await show();
  asBefore();
});

test('refused in Google\'s form before: no ad will come, so Done and Share stay at the foot', async () => {
  mockAnswer = 'no';
  await show();
  asBefore();
});

test('refused just now, or nothing came: no ad, and Done does not jump back under the finger', async () => {
  mockPrepare.mockResolvedValue(null);
  await show();
  expect(screen.queryByTestId('workout-end-ad')).toBeNull();
  expect(within(screen.getByTestId('end-actions')).getByRole('button', { name: t('workoutEnd.done') })).toBeOnTheScreen();
});

test('a subscription: no ad, and Done stays at the foot', async () => {
  mockSubscription = answer(true);
  await show();
  asBefore();
});

test('the subscription is not known when the numbers come: no ad, and Done never moves later', async () => {
  let say: (value: unknown) => void = () => undefined;
  mockSubscription = () => new Promise((resolve) => (say = resolve));
  await show();
  asBefore();
  await act(async () => say(await answer(false)()));
  await settle();
  asBefore();
});
