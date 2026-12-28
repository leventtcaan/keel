/**
 * The one offer after the plan (K-1588, ADR-286 #2): shown once, closed from its first moment, with what stays free written on it and
 * every price and date the store's. The paywall's own behaviour (buying, restoring, the terms) is paywall-screen.test.tsx.
 */
import { mockApi, mockKept, mockOk, mockProfile, mockPurchases, mockState, open, press, settle } from './support/onboardingFlow';

import { act, cleanup, screen } from 'expo-router/testing-library';

import { t } from '@/copy';
import { type Draft, emptyDraft, withoutHealth } from '@/onboarding/draft';
import type { Plan } from '@/subscription/store';
import { dayWords } from '@/subscription/words';

jest.mock('@/subscription/links', () => ({
  ...jest.requireActual('@/subscription/links'),
  configuredLegalLinks: () => [
    { key: 'subscription.terms', url: 'https://example.test/terms' },
    { key: 'subscription.privacy', url: 'https://example.test/privacy' },
  ],
}));

jest.setTimeout(30_000);

const PLANS: Plan[] = [
  { id: 'annual', period: 'annual', price: '$59.99', amount: 59.99, currency: 'USD', pricePerMonth: '$5.00', trial: { count: 2, unit: 'week' } },
  { id: 'monthly', period: 'monthly', price: '$12.99', amount: 12.99, currency: 'USD', pricePerMonth: null, trial: null },
];
const ANSWERED: Draft = {
  ...emptyDraft,
  planFirst: true, adult: true, goal: 'LOSE_FAT', experience: 'Y1_3', programChoice: 'BUILD_ONE_FOR_ME', equipment: 'FULL_GYM',
  trainingDays: ['MONDAY', 'THURSDAY'], healthConsent: 'granted', height: { cm: '180', feet: '', inches: '' }, birthYear: '1998', sex: 'MALE',
  activityLevel: 'ACTIVE', weight: '84', ids: { weighIn: 'weigh-1', waist: 'waist-1' },
};

const read = mockApi.GET.getMockImplementation()!;
beforeEach(() => {
  mockKept.draft = ANSWERED;
  mockState.onboarding = 'needed';
  mockPurchases.plans.mockReset().mockResolvedValue(PLANS);
  mockPurchases.buy.mockClear();
  mockApi.GET.mockImplementation(async (path: string) => (path === '/v1/subscription' ? mockOk({ active: false, appUserId: 'u' }) : read(path)));
});
afterAll(() => mockApi.GET.mockImplementation(read));

test('after the plan is saved the offer opens: what is free, the store\'s price, and the trial\'s last day', async () => {
  const router = await open('/');
  expect(router.getPathname()).toBe('/onboarding/offer');
  expect(mockProfile.store).toHaveBeenCalledTimes(1);
  expect(mockProfile.finish).not.toHaveBeenCalled();
  for (const key of ['free.log', 'free.weights', 'free.food', 'pro.weekly', 'pro.charts']) expect(screen.getByText(t(`onboarding.first.offer.${key}`))).toBeOnTheScreen();
  expect(screen.getAllByText('$59.99').length).toBeGreaterThan(0);
  const charge = new Date();
  charge.setDate(charge.getDate() + 14);
  expect(screen.getByText(t('onboarding.first.offer.ends', { date: dayWords(charge) }))).toBeOnTheScreen();
});

test('the X is there while the plans still load, and closes it', async () => {
  let answer = (_: Plan[]) => {};
  mockPurchases.plans.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
  const router = await open('/');
  expect(screen.getByText(t('subscription.loading'))).toBeOnTheScreen();
  await press(t('subscription.close'));
  expect(mockProfile.finish).toHaveBeenCalledTimes(1);
  expect(router.getPathname()).toBe('/');
  await act(async () => answer(PLANS));
  await settle();
  expect(router.getPathname()).toBe('/');
  expect(mockProfile.finish).toHaveBeenCalledTimes(1);
});

test('"Continue free" goes on, and nothing is bought', async () => {
  const router = await open('/');
  await press(t('onboarding.first.offer.later'));
  expect(router.getPathname()).toBe('/');
  expect(mockPurchases.buy).not.toHaveBeenCalled();
});

test('seen once: the app closed on it opens on the tabs, not on the offer again', async () => {
  await open('/');
  expect(mockKept.draft?.offered).toBe(true);
  await cleanup();
  mockState.onboarding = 'resume';
  const router = await open('/');
  expect(router.getPathname()).toBe('/');
});

test.each([
  ['the store has no plans to show', () => void mockPurchases.plans.mockResolvedValue([])],
  ['the store fails', () => void mockPurchases.plans.mockRejectedValue(new Error('x'))],
  ['already subscribed', () => void mockApi.GET.mockImplementation(async (path: string) => (path === '/v1/subscription' ? mockOk({ active: true, appUserId: 'u' }) : read(path)))],
])('%s: straight on to the tabs', async (_, arrange) => {
  arrange();
  const router = await open('/');
  expect(router.getPathname()).toBe('/');
});

test('without the health data consent there is no weekly update to sell: no offer', async () => {
  mockKept.draft = { ...ANSWERED, ...withoutHealth, healthConsent: 'declined' };
  const router = await open('/');
  expect(router.getPathname()).toBe('/');
  expect(mockPurchases.plans).not.toHaveBeenCalled();
});

test('nothing it says is a photo food log, a lack of ads, or a word the app no longer uses', async () => {
  await open('/');
  const seen = JSON.stringify(screen.toJSON()).replaceAll(t('app.name'), '');
  expect(seen).not.toMatch(/photo|\bads?\b|ad-free|\bcalls?\b|check-in|ledger|\bfloor\b|\bsignals?\b/i);
});

test('a link to the offer before anything is saved: the answers are saved first', async () => {
  const router = await open('/onboarding/offer');
  expect(mockProfile.store).toHaveBeenCalledTimes(1);
  expect(router.getPathname()).toBe('/onboarding/offer');
});
