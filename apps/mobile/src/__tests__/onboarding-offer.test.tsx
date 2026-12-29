/**
 * The one offer after the plan (K-1588, ADR-286 #2): shown once, closed from its first moment, with what stays free written on it and
 * every price and date the store's. The paywall's own behaviour (buying, restoring, the terms) is paywall-screen.test.tsx.
 */
import { mockApi, mockKept, mockOk, mockProfile, mockPurchases, mockReport, mockState, open, press, settle } from './support/onboardingFlow';

import { act, cleanup, screen, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { t } from '@/copy';
import { type Draft, emptyDraft, withoutHealth } from '@/onboarding/draft';
import { progressParams } from '@/progress/params';
import type { Plan } from '@/subscription/store';
import { dayWords } from '@/subscription/words';

jest.mock('@/subscription/links', () => ({
  ...jest.requireActual('@/subscription/links'),
  configuredLegalLinks: () => [
    { key: 'subscription.terms', url: 'https://example.test/terms' },
    { key: 'subscription.privacy', url: 'https://example.test/privacy' },
  ],
}));

const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ ...jest.requireActual('@/telemetry/track'), track: (...event: unknown[]) => mockTrack(...event) }));
const views = () => mockTrack.mock.calls.filter(([name]) => name === 'PAYWALL_VIEWED');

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
  mockTrack.mockClear();
  mockReport.mockClear();
  mockApi.GET.mockImplementation(async (path: string) => (path === '/v1/subscription' ? mockOk({ active: false, appUserId: 'u' }) : read(path)));
});
afterAll(() => mockApi.GET.mockImplementation(read));

test('after the plan is saved the offer opens: what is free, the store\'s price, and the trial\'s last day', async () => {
  const router = await open('/');
  expect(router.getPathname()).toBe('/onboarding/offer');
  expect(mockProfile.store).toHaveBeenCalledTimes(1);
  expect(mockProfile.finish).not.toHaveBeenCalled();
  // What a subscription adds comes right after what is free, then both prices in the first view, then the dates.
  const order = JSON.stringify(screen.toJSON());
  const at = (words: string) => order.indexOf(words);
  expect(at(t('onboarding.first.offer.free.food'))).toBeLessThan(at(t('onboarding.first.offer.proTitle')));
  expect(at(t('onboarding.first.offer.pro.charts'))).toBeLessThan(at('$59.99'));
  expect(at('$12.99')).toBeLessThan(at(t('subscription.timeline.label')));
  for (const key of ['free.log', 'free.weights', 'free.food', 'pro.weekly', 'pro.charts']) expect(screen.getByText(t(`onboarding.first.offer.${key}`))).toBeOnTheScreen();
  expect(screen.getAllByText('$59.99').length).toBeGreaterThan(0);
  expect(views()).toEqual([['PAYWALL_VIEWED', { source: 'OTHER' }]]);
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
  expect(views()).toEqual([]); // counted only once the plans opened (contract, PAYWALL_VIEWED)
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

test.each<[string, string | null, () => void]>([
  ['the store has no plans to show', 'OfferSkipped_failed', () => void mockPurchases.plans.mockResolvedValue([])],
  ['the store fails', 'OfferSkipped_failed', () => void mockPurchases.plans.mockRejectedValue(new Error('x'))],
  ['purchases are not in the build', 'OfferSkipped_unavailable', () => { mockPurchases.available = false; }],
  ['already subscribed', null, () => void mockApi.GET.mockImplementation(async (path: string) => (path === '/v1/subscription' ? mockOk({ active: true, appUserId: 'u' }) : read(path)))],
])('%s: straight on to the tabs, said to the developer unless there was nothing to sell', async (_, name, arrange) => {
  arrange();
  const router = await open('/');
  mockPurchases.available = true;
  expect(router.getPathname()).toBe('/');
  expect(views()).toEqual([]);
  const said = mockReport.mock.calls.map(([error]) => error.name).filter((n) => n.startsWith('OfferSkipped'));
  expect(said).toEqual(name === null ? [] : [name]);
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

test('it sells no chart that is free: a year of weight is, longer strength charts and the whole weight history are not', () => {
  const free = (ranges: readonly { key: string; free: boolean }[]) => ranges.filter((range) => range.free).map((range) => range.key);
  expect(free(progressParams.weightRanges)).toContain('year');
  expect(free(progressParams.weightRanges)).not.toContain('all');
  expect(free(progressParams.strengthRanges)).toEqual(['months']);
  for (const key of ['pro.charts', 'active']) expect(t(`onboarding.first.offer.${key}` as 'onboarding.first.offer.active')).not.toMatch(/year/i);
});

test('a link to the offer before anything is saved: the answers are saved first', async () => {
  const router = await open('/onboarding/offer');
  expect(mockProfile.store).toHaveBeenCalledTimes(1);
  expect(router.getPathname()).toBe('/onboarding/offer');
});

/** The offer at a text size: jest's own is 2, the usual one is 1. */
const openAt = async (fontScale: number) => {
  const sizes = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  await open('/');
  sizes.mockRestore();
  return { dock: within(screen.getByTestId('paywall-dock')), page: within(screen.getByTestId('paywall-scroll')) };
};
const LINKS = ['subscription.restore', 'subscription.terms', 'subscription.privacy'] as const;

test('large text: restoring and the legal links end the page, so the bottom leaves room for the plans', async () => {
  const { dock, page } = await openAt(2);
  for (const key of LINKS) {
    expect(page.getByRole('button', { name: t(key) })).toBeOnTheScreen();
    expect(dock.queryByRole('button', { name: t(key) })).toBeNull();
  }
  // What it costs and both ways on stay in sight.
  expect(dock.getByText('$59.99', { exact: false })).toBeOnTheScreen();
  expect(dock.getByRole('button', { name: t('onboarding.first.offer.later') })).toBeOnTheScreen();
});

test('the usual text size: restoring and the legal links stay at the bottom', async () => {
  const { dock, page } = await openAt(1);
  for (const key of LINKS) {
    expect(dock.getByRole('button', { name: t(key) })).toBeOnTheScreen();
    expect(page.queryByRole('button', { name: t(key) })).toBeNull();
  }
});
