/**
 * Settings › About › Ad choices (K-1554, ADR-283): the answer to Google's consent form, changed as easily as it was given. Only for
 * whoever has answered; anyone else, and every build with ads off, sees no row and Google is asked nothing.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { AdDoor } from '@/ads/adDoor';
import { t } from '@/copy';
import { AdChoicesRow } from '@/settings/AdChoicesRow';
import { ThemeProvider } from '@/theme/theme';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));
const mockServices = { report: jest.fn() };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

const door = (over: Partial<AdDoor> = {}) =>
  ({ open: () => true, prepare: jest.fn(async () => null), answer: jest.fn(async () => 'yes' as const), change: jest.fn(async () => {}), ...over }) as AdDoor;

async function show(ads?: AdDoor) {
  await render(
    <ThemeProvider>
      <AdChoicesRow ads={ads} />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const row = () => screen.queryByRole('button', { name: t('ads.choices') });

test.each(['yes', 'no'] as const)("answered %s before: the row opens Google's form again, and says what a no does", async (answer) => {
  const ads = door({ answer: async () => answer });
  await show(ads);
  expect(screen.getByText(t('ads.choicesNote'))).toBeOnTheScreen();
  expect(ads.change).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: t('ads.choices') }));
  expect(ads.change).toHaveBeenCalledTimes(1);
  expect(ads.prepare).not.toHaveBeenCalled();
});

test.each([
  ['never asked', door({ answer: async () => 'none' })],
  ['cannot be read', door({ answer: async () => Promise.reject(new Error('native')) })],
  ['as shipped, ads off', undefined],
])('%s: no row', async (_, ads) => {
  await show(ads);
  expect(row()).toBeNull();
  expect(screen.queryByTestId('group-ads')).toBeNull();
});

test('the row knows whether its screen is still there, for a form that comes late', async () => {
  let here = () => false;
  await show(door({ change: async (still) => void (here = still) }));
  await fireEvent.press(screen.getByRole('button', { name: t('ads.choices') }));
  expect(here()).toBe(true);
  await screen.unmount();
  expect(here()).toBe(false);
});

test('the form did not open: said, and reported by name only', async () => {
  await show(door({ change: async () => Promise.reject(Object.assign(new Error('secret words'), { name: 'E' })) }));
  await fireEvent.press(screen.getByRole('button', { name: t('ads.choices') }));
  expect(await screen.findByText(t('ads.choicesFailed'))).toBeOnTheScreen();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'E' });
});
