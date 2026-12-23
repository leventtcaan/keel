/**
 * The one ad, under a finished workout (K-1554, ADR-283; where it sits: workout-end-ad-place.test.tsx): only for a person without a subscription, never while a workout is open, labelled,
 * non-personalised, with nothing of the app's data in the request; anything unknown is no ad.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';
import { View } from 'react-native';

import type { AdDoor } from '@/ads/adDoor';
import { WorkoutEndAd } from '@/ads/WorkoutEndAd';
import { t } from '@/copy';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));
let mockAnswer: () => Promise<unknown>;
let mockRecords: LocalRecord[] = [];
const mockGet = jest.fn((..._: unknown[]) => mockAnswer());
const mockServices = { api: { GET: mockGet }, workoutRecords: async () => mockRecords, report: jest.fn() };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

const subscription = (value: object) => async () => ({ data: { appUserId: 'u', ...value }, response: { status: 200 } });
const FREE = subscription({ active: false });

type BannerProps = { unitId: string; onAdLoaded?: () => void };
const shown = jest.fn((_: BannerProps) => {});
const Banner = (props: BannerProps) => {
  shown(props);
  return <View testID="banner" {...({ onAdLoaded: props.onAdLoaded } as object)} />;
};
const door = (over: Partial<AdDoor> = {}) =>
  ({
    open: () => true,
    prepare: jest.fn(async () => ({ banner: { Banner, unitId: 'unit' }, choices: false })),
    choose: jest.fn(async () => ({ banner: null, choices: true })),
    ...over,
  }) as AdDoor;

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswer = FREE;
  mockRecords = [];
});

async function show(ads: AdDoor) {
  await render(
    <ThemeProvider>
      <WorkoutEndAd ads={ads} />
    </ThemeProvider>,
  );
  await act(async () => {});
  const slot = screen.queryByTestId('workout-end-ad');
  if (slot !== null) await fireEvent(slot, 'layout', { nativeEvent: { layout: { width: 327.5, height: 0, x: 0, y: 0 } } });
}

test('the door is closed (no ids): nothing is drawn and nothing is asked, not even the subscription', async () => {
  const ads = door({ open: () => false });
  await show(ads);
  expect(screen.queryByTestId('workout-end-ad')).toBeNull();
  expect(mockGet).not.toHaveBeenCalled();
  expect(ads.prepare).not.toHaveBeenCalled();
});

test('no subscription: one banner, sized to its column, labelled once it has loaded', async () => {
  await show(door());
  expect(screen.getByTestId('banner')).toBeOnTheScreen();
  expect(screen.queryByText(t('ads.label'))).toBeNull(); // no label over an empty place
  await act(async () => shown.mock.calls.at(-1)?.[0].onAdLoaded?.());
  expect(screen.getByText(t('ads.label'))).toBeOnTheScreen();
});

test('App Review 2.5.18: what the ad may be picked by is said beside it, and it can be reported', async () => {
  await show(door());
  expect(screen.queryByRole('button', { name: t('ads.report') })).toBeNull(); // nothing to report yet
  await act(async () => shown.mock.calls.at(-1)?.[0].onAdLoaded?.());
  expect(screen.getByText(t('ads.about'))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: t('ads.report') }));
  expect(mockPush).toHaveBeenCalledWith('/feedback');
});

test('the request is non-personalised and carries nothing else: no keywords, no address, no data of the person', async () => {
  await show(door());
  const { onAdLoaded, ...sent } = shown.mock.calls.at(-1)?.[0] as BannerProps;
  expect(onAdLoaded).toBeDefined();
  expect(sent).toEqual({ unitId: 'unit', size: 'INLINE_ADAPTIVE_BANNER', width: 327, maxHeight: 250, requestOptions: { requestNonPersonalizedAdsOnly: true } });
});

describe('no ad, and Google is not asked anything', () => {
  test.each([
    ['a subscription', subscription({ active: true, status: 'ACTIVE' })],
    ['a trial', subscription({ active: true, status: 'TRIAL' })],
    ['cancelled, still paid for', subscription({ active: true, status: 'CANCELLED' })],
    ['a payment the store is retrying', subscription({ active: false, status: 'BILLING_ISSUE' })],
    ['a paused subscription', subscription({ active: false, status: 'PAUSED' })],
    ['offline', async () => Promise.reject(new TypeError('Network request failed'))],
    ['a server error', async () => ({ error: {}, response: { status: 500 } })],
  ])('%s', async (_, answer) => {
    mockAnswer = answer;
    const ads = door();
    await show(ads);
    expect(screen.queryByTestId('workout-end-ad')).toBeNull();
    expect(ads.prepare).not.toHaveBeenCalled();
  });

  test('a workout is open on this phone (its finish was refused)', async () => {
    mockRecords = [{ kind: 'workout', clientId: 'w2', seq: 1, status: 'pending', body: { startedAt: new Date().toISOString() } } as unknown as LocalRecord];
    const ads = door();
    await show(ads);
    expect(ads.prepare).not.toHaveBeenCalled();
  });
});

test('a subscription that ended is a person without one', async () => {
  mockAnswer = subscription({ active: false, status: 'EXPIRED' });
  await show(door());
  expect(screen.getByTestId('banner')).toBeOnTheScreen();
});

test('consent could not be read: nothing drawn, said by name only', async () => {
  await show(door({ prepare: async () => Promise.reject(Object.assign(new Error('secret words'), { name: 'E' })) }));
  expect(screen.queryByTestId('workout-end-ad')).toBeNull();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'AdUnavailable' });
});

test('where the law asks for it, the choice can be changed here; taken back, the ad goes and the way back stays', async () => {
  const ads = door({ prepare: async () => ({ banner: { Banner, unitId: 'unit' } as never, choices: true }) });
  await show(ads);
  await fireEvent.press(screen.getByRole('button', { name: t('ads.choices') }));
  await act(async () => {});
  expect(ads.choose).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('banner')).toBeNull();
  expect(screen.getByRole('button', { name: t('ads.choices') })).toBeOnTheScreen();
});

test('one placement: only the screen after a finished workout draws it, and only src/ads knows the SDK', () => {
  const root = path.resolve(__dirname, '..');
  const files = (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.startsWith('__tests__'));
  const naming = (what: RegExp) => files.filter((f) => what.test(fs.readFileSync(path.join(root, f), 'utf8'))).sort();
  expect(naming(/<WorkoutEndAd\b/)).toEqual([path.join('app', 'workout-end.tsx')]);
  expect(naming(/react-native-google-mobile-ads/)).toEqual([path.join('ads', 'adDoor.ts')]);
  // Never full screen and never a reward: the SDK's other formats are not named anywhere.
  expect(naming(/InterstitialAd|RewardedAd|RewardedInterstitial|AppOpenAd|requestTrackingAuthorization/)).toEqual([]);
});
