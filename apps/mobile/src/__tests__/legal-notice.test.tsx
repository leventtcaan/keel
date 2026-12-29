/**
 * The one line on Today after the Terms of Use or the Privacy Policy changed in a way that matters (K-1591; the promise is in
 * docs/yasal/site/terms.md › Changes): once for each version of the texts, on this phone; never for an account made with this
 * version, whose sign-in shows the texts as they are now.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { t } from '@/copy';
import { LegalNoticeLine } from '@/legal/LegalNoticeLine';
import { createLegalNotice } from '@/legal/notice';
import { legalParams } from '@/legal/params';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
let mockServices: { legalNotice: Awaited<ReturnType<typeof createLegalNotice>>; report: jest.Mock };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

const phone = (kept: Record<string, string> = {}) => {
  const items = new Map(Object.entries(kept));
  return {
    items,
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => void items.set(key, value),
    removeItemAsync: async (key: string) => void items.delete(key),
  };
};
const terms = process.env.EXPO_PUBLIC_TERMS_URL ?? '';
const privacy = process.env.EXPO_PUBLIC_PRIVACY_URL ?? '';
beforeEach(() => {
  mockPush.mockClear();
  process.env.EXPO_PUBLIC_TERMS_URL = 'https://example.test/terms';
  process.env.EXPO_PUBLIC_PRIVACY_URL = 'https://example.test/privacy';
});
afterAll(() => {
  Object.assign(process.env, { EXPO_PUBLIC_TERMS_URL: terms, EXPO_PUBLIC_PRIVACY_URL: privacy });
});

async function show(kv = phone(), version = 1) {
  mockServices = { legalNotice: await createLegalNotice({ kv, version }), report: jest.fn() };
  await render(
    <ThemeProvider scheme="light">
      <LegalNoticeLine />
    </ThemeProvider>,
  );
  return kv;
}

describe('what the phone keeps', () => {
  test('a phone that never kept a version (an update from 1.0.4) has one to say; settled, no more, after a restart too', async () => {
    const kv = phone();
    const notice = await createLegalNotice({ kv, version: 1 });
    expect(notice.waits()).toBe(true);
    await notice.settle();
    expect(notice.waits()).toBe(false);
    expect((await createLegalNotice({ kv, version: 1 })).waits()).toBe(false);
  });

  test('the next version of the texts is said again, once', async () => {
    const kv = phone();
    await (await createLegalNotice({ kv, version: 1 })).settle();
    const next = await createLegalNotice({ kv, version: 2 });
    expect(next.waits()).toBe(true);
    await next.settle();
    expect((await createLegalNotice({ kv, version: 2 })).waits()).toBe(false);
  });

  test('forgotten at sign-out: the next account on the phone is told', async () => {
    const kv = phone();
    const notice = await createLegalNotice({ kv, version: 1 });
    await notice.settle();
    await notice.forget();
    expect(notice.waits()).toBe(true);
    expect(kv.items.size).toBe(0);
  });

  test('the version is a whole number from the parameters', () => {
    expect(Number.isInteger(legalParams.textVersion)).toBe(true);
    expect(legalParams.textVersion).toBeGreaterThan(0);
  });
});

describe('the line', () => {
  test('says what changed, as one link a screen reader names, and a close button of its own', async () => {
    await show();
    expect(screen.getByText('We updated our Terms and Privacy Policy.')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'We updated our Terms and Privacy Policy.' })).toBeOnTheScreen();
    const close = screen.getByRole('button', { name: t('legalNotice.close') });
    expect(StyleSheet.flatten(close.props.style)).toMatchObject({ width: tokens.size.touch, height: tokens.size.touch });
  });

  test('closed: gone at once, and for this version', async () => {
    const kv = await show();
    await fireEvent.press(screen.getByRole('button', { name: t('legalNotice.close') }));
    expect(screen.queryByTestId('legal-notice')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    expect((await createLegalNotice({ kv, version: 1 })).waits()).toBe(false);
  });

  test('pressed: opens the page with both texts, and is not said again', async () => {
    const kv = await show();
    await fireEvent.press(screen.getByRole('link'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-section', params: { section: 'about' } });
    expect(screen.queryByTestId('legal-notice')).toBeNull();
    expect((await createLegalNotice({ kv, version: 1 })).waits()).toBe(false);
  });

  test('a phone that cannot keep it: closed for now, the failure reported by name', async () => {
    const kv = phone();
    kv.setItemAsync = async () => {
      throw new RangeError('disk full');
    };
    await show(kv);
    await fireEvent.press(screen.getByRole('button', { name: t('legalNotice.close') }));
    expect(screen.queryByTestId('legal-notice')).toBeNull();
    expect(mockServices.report).toHaveBeenCalledWith({ name: 'RangeError' });
  });

  test('nothing to say: this version was seen, or the build has no address for the texts', async () => {
    await show(phone({ 'legal.seenVersion': '1' }));
    expect(screen.queryByTestId('legal-notice')).toBeNull();
    await screen.unmount();
    process.env.EXPO_PUBLIC_PRIVACY_URL = '';
    await show();
    expect(screen.queryByTestId('legal-notice')).toBeNull();
  });
});
