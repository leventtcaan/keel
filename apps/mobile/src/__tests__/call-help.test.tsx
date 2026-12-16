/**
 * "Did this call help?" (ADR-230 #6, U7): one quiet line at the end of the call screen, after the person has acted on the call
 * or read it. Asked once for a call, never again, no reminder, never with Settings' sharing switch off, never for a call that
 * waits, and after a tap only "Thanks, noted." (no apology, no count). It sends CALL_FEEDBACK with the answer and whether the call
 * moves the plan, and nothing else.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CallScreen from '@/app/call';
import { createApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { DEFAULT_LOCALE, setActiveLocale } from '@/copy/locales';
import { reviewParams } from '@/review/reviewPrompt';
import { CallHelp } from '@/today/CallHelp';
import { createTelemetry } from '@/telemetry/telemetry';
import { setTelemetry } from '@/telemetry/track';
import { ThemeProvider } from '@/theme/theme';

import en from '../../../../data/copy/en.json';
import tr from '../../../../data/copy/tr.json';

import { nodeSqlite } from './support/nodeSqlite';
import { WithSaved } from './support/saved';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const decision = (extra: Partial<Schemas['Decision']> = {}): Schemas['Decision'] => ({
  id: 'd1',
  madeOn: '2026-12-28',
  action: { type: 'STOP_LOAD_INCREASE' } as Schemas['Decision']['action'],
  reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' } }],
  confidence: 'MEDIUM',
  nextReview: '2027-01-11',
  nextCallOn: '2027-01-04',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});

let mockAnswers: Record<string, Answer> = {};
const mockGET = jest.fn(async (path: string, _init?: unknown) => mockAnswers[path] ?? refused(404, 'NOT_FOUND'));
let mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
const mockMaybeAsk = jest.fn(async (_moment: unknown) => true);
const mockServices = { api: { GET: mockGET, POST: jest.fn() }, report: jest.fn(), projectionSwitch: { on: () => false }, reviewPrompt: { maybeAsk: mockMaybeAsk } };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

const mockTrack = jest.fn();

function memoryKv() {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
}

async function phone(kv = memoryKv()) {
  const api = createApiClient({ baseUrl: 'https://api.example.test', accessToken: async () => 't', fetch: async () => new Response(null, { status: 204 }) });
  const telemetry = await createTelemetry({ db: nodeSqlite(), kv, api, signedIn: async () => false, report: jest.fn() });
  setTelemetry({ track: mockTrack, reportError: jest.fn(), callQuestion: telemetry.callQuestion, sharing: telemetry.sharing });
  return { telemetry, kv };
}

const settle = () => act(async () => {});
const question = () => screen.queryByText(t('callScreen.help.question'));
const answer = async (key: string) => {
  await fireEvent.press(screen.getByRole('button', { name: t(key) }));
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockAnswers = { '/v1/decisions/current': ok(decision()) };
});
afterEach(() => {
  setTelemetry(null);
  setActiveLocale(DEFAULT_LOCALE);
});

describe('the question', () => {
  async function showHelp(callId = 'd1', changed = true) {
    await render(
      <ThemeProvider scheme="light">
        <CallHelp callId={callId} changed={changed} />
      </ThemeProvider>,
    );
    await settle();
  }

  test('three small answers; a tap sends the answer with whether the call moves the plan, and the one reply is "Thanks, noted."', async () => {
    await phone();
    await showHelp('d1', true);
    expect(question()).toBeOnTheScreen();
    await answer('callScreen.help.notSure');
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('CALL_FEEDBACK', { answer: 'NOT_SURE', changed: true });
    expect(screen.getByText('Thanks, noted.')).toBeOnTheScreen();
    expect(question()).toBeNull();
    expect(screen.queryByRole('button', { name: t('callScreen.help.helped') })).toBeNull();
  });

  test.each([
    ['callScreen.help.helped', 'HELPED'],
    ['callScreen.help.didNotHelp', 'DID_NOT_HELP'],
  ])('%s is %s, and a bad answer gets the same reply as a good one', async (key, wire) => {
    await phone();
    await showHelp('d2', false);
    await answer(key);
    expect(mockTrack).toHaveBeenCalledWith('CALL_FEEDBACK', { answer: wire, changed: false });
    expect(screen.getByText(t('callScreen.help.thanks'))).toBeOnTheScreen();
  });

  test('asked once for a call: answered or not, it does not come back for the same call', async () => {
    const { kv } = await phone();
    await showHelp('d1');
    expect(question()).toBeOnTheScreen();
    await screen.unmount();
    await phone(kv); // the next start, the same phone
    await showHelp('d1');
    expect(question()).toBeNull();
    await screen.unmount();
    await showHelp('d9'); // another call: asked
    expect(question()).toBeOnTheScreen();
  });

  test('not asked at all while the sharing switch is off, and it is not counted as asked', async () => {
    const { telemetry, kv } = await phone();
    await telemetry.sharing.set(false);
    await showHelp('d1');
    expect(question()).toBeNull();
    expect(kv.items.get('telemetry.askedCalls')).toBeUndefined();
  });

  test('where nothing is counted (no service), there is no question', async () => {
    await showHelp('d1');
    expect(question()).toBeNull();
  });

  test('only a short list of calls is kept', async () => {
    const { telemetry, kv } = await phone();
    for (let i = 0; i < 60; i++) await telemetry.callQuestion.shown(`c${i}`);
    expect((JSON.parse(kv.items.get('telemetry.askedCalls') ?? '[]') as string[]).length).toBe(50);
    expect(await telemetry.callQuestion.due('c59')).toBe(false);
    expect(await telemetry.callQuestion.due('c0')).toBe(true); // forgotten long ago: the call is long past
  });

  test('sign-out forgets which calls were asked', async () => {
    const { telemetry, kv } = await phone();
    await telemetry.callQuestion.shown('d1');
    await telemetry.forget();
    expect(kv.items.has('telemetry.askedCalls')).toBe(false);
  });

  describe('the rating prompt (ADR-095 Ek 1)', () => {
    // The timers are faked only once the screen stands: the phone's store and the render keep their own.
    const later = async () => {
      await act(async () => {
        jest.advanceTimersByTime(reviewParams.promptDelayMs);
      });
    };
    afterEach(() => jest.useRealTimers());

    test('"Helped": a moment after "Thanks, noted." is seen, Apple\'s prompt may be asked for, once', async () => {
      await phone();
      await showHelp('d1');
      jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
      await answer('callScreen.help.helped');
      expect(mockMaybeAsk).not.toHaveBeenCalled(); // never from the tap itself (StoreKit)
      await later();
      expect(mockMaybeAsk).toHaveBeenCalledTimes(1);
      expect(mockMaybeAsk).toHaveBeenCalledWith({ helpedCall: true });
    });

    test.each(['callScreen.help.notSure', 'callScreen.help.didNotHelp'])('%s: never asked', async (key) => {
      await phone();
      await showHelp('d1');
      jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
      await answer(key);
      await later();
      expect(mockMaybeAsk).not.toHaveBeenCalled();
    });

    test('the screen left before the moment: nothing is asked', async () => {
      await phone();
      await showHelp('d1');
      jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] });
      await answer('callScreen.help.helped');
      await screen.unmount();
      await later();
      expect(mockMaybeAsk).not.toHaveBeenCalled();
    });
  });

  test('the words are plain: no apology, no streak, no reminder, in either language (U7)', () => {
    const words = (copy: typeof en) => Object.values(copy.callScreen.help).join(' ');
    expect(words(en)).not.toMatch(/sorry|unfortunate|streak|missed|remind|again|try harder|must|should/i);
    expect(words(tr as unknown as typeof en)).not.toMatch(/üzgün|maalesef|seri|kaçır|hatırlat|tekrar|zorunda|gerek/i);
  });
});

describe('on the call screen', () => {
  async function showCall() {
    await render(
      <ThemeProvider scheme="light">
        <WithSaved>
          <CallScreen />
        </WithSaved>
      </ThemeProvider>,
    );
    await settle();
  }

  test('a call applied: viewed once with "changed", and the question at the end', async () => {
    await phone();
    await showCall();
    expect(mockTrack).toHaveBeenCalledWith('CALL_VIEWED', { changed: true });
    expect(mockTrack.mock.calls.filter(([name]) => name === 'CALL_VIEWED')).toHaveLength(1);
    expect(question()).toBeOnTheScreen();
  });

  test('a call kept off the plan counts as acted on', async () => {
    await phone();
    mockAnswers = { '/v1/decisions/current': ok(decision({ application: { state: 'DECLINED' } })) };
    await showCall();
    expect(question()).toBeOnTheScreen();
  });

  test('a call not applied yet is not asked about: the person has not acted on it', async () => {
    await phone();
    mockAnswers = { '/v1/decisions/current': ok(decision({ application: { state: 'PENDING' } })) };
    await showCall();
    expect(question()).toBeNull();
  });

  test('a call that changes nothing, read, is asked about; viewed with changed false', async () => {
    await phone();
    mockAnswers = { '/v1/decisions/current': ok(decision({ action: { type: 'CONTINUE' } as Schemas['Decision']['action'], application: { state: 'NOT_NEEDED' }, copyKey: 'decision.continue.on_track' })) };
    await showCall();
    expect(mockTrack).toHaveBeenCalledWith('CALL_VIEWED', { changed: false });
    expect(question()).toBeOnTheScreen();
  });

  test('a call that waits for data is never asked about, so never a rating either (ADR-095 Ek 1: never on a "not yet")', async () => {
    await phone();
    mockAnswers = { '/v1/decisions/current': ok(decision({ action: { type: 'NO_DECISION_YET' } as Schemas['Decision']['action'], application: { state: 'NOT_NEEDED' }, copyKey: 'decision.no_decision_yet.data_insufficient' })) };
    await showCall();
    expect(question()).toBeNull();
    expect(screen.queryByRole('button', { name: t('callScreen.help.helped') })).toBeNull();
    expect(mockMaybeAsk).not.toHaveBeenCalled();
  });

  test('a past call opened read only is not asked about, nor counted as viewed', async () => {
    await phone();
    mockParams = { id: 'd0' };
    mockAnswers = { '/v1/decisions/d0': ok(decision({ id: 'd0' })) };
    await showCall();
    expect(question()).toBeNull();
    expect(mockTrack).not.toHaveBeenCalledWith('CALL_VIEWED', expect.anything());
  });

  test('with the switch off the call is as it was: no question', async () => {
    const { telemetry } = await phone();
    await telemetry.sharing.set(false);
    await showCall();
    expect(question()).toBeNull();
  });
});
