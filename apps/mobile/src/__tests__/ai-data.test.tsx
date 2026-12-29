/**
 * Settings › Health and data › the AI consent and the chat (K-1591, ADR-286 #4): the coach is gone from this version, but what an
 * earlier one was given can still be taken back here: the consent, with its text (V2), what it was asked to remember, the conversation.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import { AiDataPage } from '@/settings/AiDataPage';
import { HealthGroup } from '@/settings/HealthGroup';
import { consentVersion } from '@/consent/consents';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });
const empty = (status: number): Answer => ({ response: new Response(null, { status }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const OFFER: Schemas['AiConsentOffer'] = { provider: 'OpenAI', dataTypes: ['coach question', 'meal note', 'meal photo'] };
const consentList = (status: 'GRANTED' | 'WITHDRAWN' | 'NEVER_ASKED') => [
  { kind: 'HEALTH_DATA', status: 'GRANTED', textVersion: '5' },
  { kind: 'APPLE_HEALTH', status: 'NEVER_ASKED' },
  status === 'GRANTED'
    ? { kind: 'THIRD_PARTY_AI', status, textVersion: consentVersion('THIRD_PARTY_AI'), provider: 'OpenAI', dataTypes: OFFER.dataTypes }
    : { kind: 'THIRD_PARTY_AI', status },
];

let mockGet: Record<string, Answer | 'offline'> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => {
  const answer = mockGet[path] ?? refused(404, 'NOT_FOUND');
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
let mockDelete: Answer | 'offline' = empty(204);
const mockDELETE = jest.fn(async (_path: string, _init?: unknown) => {
  if (mockDelete === 'offline') throw new TypeError('Network request failed');
  return mockDelete;
});
const mockRemember = jest.fn(async (_kind: string, _status: string) => {});
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: () => {} },
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
const mockServices = { api: { GET: mockGET, DELETE: mockDELETE }, report: jest.fn(), consents: { remember: mockRemember } };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

beforeEach(() => {
  jest.clearAllMocks();
  mockGet = {
    '/v1/consents': ok(consentList('GRANTED')),
    '/v1/consents/ai-offer': ok(OFFER),
    '/v1/coach/memory': ok({ items: [{ id: 'm1', text: 'I train early in the morning', createdAt: '2026-11-20T08:00:00Z' }], maxItems: 10 }),
    '/v1/coach/history': ok({ messages: [{ id: 'q1', from: 'user', text: 'Why less food?' }] }),
  };
  mockDelete = empty(204);
});

async function show(page = <AiDataPage />) {
  await render(
    <ThemeProvider scheme="light">
      {page}
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => {
  await act(async () => fireEvent.press(screen.getByRole('button', { name })));
};

test('given, the page says so in words, not only by the button (tour O81)', async () => {
  await show();
  expect(screen.getByText(t('settings.coach.allowed'))).toBeOnTheScreen();
});

test('the consent text is shown word for word, with the provider the server names; there is no way to give it again', async () => {
  await show();
  const body = t('consent.third_party_ai.body', { provider: 'OpenAI' });
  const shown = screen.getAllByTestId('consent-paragraph').map((node) => node.props.children as string);
  expect(shown.join(' ')).toBe(body);
  expect(screen.queryByRole('button', { name: /allow/i })).toBeNull();
});

test('the server has no AI provider any more: the consent can be withdrawn all the same', async () => {
  mockGet['/v1/consents/ai-offer'] = refused(404, 'NOT_FOUND');
  await show();
  expect(screen.queryByTestId('consent-paragraph')).toBeNull();
  expect(screen.getByRole('button', { name: t('settings.coach.withdraw') })).toBeEnabled();
});

test('given to an earlier text, it can be withdrawn as it stands (GDPR Art. 7(3))', async () => {
  mockGet['/v1/consents'] = ok([{ kind: 'THIRD_PARTY_AI', status: 'GRANTED', textVersion: '1', provider: 'OpenAI', dataTypes: OFFER.dataTypes }]);
  await show();
  expect(screen.getByRole('button', { name: t('settings.coach.withdraw') })).toBeEnabled();
});

test('given, it can be withdrawn; the phone is told at once', async () => {
  mockDelete = ok({ kind: 'THIRD_PARTY_AI', status: 'WITHDRAWN' });
  await show();
  await press(t('settings.coach.withdraw'));
  expect(mockDELETE).toHaveBeenCalledWith('/v1/consents/{kind}', { params: { path: { kind: 'THIRD_PARTY_AI' } } });
  expect(mockRemember).toHaveBeenCalledWith('THIRD_PARTY_AI', 'WITHDRAWN');
});

test('what the coach remembers is listed, each with Forget; forgotten, it is deleted on the server and the list is read again', async () => {
  await show();
  expect(screen.getByText('I train early in the morning')).toBeOnTheScreen();
  mockGet['/v1/coach/memory'] = ok({ items: [], maxItems: 10 });
  await press(`${t('settings.coach.forget')}: I train early in the morning`);
  expect(mockDELETE).toHaveBeenCalledWith('/v1/coach/memory/{id}', { params: { path: { id: 'm1' } } });
  expect(screen.getByText(t('settings.coach.forgot'))).toBeOnTheScreen();
  expect(screen.queryByText('I train early in the morning')).toBeNull();
});

test('the conversation can be cleared: deleted on the server, and said', async () => {
  await show();
  await press(t('settings.coach.clear'));
  expect(mockDELETE).toHaveBeenCalledWith('/v1/coach/history');
  expect(screen.getByText(t('settings.coach.cleared'))).toBeOnTheScreen();
});

test.each([
  ['no connection', 'offline' as const, 'settings.coach.failed'],
  ['refused by the server', refused(500, 'INTERNAL'), 'settings.serverError'],
])('a change that did not go through (%s) says so and changes nothing shown', async (_name, answer, words) => {
  await show();
  mockDelete = answer;
  await press(t('settings.coach.clear'));
  expect(screen.getByText(t(words))).toBeOnTheScreen();
  expect(screen.queryByText(t('settings.coach.cleared'))).toBeNull();
});

test('withdrawn, the server deletes the rest with it, and the page says nothing is kept', async () => {
  mockDelete = ok({ kind: 'THIRD_PARTY_AI', status: 'WITHDRAWN' });
  await show();
  mockGet = { '/v1/consents': ok(consentList('WITHDRAWN')), '/v1/coach/memory': ok({ items: [], maxItems: 10 }), '/v1/coach/history': ok({ messages: [] }) };
  await press(t('settings.coach.withdraw'));
  expect(screen.getByText(t('settings.coach.nothing'))).toBeOnTheScreen();
  expect(screen.queryAllByRole('button')).toEqual([]);
});

test('no connection: it is not said that nothing is kept', async () => {
  mockGet = { '/v1/consents': 'offline', '/v1/consents/ai-offer': 'offline', '/v1/coach/memory': 'offline', '/v1/coach/history': 'offline' };
  await show();
  expect(screen.queryByText(t('settings.coach.nothing'))).toBeNull();
  expect(screen.getByText(t('settings.consents.loadFailed'))).toBeOnTheScreen();
});

describe('the way to it, on Health and data', () => {
  const none = { '/v1/consents': ok(consentList('NEVER_ASKED')), '/v1/coach/memory': ok({ items: [], maxItems: 10 }), '/v1/coach/history': ok({ messages: [] }) };
  const row = () => screen.queryByRole('button', { name: t('settings.coach.row') });

  test('who never had any of it has no row', async () => {
    mockGet = { ...none };
    await show(<HealthGroup granted />);
    expect(screen.getByRole('button', { name: new RegExp(`^${t('settings.health.consent')}`) })).toBeOnTheScreen();
    expect(row()).toBeNull();
  });

  test.each([
    ['the consent stands', { '/v1/consents': ok(consentList('GRANTED')) }],
    ['something is remembered', { '/v1/coach/memory': ok({ items: [{ id: 'm1', text: 'x', createdAt: '2026-11-20T08:00:00Z' }], maxItems: 10 }) }],
    ['a conversation is kept', { '/v1/coach/history': ok({ messages: [{ id: 'q1', from: 'user', text: 'x' }] }) }],
  ])('%s: the row, which opens the page', async (_case, stands) => {
    mockGet = { ...none, ...stands };
    await show(<HealthGroup granted />);
    await press(t('settings.coach.row'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'coach' } });
  });
});
