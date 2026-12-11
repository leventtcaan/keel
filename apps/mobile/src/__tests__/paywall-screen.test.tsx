/**
 * The paywall (K-702, prototype 1.11, ADR-057): the store's plans, annual chosen first, each with the store's price; the
 * chosen plan's terms (the trial only for someone who can have it); the button buys, then the server is asked until it
 * sees the purchase. Restore is always there; so is a way out. No price in code; nothing bought without the server
 * naming the account.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { Linking, StyleSheet } from 'react-native';

import PaywallScreen from '@/app/paywall';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { Plan, SubscriptionStore } from '@/subscription/store';
import { storeUnavailable } from '@/subscription/store';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

// The button names the trial's length, as the store gives it (paywall v2, ADR-072 Ek 3).
const START = 'Start 7-day free trial';

type Subscription = components['schemas']['Subscription'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const ID = '0b6f2a8e-1c3d-4e5f-8a9b-0c1d2e3f4a5b';
const NONE: Subscription = { active: false, appUserId: ID };
const TRIAL: Subscription = { active: true, appUserId: ID, status: 'TRIAL', accessUntil: '2026-10-11T12:00:00Z' };
const PLANS: Plan[] = [
  { id: '$rc_annual', period: 'annual', price: '$59.99', amount: 59.99, currency: 'USD', pricePerMonth: '$5.00', trial: { count: 7, unit: 'day' } },
  { id: '$rc_monthly', period: 'monthly', price: '$12.99', amount: 12.99, currency: 'USD', pricePerMonth: null, trial: null },
];

let mockAnswers: (Answer | 'offline')[] = [];
const mockGET = jest.fn(async (path: string) => {
  // The coach's AI offer is its own read (K-1268): the server has a model here, and the queue stays the subscription's.
  if (path === '/v1/consents/ai-offer') return ok({ provider: 'OpenAI', dataTypes: ['messages'] });
  const answer = mockAnswers.length > 1 ? mockAnswers.shift()! : mockAnswers[0];
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack(), push: () => {} }, useLocalSearchParams: () => ({}) }));
let mockStore: SubscriptionStore;
// One api for the screen's life, as the app's services are built once (a new one each render would open the paywall again).
const mockApi = { GET: mockGET };
const mockReport = jest.fn();
const mockServices = {
  reviewPrompt: { noteFinish: async () => {}, notePaywall: async () => {}, maybeAsk: async () => false },
  api: mockApi,
  planPreviews: { current: () => null },
  get purchases() {
    return mockStore;
  },
  report: (problem: { name: string }) => mockReport(problem.name),
  // The trial reminder's offer (K-707): its own behaviour is trial-reminder-offer.test.tsx.
  trialReminder: { keep: async () => {}, when: async () => null, canRemind: () => true, remind: jest.fn(async () => 'set' as const), forget: async () => {} },
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
// No real waiting between the looks at the server.
jest.mock('@/subscription/paywall', () => ({ ...jest.requireActual('@/subscription/paywall'), wait: async () => {} }));
const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
const BOTH = [
  { key: 'subscription.terms', url: 'https://example.test/terms' },
  { key: 'subscription.privacy', url: 'https://example.test/privacy' },
];
let mockLinks = BOTH;
jest.mock('@/subscription/links', () => ({ ...jest.requireActual('@/subscription/links'), configuredLegalLinks: () => mockLinks }));

function store(overrides: Partial<SubscriptionStore> = {}): SubscriptionStore {
  return {
    available: true,
    identify: jest.fn(async () => {}),
    forget: jest.fn(async () => {}),
    plans: jest.fn(async () => PLANS),
    buy: jest.fn(async () => 'bought' as const),
    restore: jest.fn(async () => {}),
    manage: jest.fn(async () => {}),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswers = [ok(NONE)];
  mockStore = store();
  mockLinks = BOTH;
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <PaywallScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));

test("the store's plans, annual chosen first, with the trial's terms and the button that starts it", async () => {
  await show();
  expect(mockStore.identify).toHaveBeenCalledWith(ID);
  expect(screen.getByLabelText('Try it free for 7 days')).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: /^Yearly, Billed once a year, \$59.99 a year, \$5.00 a month/ })).toHaveProp(
    'accessibilityState',
    expect.objectContaining({ checked: true }),
  );
  expect(screen.getByLabelText('No charge today. Then $59.99 a year, renewing every year until you cancel.')).toBeOnTheScreen();
  expect(screen.queryByText(/When the trial ends/)).toBeNull();
  expect(screen.getByText(t('subscription.cancelNote'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: START })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('subscription.restore') })).toBeOnTheScreen();
});

test('choosing the monthly plan (no trial for it): its renewal, no trial anywhere, and the button subscribes', async () => {
  await show();
  await act(async () => fireEvent.press(screen.getByRole('radio', { name: 'Monthly, Billed every month, $12.99 a month' })));
  expect(screen.getByRole('header', { name: t('subscription.title') })).toBeOnTheScreen();
  // The renewal is said once, in the line at the bottom.
  expect(screen.getByLabelText('$12.99 a month, renewing every month until you cancel.')).toBeOnTheScreen();
  expect(screen.getAllByText('$12.99 a month, renewing every month until you cancel.')).toHaveLength(1);
  expect(screen.queryByText('No charge today.')).toBeNull();
  await press(t('subscription.subscribe'));
  expect(mockStore.buy).toHaveBeenCalledWith('$rc_monthly');
});

test('bought, and the server sees it: subscribed, and a way back', async () => {
  mockAnswers = [ok(NONE), ok(NONE), ok(TRIAL)];
  await show();
  await press(START);
  expect(mockStore.buy).toHaveBeenCalledWith('$rc_annual');
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen(); // K1 (ADR-101 Ek 2): a trial is said as one
  await press(t('subscription.close'));
  expect(mockBack).toHaveBeenCalled();
});

test('bought into a trial: the reminder is offered (K-707)', async () => {
  mockAnswers = [ok(NONE), ok(TRIAL)];
  await show();
  await press(START);
  expect(screen.getByRole('button', { name: t('subscription.reminder.ask') })).toBeOnTheScreen();
});

test('bought, not seen in time: it can take a minute, and looking again asks the server — never buys again', async () => {
  await show();
  await press(START);
  expect(screen.getByText(t('subscription.waiting'))).toBeOnTheScreen();
  mockAnswers = [ok(TRIAL)];
  await press(t('subscription.lookAgain'));
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen(); // K1 (ADR-101 Ek 2): a trial is said as one
  expect(mockStore.buy).toHaveBeenCalledTimes(1);
});

test('backing out of Apple’s sheet changes nothing; waiting for approval says so', async () => {
  mockStore = store({ buy: jest.fn(async () => 'cancelled' as const) });
  await show();
  await press(START);
  expect(screen.getByRole('button', { name: START })).toBeEnabled();
  mockStore.buy = jest.fn(async () => 'pending' as const);
  await press(START);
  expect(screen.getByText(t('subscription.pending'))).toBeOnTheScreen();
});

test('a purchase that fails says so; the plans stay', async () => {
  mockStore = store({
    buy: jest.fn(async () => {
      throw Object.assign(new Error('x'), { name: 'PurchaseFailed' });
    }),
  });
  await show();
  await press(START);
  expect(screen.getByText(t('subscription.purchaseFailed'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: START })).toBeEnabled();
});

test('while buying, the button cannot be pressed again (a second sheet would be a second purchase attempt)', async () => {
  let finish: (bought: 'bought') => void = () => {};
  mockStore = store({ buy: jest.fn(() => new Promise<'bought'>((resolve) => (finish = resolve))) });
  await show();
  await press(START);
  expect(screen.getByText(t('subscription.buying'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: START })).toBeNull();
  await act(async () => finish('bought'));
});

test('restore: restored and seen is subscribed; nothing seen says so', async () => {
  mockAnswers = [ok(NONE), ok(NONE), ok(TRIAL)];
  await show();
  await press(t('subscription.restore'));
  expect(mockStore.restore).toHaveBeenCalled();
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen(); // K1 (ADR-101 Ek 2): a trial is said as one
});

test('restore with nothing to restore: says so, the plans stay', async () => {
  await show();
  await press(t('subscription.restore'));
  expect(screen.getByText(t('subscription.restoreWaiting'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: START })).toBeOnTheScreen();
});

test('already subscribed on the server: nothing to sell', async () => {
  mockAnswers = [ok(TRIAL)];
  await show();
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen(); // K1 (ADR-101 Ek 2): a trial is said as one
  expect(mockStore.plans).not.toHaveBeenCalled();
});

// ADR-101 Ek 2: during the free trial the paywall said "You're subscribed". It says the trial, its end, and what follows it.
test('bought with a trial: the trial until its end, then the plan just bought at its store price; never "You\'re subscribed"', async () => {
  mockAnswers = [ok(NONE), ok(NONE), ok(TRIAL)];
  await show();
  await press(START);
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen();
  expect(screen.getByText(t('subscription.trialThen.annual', { price: '$59.99', date: 'Oct 11, 2026' }))).toBeOnTheScreen();
  expect(screen.queryByText(t('subscription.subscribed.coach'))).toBeNull();
  expect(screen.queryByText(t('settings.subscription.status.TRIAL', { date: 'Oct 11, 2026' }))).toBeNull();
});

test('opened during a trial (no plan bought here): the trial and the day it renews, no price the phone does not have', async () => {
  mockAnswers = [ok(TRIAL)];
  await show();
  expect(screen.getByText(t('subscription.trialOn.coach', { date: 'Oct 11, 2026' }))).toBeOnTheScreen();
  expect(screen.getByText(t('subscription.trialRenews', { date: 'Oct 11, 2026' }))).toBeOnTheScreen();
  expect(screen.queryByText(/\$/)).toBeNull();
});

test('already subscribed: the status and the day it renews or ends come from what the server already says (no plan name: it does not carry one)', async () => {
  mockAnswers = [ok({ ...TRIAL, status: 'ACTIVE', accessUntil: '2026-11-12T12:00:00Z' })];
  await show();
  expect(screen.getByText(t('settings.subscription.status.ACTIVE', { date: 'Nov 12, 2026' }))).toBeOnTheScreen();
  expect(screen.getByText('Renews on Nov 12, 2026')).toBeOnTheScreen();
});

test('already subscribed: the plan by name and price, from the store (ADR-272)', async () => {
  mockAnswers = [ok({ ...TRIAL, status: 'ACTIVE', accessUntil: '2026-11-12T12:00:00Z' })];
  mockStore = store({ held: jest.fn(async () => ({ period: 'annual' as const, price: '$59.99' })) });
  await show();
  expect(screen.getByText(t('settings.subscription.plan.annual', { price: '$59.99' }))).toBeOnTheScreen();
});

test("already subscribed: Apple's page that will not open is said; back from it, the subscription is read again (ADR-272 #5)", async () => {
  mockAnswers = [ok({ ...TRIAL, status: 'ACTIVE', accessUntil: '2026-11-12T12:00:00Z' })];
  const manage = jest.fn(async () => {});
  manage.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'StoreError_2' }));
  mockStore = store({ manage });
  await show();
  await press(t('settings.subscription.manage'));
  expect(screen.getByText(t('settings.subscription.manageFailed'))).toBeOnTheScreen();
  expect(mockReport).toHaveBeenCalledWith('StoreError_2');
  // Opened, and cancelled there; the store's notice reaches the server a look later: the sheet keeps looking and then says so.
  mockAnswers = [ok({ ...TRIAL, status: 'ACTIVE', accessUntil: '2026-11-12T12:00:00Z' }), ok({ ...TRIAL, status: 'CANCELLED', accessUntil: '2026-11-12T12:00:00Z' })];
  await press(t('settings.subscription.manage'));
  expect(manage).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(t('settings.subscription.manageFailed'))).toBeNull();
  expect(screen.getByText(t('settings.subscription.status.CANCELLED', { date: 'Nov 12, 2026' }))).toBeOnTheScreen();
});

test('already subscribed: a way to cancel or change the plan on the App Store, as Settings has (ADR-260 #5)', async () => {
  mockAnswers = [ok({ ...TRIAL, status: 'ACTIVE', accessUntil: '2026-11-12T12:00:00Z' })];
  await show();
  await press(t('settings.subscription.manage'));
  expect(mockStore.manage).toHaveBeenCalledTimes(1);
});

test('no connection: nothing can be bought; trying again asks again', async () => {
  mockAnswers = ['offline'];
  await show();
  expect(screen.getByText(t('subscription.offline'))).toBeOnTheScreen();
  expect(mockStore.identify).not.toHaveBeenCalled();
  mockAnswers = [ok(NONE)];
  await press(t('subscription.tryAgain'));
  expect(screen.getByRole('button', { name: START })).toBeOnTheScreen();
});

test('not in this build (Expo Go): said so, with a way out and nothing to try again', async () => {
  mockStore = storeUnavailable;
  await show();
  expect(screen.getByText(t('subscription.unavailable'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('subscription.tryAgain') })).toBeNull();
  await press(t('subscription.close'));
  expect(mockBack).toHaveBeenCalled();
});

test('the legal links open in the browser', async () => {
  await show();
  await press(t('subscription.terms'));
  expect(openURL).toHaveBeenCalledWith('https://example.test/terms');
  await press(t('subscription.privacy'));
  expect(openURL).toHaveBeenCalledWith('https://example.test/privacy');
});

test('a link that cannot be opened is reported by name, not left unhandled', async () => {
  openURL.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NoBrowser' }));
  await show();
  await press(t('subscription.terms'));
  expect(mockReport).toHaveBeenCalledWith('NoBrowser');
});

test('a build without both legal links sells nothing (Apple 3.1.2): said, no button to buy', async () => {
  mockLinks = BOTH.slice(0, 1);
  await show();
  expect(screen.getByText(t('subscription.incomplete'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: START })).toBeNull();
  expect(screen.queryByRole('button', { name: t('subscription.tryAgain') })).toBeNull();
});

test('two taps before the screen redraws open one purchase sheet', async () => {
  await show();
  const button = screen.getByRole('button', { name: START });
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  expect(mockStore.buy).toHaveBeenCalledTimes(1);
});

test('O45: while Restore runs the screen says it is restoring, not that it waits for a purchase', async () => {
  let finish: () => void = () => {};
  mockStore = store({ restore: jest.fn(() => new Promise<void>((resolve) => (finish = resolve))) });
  await show();
  await press(t('subscription.restore'));
  expect(screen.getByText(t('subscription.restoring'))).toBeOnTheScreen();
  expect(screen.queryByText(t('subscription.buying'))).toBeNull();
  await act(async () => finish());
});

test('two taps on restore restore once', async () => {
  await show();
  const button = screen.getByRole('button', { name: t('subscription.restore') });
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  expect(mockStore.restore).toHaveBeenCalledTimes(1);
});

test('backing out of Apple’s sheet says nothing went wrong (U7: no blame for changing one’s mind)', async () => {
  mockStore = store({ buy: jest.fn(async () => 'cancelled' as const) });
  await show();
  await press(START);
  expect(screen.queryByText(t('subscription.purchaseFailed'))).toBeNull();
});

test('a purchase that fails is reported by name', async () => {
  mockStore = store({
    buy: jest.fn(async () => {
      throw Object.assign(new Error('x'), { name: 'PurchaseFailed_2' });
    }),
  });
  await show();
  await press(START);
  expect(mockReport).toHaveBeenCalledWith('PurchaseFailed_2');
});

test('a restore that fails says so and is reported by name; the plans stay', async () => {
  mockStore = store({
    restore: jest.fn(async () => {
      throw Object.assign(new Error('x'), { name: 'StoreError_10' });
    }),
  });
  await show();
  await press(t('subscription.restore'));
  expect(screen.getByText(t('subscription.restoreFailed'))).toBeOnTheScreen();
  expect(mockReport).toHaveBeenCalledWith('StoreError_10');
  expect(screen.getByRole('button', { name: START })).toBeOnTheScreen();
});

test('a store that could not show its plans can be tried again; "not in this build" cannot', async () => {
  mockStore = store({ plans: jest.fn(async () => []) });
  await show();
  expect(screen.getByText(t('subscription.failed'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('subscription.tryAgain') })).toBeOnTheScreen();
});

test('there is always a way out of the plans; the account is on Settings, so not here', async () => {
  await show();
  expect(screen.queryByRole('button', { name: t('subscription.account') })).toBeNull();
  await press(t('subscription.close'));
  expect(mockBack).toHaveBeenCalled();
});

describe('when the plans cannot be shown (K-1352, App Review 3.1.1)', () => {
  test('a store that failed: Restore, Terms and Privacy are still at the bottom, and Restore works', async () => {
    mockStore = store({ plans: jest.fn(async () => []) });
    mockAnswers = [ok(NONE), ok(TRIAL)];
    await show();
    expect(screen.getByText(t('subscription.failed'))).toBeOnTheScreen();
    for (const link of ['subscription.restore', 'subscription.terms', 'subscription.privacy']) {
      expect(screen.getByRole('button', { name: t(link) })).toBeOnTheScreen();
    }
    await press(t('subscription.restore'));
    expect(mockStore.restore).toHaveBeenCalled();
  });

  test('not in the build: no Restore (there is no store), the legal links stay, and the words are a person\'s', async () => {
    mockStore = storeUnavailable;
    await show();
    expect(screen.queryByRole('button', { name: t('subscription.restore') })).toBeNull();
    expect(screen.getByRole('button', { name: t('subscription.terms') })).toBeOnTheScreen();
    expect(t('subscription.unavailable')).not.toMatch(/build/i);
    expect(t('subscription.incomplete')).not.toMatch(/build/i);
  });

  test('Restore, Terms and Privacy are each a full touch target', async () => {
    await show();
    for (const link of ['subscription.restore', 'subscription.terms', 'subscription.privacy']) {
      const style = StyleSheet.flatten(screen.getByRole('button', { name: t(link) }).props.style) as { minHeight: number; minWidth: number };
      expect(style.minHeight).toBe(tokens.size.touch);
      expect(style.minWidth).toBe(tokens.size.touch);
    }
  });

  test('the way to cancel names where: this app\'s Settings, Subscription, or the iPhone\'s Settings', () => {
    expect(t('subscription.cancelNote')).toMatch(/this app's Settings/);
    expect(t('subscription.cancelNote')).toMatch(/iPhone's Settings/);
    expect(t('subscription.reminder.body')).toMatch(/this app's Settings/);
  });
});

test('at a larger text size the two plans stand one under the other (K-1352)', async () => {
  // react-native's jest window is at a font scale of 2, past where the plans stack.
  expect(ReactNative.Dimensions.get('window').fontScale).toBeGreaterThanOrEqual(tokens.stackFromScale);
  await show();
  const group = screen.getByTestId('paywall-plans');
  expect(StyleSheet.flatten(group.props.style)).toEqual(expect.objectContaining({ flexDirection: 'column' }));
});
