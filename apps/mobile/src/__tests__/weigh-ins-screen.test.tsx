/**
 * Your weigh-ins (K-1356, ADR-150 #4): every weigh-in newest first, its day and its weight only (U8). One typed is put right
 * by sending the new weight for the same moment, then taking the old one back; one from Apple Health is only deleted. A
 * delete asks first. The first weigh-in, onboarding's, is a row like any other.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import WeighInsScreen from '@/app/weigh-ins';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { healthParams } from '@/health/params';
import { ThemeProvider } from '@/theme/theme';
import { localDay, weekdayDate } from '@/today/today';
import { formatWeight } from '@/units/units';
import { historyWindow, sortedNewestFirst } from '@/weighIn/history';

type WeighIn = components['schemas']['WeighIn'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });

const FIRST: WeighIn = { id: 'w1', clientId: 'c1', measuredAt: '2026-11-02T07:00:00Z', kg: 84, source: 'MANUAL' };
const LATER: WeighIn = { id: 'w2', clientId: 'c2', measuredAt: '2026-11-20T07:00:00Z', kg: 82.5, source: 'APPLE_HEALTH' };

let mockList: () => Promise<Answer> = async () => ok([FIRST, LATER]);
const mockGET = jest.fn(async (_path: string, _init?: unknown) => mockList());
const mockPOST = jest.fn(async (_path: string, init: { body: { kg: number } }) => ok({ ...FIRST, id: 'w3', clientId: 'c3', kg: init.body.kg }, 201));
const mockDELETE = jest.fn(async (_path: string, _init: unknown) => ({ response: new Response(null, { status: 204 }) }));
let mockTaken: 'taken' | 'offline' = 'taken';
const mockTakeBack = jest.fn(async (_clientId: string, remove: (id: string) => Promise<number>, serverId?: string) => {
  if (mockTaken === 'taken') await remove(serverId ?? '');
  return mockTaken;
});
const mockServices = { api: { GET: mockGET, POST: mockPOST, DELETE: mockDELETE }, report: jest.fn(), takeBack: mockTakeBack };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

const day = (w: WeighIn) => weekdayDate(localDay(new Date(w.measuredAt)));
const row = (w: WeighIn) => screen.getByRole('button', { name: new RegExp(`^${day(w)}`) });

beforeEach(() => {
  jest.clearAllMocks();
  mockList = async () => ok([FIRST, LATER]);
  mockTaken = 'taken';
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <WeighInsScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const answerAlert = (answer: 'confirm' | 'keep') =>
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((b) => (answer === 'confirm' ? b.style === 'destructive' : b.style === 'cancel'))?.onPress?.();
  });

test('newest first, each its day and its weight; one from Apple Health says so', async () => {
  await show();
  const rows = screen.getAllByRole('button').filter((b) => [day(FIRST), day(LATER)].some((d) => String(b.props.accessibilityLabel).startsWith(d)));
  expect(rows.map((b) => (String(b.props.accessibilityLabel).startsWith(day(LATER)) ? 'later' : 'first'))).toEqual(['later', 'first']);
  expect(screen.getByText(formatWeight(84, 'METRIC'))).toBeOnTheScreen();
  expect(screen.getByText(t('weighIns.source.APPLE_HEALTH'))).toBeOnTheScreen();
});

test('the first weigh-in put right: the new weight for the same moment, then the old one taken back', async () => {
  await show();
  await fireEvent.press(row(FIRST));
  await act(async () => {});
  await fireEvent.changeText(screen.getByLabelText(t('weighIn.label', { unit: t('units.kgUnit') })), '86');
  await press(t('weighIns.save'));
  expect(mockPOST).toHaveBeenCalledWith('/v1/weigh-ins', { body: expect.objectContaining({ measuredAt: FIRST.measuredAt, kg: 86, source: 'MANUAL' }) });
  expect(mockTakeBack).toHaveBeenCalledWith(FIRST.clientId, expect.any(Function), FIRST.id);
  expect(mockDELETE).toHaveBeenCalledWith('/v1/weigh-ins/{id}', { params: { path: { id: FIRST.id } } });
  expect(mockPOST.mock.invocationCallOrder[0]).toBeLessThan(mockTakeBack.mock.invocationCallOrder[0]);
});

test('the old one will not go: the new one is taken back too, and it is said', async () => {
  mockTaken = 'offline';
  await show();
  await fireEvent.press(row(FIRST));
  await act(async () => {});
  await fireEvent.changeText(screen.getByLabelText(t('weighIn.label', { unit: t('units.kgUnit') })), '86');
  await press(t('weighIns.save'));
  expect(mockDELETE).toHaveBeenCalledWith('/v1/weigh-ins/{id}', { params: { path: { id: 'w3' } } });
  expect(screen.getByText(t('weighIns.failed'))).toBeOnTheScreen();
});

test('one from Apple Health is never changed: it asks, then deletes it on the server only, so a later read of Apple Health does not bring it back', async () => {
  const alert = answerAlert('confirm');
  await show();
  await fireEvent.press(row(LATER));
  await act(async () => {});
  expect(alert).toHaveBeenCalledWith(t('weighIns.deleteAsk'), expect.any(String), expect.any(Array));
  expect(mockPOST).not.toHaveBeenCalled();
  expect(mockDELETE).toHaveBeenCalledWith('/v1/weigh-ins/{id}', { params: { path: { id: LATER.id } } });
  // The phone's record of it stays: Apple Health's sample id is kept once, so it is not sent again.
  expect(mockTakeBack).not.toHaveBeenCalled();
  alert.mockRestore();
});

test("the old one's answer lost but it is gone on the server: the correction stands, nothing else is deleted", async () => {
  mockTaken = 'offline';
  await show();
  await fireEvent.press(row(FIRST));
  await act(async () => {});
  mockList = async () => ok([LATER, { ...FIRST, id: 'w3', clientId: 'c3', kg: 86 }]);
  await fireEvent.changeText(screen.getByLabelText(t('weighIn.label', { unit: t('units.kgUnit') })), '86');
  await press(t('weighIns.save'));
  expect(mockDELETE).not.toHaveBeenCalledWith('/v1/weigh-ins/{id}', { params: { path: { id: 'w3' } } });
  expect(screen.queryByText(t('weighIns.failed'))).toBeNull();
});

test('a correction tried again goes under the same clientId (a lost answer leaves no copy, ADR-024)', async () => {
  mockPOST.mockImplementationOnce(async () => Promise.reject(new TypeError('Network request failed')));
  await show();
  await fireEvent.press(row(FIRST));
  await act(async () => {});
  await fireEvent.changeText(screen.getByLabelText(t('weighIn.label', { unit: t('units.kgUnit') })), '86');
  await press(t('weighIns.save'));
  await press(t('weighIns.save'));
  const ids = mockPOST.mock.calls.map(([, init]) => (init.body as unknown as { clientId: string }).clientId);
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
});

test('kept: nothing is deleted', async () => {
  const alert = answerAlert('keep');
  await show();
  await fireEvent.press(row(LATER));
  await act(async () => {});
  expect(mockTakeBack).not.toHaveBeenCalled();
  alert.mockRestore();
});

test('without the health data consent: one line and the way to it', async () => {
  mockList = async () => ({ error: { code: 'CONSENT_REQUIRED', message: 'x' }, response: new Response(null, { status: 403 }) });
  await show();
  expect(screen.getByText(t('today.consent.body'))).toBeOnTheScreen();
});

test('not read: said, and read again', async () => {
  mockList = async () => Promise.reject(new TypeError('Network request failed'));
  await show();
  expect(screen.getByText(t('weighIns.unread'))).toBeOnTheScreen();
  mockList = async () => ok([FIRST]);
  await press(t('weighIns.retry'));
  expect(row(FIRST)).toBeOnTheScreen();
});

test('Earlier reads the window before as well', async () => {
  await show();
  await press(t('weighIns.earlier'));
  expect(mockGET).toHaveBeenCalledTimes(3);
});

describe('the windows (weigh_in_list_days, the most one request reads)', () => {
  test('each as long as the parameter, the next one ending the day before', () => {
    const today = new Date('2026-11-30T12:00:00');
    const latest = historyWindow(today, 0);
    const before = historyWindow(today, 1);
    expect(latest.to).toBe('2026-11-30');
    const days = (w: { from: string; to: string }) => Math.round((Date.parse(w.to) - Date.parse(w.from)) / 86_400_000) + 1;
    expect(days(latest)).toBe(healthParams.listDays);
    expect(days(before)).toBe(healthParams.listDays);
    expect(Math.round((Date.parse(latest.from) - Date.parse(before.to)) / 86_400_000)).toBe(1);
  });
  test('newest first, one weigh-in once', () => {
    expect(sortedNewestFirst([FIRST, LATER, FIRST]).map((w) => w.id)).toEqual(['w2', 'w1']);
  });
});
