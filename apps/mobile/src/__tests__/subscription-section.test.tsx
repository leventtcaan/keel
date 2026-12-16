/**
 * Settings › Subscription (K-702, prototype 5.2, ADR-057 D4): what the server keeps, said plainly — a trial and its end, the
 * renewal date, cancelled and paid until when, a payment problem. Cancelling is two taps: "Cancel or change plan" here, then
 * Apple's own page — no screen in between, no "are you sure", nothing to lose said (U7). Without a subscription, the way to
 * the plans; restore is always there.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { SubscriptionSection } from '@/settings/SubscriptionSection';
import type { SubscriptionStore } from '@/subscription/store';
import { storeUnavailable } from '@/subscription/store';
import { ThemeProvider } from '@/theme/theme';

type Subscription = components['schemas']['Subscription'];
type Answer = { data?: unknown; response: Response };
const ok = (data: unknown): Answer => ({ data, response: new Response(null, { status: 200 }) });
const ID = '0b6f2a8e-1c3d-4e5f-8a9b-0c1d2e3f4a5b';
// Noon UTC: the same calendar day on the phone in every time zone a test runs in.
const UNTIL = '2026-10-11T12:00:00Z';

let mockAnswers: (Answer | 'offline')[] = [];
// The coach's AI offer (K-1268): 404 while the server's model is off (production today), the subscription's answers otherwise.
let mockCoachOn = false;
const mockGET = jest.fn(async (path: string) => {
  if (path === '/v1/consents/ai-offer') return mockCoachOn ? ok({ provider: 'OpenAI' }) : { error: { code: 'NOT_FOUND' }, response: new Response(null, { status: 404 }) };
  const answer = mockAnswers.length > 1 ? mockAnswers.shift()! : mockAnswers[0];
  if (answer === 'offline') throw new TypeError('Network request failed');
  return answer;
});
const mockPush = jest.fn();
// Settings coming back into view (the paywall closed over it): the focus effect runs again.
let mockFocus: () => void = () => {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: (...args: unknown[]) => mockPush(...args) },
    useFocusEffect: (effect: () => void) => {
      mockFocus = effect;
      useEffect(() => effect(), [effect]);
    },
  };
});
let mockStore: SubscriptionStore;
const mockApi = { GET: mockGET };
const mockReport = jest.fn();
const mockServices = {
  api: mockApi,
  get purchases() {
    return mockStore;
  },
  report: (problem: { name: string }) => mockReport(problem.name),
  trialReminder: { keep: async () => {}, when: async () => null, canRemind: () => true, remind: jest.fn(async () => 'set' as const), forget: async () => {} },
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
jest.mock('@/subscription/paywall', () => ({ ...jest.requireActual('@/subscription/paywall'), wait: async () => {} }));

function store(): SubscriptionStore & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    available: true,
    identify: jest.fn(async (id: string) => void calls.push(`identify ${id}`)),
    forget: jest.fn(async () => {}),
    plans: jest.fn(async () => []),
    buy: jest.fn(async () => 'bought' as const),
    restore: jest.fn(async () => void calls.push('restore')),
    manage: jest.fn(async () => void calls.push('manage')),
    redeem: jest.fn(async () => void calls.push('redeem')),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCoachOn = false;
  mockStore = store();
});

async function show(...answers: (Subscription | 'offline')[]) {
  mockAnswers = answers.map((answer) => (answer === 'offline' ? answer : ok(answer)));
  await render(
    <ThemeProvider scheme="light">
      <SubscriptionSection />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));
const sub = (status: Subscription['status'], active: boolean): Subscription => ({ active, appUserId: ID, status, accessUntil: UNTIL });

test.each([
  ['TRIAL', true, 'Free trial until Oct 11, 2026'],
  ['ACTIVE', true, 'Renews on Oct 11, 2026'],
  ['CANCELLED', true, "Cancelled. Yours until Oct 11, 2026; it won't renew."],
  ['BILLING_ISSUE', true, "The App Store couldn't charge your payment method. Access stays until Oct 11, 2026 while it tries again."],
] as const)('%s: said plainly with its date, and the way to cancel or change it', async (status, active, words) => {
  await show(sub(status, active));
  expect(screen.getByText(words)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('settings.subscription.manage') })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('subscription.seePlans') })).toBeNull();
});

// ADR-101 Ek 2: a trial says, under its end, that it renews then unless cancelled; a paid period's row says that already.
test('a trial: under "Free trial until", the day it renews unless cancelled', async () => {
  await show(sub('TRIAL', true));
  expect(screen.getByText(t('subscription.trialRenews', { date: 'Oct 11, 2026' }))).toBeOnTheScreen();
});

test('not a trial: no renewal line of the trial', async () => {
  await show(sub('ACTIVE', true));
  expect(screen.queryByText(t('subscription.trialRenews', { date: 'Oct 11, 2026' }))).toBeNull();
});

test("cancelling is two taps: this button opens Apple's own page at once, as the account the server names", async () => {
  await show(sub('ACTIVE', true));
  await press(t('settings.subscription.manage'));
  expect((mockStore as ReturnType<typeof store>).calls).toEqual([`identify ${ID}`, 'manage']);
  expect(mockPush).not.toHaveBeenCalled(); // no screen of ours in between
});

test('never subscribed: not subscribed, what works without one, and the way to the plans', async () => {
  await show({ active: false, appUserId: ID });
  expect(screen.getByText(t('settings.subscription.none'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('settings.subscription.manage') })).toBeNull();
  await press(t('subscription.seePlans'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/paywall', params: { from: 'settings' } });
});

test.each([
  ['EXPIRED', 'Ended on Oct 11, 2026'],
  ['REFUNDED', 'Refunded'],
] as const)('%s: said, and the way to the plans', async (status, words) => {
  await show(sub(status, false));
  expect(screen.getByText(words)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('subscription.seePlans') })).toBeOnTheScreen();
});

test('restore from here: restored and seen, the section reads the subscription again', async () => {
  await show({ active: false, appUserId: ID }, { active: false, appUserId: ID }, sub('ACTIVE', true));
  await press(t('subscription.restore'));
  expect((mockStore as ReturnType<typeof store>).calls).toEqual([`identify ${ID}`, 'restore']);
  expect(screen.getByText('Renews on Oct 11, 2026')).toBeOnTheScreen();
});

describe("an offer code (K-1543, ADR-057 Ek): a row that opens Apple's own sheet", () => {
  test.each([
    ['subscribed', sub('ACTIVE', true)],
    ['not subscribed', { active: false, appUserId: ID } as Subscription],
  ])('%s: Redeem code opens the sheet at once, as the account the server names', async (_, subscription) => {
    await show(subscription, subscription);
    await press(t('settings.subscription.redeem'));
    expect((mockStore as ReturnType<typeof store>).calls).toEqual([`identify ${ID}`, 'redeem']);
    expect(mockPush).not.toHaveBeenCalled(); // no screen of ours in between
  });

  test('back from the sheet: the subscription is read again, a code redeemed there shows here', async () => {
    await show({ active: false, appUserId: ID }, sub('ACTIVE', true));
    await press(t('settings.subscription.redeem'));
    expect(screen.getByText('Renews on Oct 11, 2026')).toBeOnTheScreen();
  });

  test('not in this build, or a store with no sheet: no row', async () => {
    mockStore = storeUnavailable;
    await show(sub('ACTIVE', true));
    expect(screen.queryByRole('button', { name: t('settings.subscription.redeem') })).toBeNull();
    await screen.unmount();
    const { redeem: _none, ...withoutSheet } = store();
    mockStore = withoutSheet;
    await show(sub('ACTIVE', true));
    expect(screen.queryByRole('button', { name: t('settings.subscription.redeem') })).toBeNull();
  });

  test('a sheet that cannot be opened says so and is reported by name', async () => {
    mockStore = { ...store(), redeem: jest.fn(async () => Promise.reject(Object.assign(new Error('x'), { name: 'StoreError_23' }))) };
    await show(sub('ACTIVE', true));
    await press(t('settings.subscription.redeem'));
    expect(screen.getByText(t('settings.subscription.redeemFailed'))).toBeOnTheScreen();
    expect(mockReport).toHaveBeenCalledWith('StoreError_23');
  });
});

test('restore with nothing to restore says so', async () => {
  await show({ active: false, appUserId: ID });
  await press(t('subscription.restore'));
  expect(screen.getByText(t('subscription.restoreWaiting'))).toBeOnTheScreen();
});

test('not in this build: the state is still the server’s; managing says where it works, and nothing is pressed', async () => {
  mockStore = storeUnavailable;
  await show(sub('ACTIVE', true));
  expect(screen.getByText('Renews on Oct 11, 2026')).toBeOnTheScreen();
  expect(screen.getByText(t('settings.subscription.unavailable'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('settings.subscription.manage') })).toBeNull();
  expect(screen.queryByRole('button', { name: t('subscription.restore') })).toBeNull();
});

test('the subscription not read: says so; nothing to press that would act under an unknown account', async () => {
  await show('offline');
  expect(screen.getByText(t('settings.subscription.failed'))).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('settings.subscription.manage') })).toBeNull();
  expect(screen.queryByRole('button', { name: t('subscription.restore') })).toBeNull();
});

test('not read: Try again reads it once more, with a sign while it reads (K-1352)', async () => {
  await show('offline', sub('ACTIVE', true));
  expect(screen.getByText(t('settings.subscription.failed'))).toBeOnTheScreen();
  await press(t('subscription.tryAgain'));
  expect(screen.getByText('Renews on Oct 11, 2026')).toBeOnTheScreen();
});

test('while it is read, a sign that it is, never an empty group (K-1352)', async () => {
  mockAnswers = [];
  mockGET.mockImplementationOnce(() => new Promise(() => {}));
  await render(
    <ThemeProvider scheme="light">
      <SubscriptionSection />
    </ThemeProvider>,
  );
  expect(screen.getByLabelText(t('settings.subscription.loading'))).toBeOnTheScreen();
});

test.each(['BILLING_ISSUE', 'PAUSED'] as const)(
  '%s past its access: still something on the App Store to cancel or change — the way there, not the plans',
  async (status) => {
    await show(sub(status, false));
    expect(screen.getByRole('button', { name: t('settings.subscription.manage') })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('subscription.seePlans') })).toBeNull();
  },
);

test('back from the plans (Settings in view again): the subscription is read again — bought there, shown here', async () => {
  await show({ active: false, appUserId: ID });
  expect(screen.getByText(t('settings.subscription.none'))).toBeOnTheScreen();
  mockAnswers = [ok(sub('TRIAL', true))];
  await act(async () => mockFocus());
  expect(screen.getByText('Free trial until Oct 11, 2026')).toBeOnTheScreen();
});

test("back from Apple's page: read again — a cancellation made there shows here", async () => {
  await show(sub('ACTIVE', true), sub('CANCELLED', true));
  await press(t('settings.subscription.manage'));
  expect(screen.getByText("Cancelled. Yours until Oct 11, 2026; it won't renew.")).toBeOnTheScreen();
});

test("Apple's page that cannot be opened says so and is reported by name", async () => {
  mockStore = { ...store(), manage: jest.fn(async () => Promise.reject(Object.assign(new Error('x'), { name: 'StoreError_2' }))) };
  await show(sub('ACTIVE', true));
  await press(t('settings.subscription.manage'));
  expect(screen.getByText(t('settings.subscription.manageFailed'))).toBeOnTheScreen();
  expect(mockReport).toHaveBeenCalledWith('StoreError_2');
});

test('a restore that fails says so and is reported by name', async () => {
  mockStore = { ...store(), restore: jest.fn(async () => Promise.reject(Object.assign(new Error('x'), { name: 'StoreError_10' }))) };
  await show({ active: false, appUserId: ID });
  await press(t('subscription.restore'));
  expect(screen.getByText(t('subscription.restoreFailed'))).toBeOnTheScreen();
  expect(mockReport).toHaveBeenCalledWith('StoreError_10');
});

test('during a trial the reminder is not offered under Subscription: all the reminders are in Settings › Reminders (K-1062)', async () => {
  await show(sub('TRIAL', true));
  expect(screen.queryByRole('button', { name: t('subscription.reminder.ask') })).toBeNull();
});

test('renewing: no reminder offer', async () => {
  await show(sub('ACTIVE', true));
  expect(screen.queryByRole('button', { name: t('subscription.reminder.ask') })).toBeNull();
});

// ADR-101 #6 (K-1291): what the subscription opens is named, never only felt. The list is ADR-096's map, only what works today:
// no coach and no meal from a photo while the model is off, so neither is listed here (the paywall says the coach only when sold).
// K1 (ADR-254 #1, #3): the walk map left the product; the call ledger is what a subscription opens past the first call.
const OPENS = ['weeklyCall', 'ledger', 'charts', 'photos'].map((key) => t(`settings.subscription.opens.${key}`));

test.each([
  ['TRIAL', true],
  ['ACTIVE', true],
  ['CANCELLED', true],
] as const)('%s: "Your subscription keeps these open" and each thing it opens', async (status, active) => {
  await show(sub(status, active));
  const group = screen.getByTestId('group-subscription-opens');
  expect(within(group).getByText(t('settings.subscription.opens.titleActive'))).toBeOnTheScreen();
  for (const words of OPENS) expect(within(group).getByText(words)).toBeOnTheScreen();
  expect(within(group).queryByText(t('settings.subscription.opens.titleNone'))).toBeNull();
});

test.each([
  ['never subscribed', { active: false, appUserId: ID }],
  ['expired', sub('EXPIRED', false)],
] as const)('%s: "A subscription opens" the same list, the plans one tap away', async (_name, subscription) => {
  await show(subscription);
  const group = screen.getByTestId('group-subscription-opens');
  expect(within(group).getByText(t('settings.subscription.opens.titleNone'))).toBeOnTheScreen();
  for (const words of OPENS) expect(within(group).getByText(words)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('subscription.seePlans') })).toBeOnTheScreen();
});

test('the list never names the coach or a meal from a photo while the model is off', async () => {
  await show(sub('ACTIVE', true));
  const group = screen.getByTestId('group-subscription-opens');
  expect(within(group).queryByText(/coach|photo of a meal|from a photo/i)).toBeNull();
});

test('the subscription cannot be read: no list (nothing is claimed)', async () => {
  await show('offline');
  expect(screen.queryByTestId('group-subscription-opens')).toBeNull();
});

test('every list says that calls need the health data consent (the subscription alone does not make them)', async () => {
  await show(sub('ACTIVE', true));
  expect(within(screen.getByTestId('group-subscription-opens')).getByText(t('settings.subscription.opens.footer'))).toBeOnTheScreen();
});

test("the server's coach model on: the coach is named too", async () => {
  mockCoachOn = true;
  await show(sub('ACTIVE', true));
  expect(within(screen.getByTestId('group-subscription-opens')).getByText(t('settings.subscription.opens.coach'))).toBeOnTheScreen();
});

describe('the plan by name and price (ADR-272)', () => {
  test('the store says the plan held: its name and price under the status', async () => {
    mockStore = { ...store(), held: jest.fn(async () => ({ period: 'annual' as const, price: '$59.99' })) };
    await show(sub('ACTIVE', true));
    expect(screen.getByText(t('settings.subscription.plan.annual', { price: '$59.99' }))).toBeOnTheScreen();
    expect(mockStore.identify).toHaveBeenCalledWith(ID);
  });

  test('a trial: the plan held with its list price, and the renewal line without a price (the plan that renews can differ)', async () => {
    mockStore = { ...store(), held: jest.fn(async () => ({ period: 'monthly' as const, price: '$12.99' })) };
    await show(sub('TRIAL', true));
    expect(screen.getByText(t('settings.subscription.plan.monthly', { price: '$12.99' }))).toBeOnTheScreen();
    expect(screen.getByText(t('subscription.trialRenews', { date: 'Oct 11, 2026' }))).toBeOnTheScreen();
    expect(screen.queryByText(t('subscription.trialThen.monthly', { price: '$12.99', date: 'Oct 11, 2026' }))).toBeNull();
  });

  test('the store cannot say, or nothing on the App Store: no line, never a guess', async () => {
    mockStore = { ...store(), held: jest.fn(async () => Promise.reject(Object.assign(new Error('x'), { name: 'StoreError_10' }))) };
    await show(sub('ACTIVE', true));
    expect(screen.queryByTestId('subscription-plan')).toBeNull();
    expect(mockReport).toHaveBeenCalledWith('StoreError_10');
    mockStore = { ...store(), held: jest.fn(async () => ({ period: 'annual' as const, price: '$59.99' })) };
    await show(sub('EXPIRED', false));
    expect(mockStore.held).not.toHaveBeenCalled();
  });
});
