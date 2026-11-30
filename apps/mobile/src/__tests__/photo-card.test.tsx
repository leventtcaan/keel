/**
 * The photos card on Progress (K-614): when the next photo is due — a window that opens and stays open, never "missed"
 * (U7, H1 §2.5) — how many photo days are on the phone, and a way to delete them all (onboarding: "Delete them here and
 * they're gone"). The reminder is this card: no fourth notification (ADR-036). Nothing here touches the network.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, type AlertButton, StyleSheet } from 'react-native';

import { t } from '@/copy';
import type { PhotoCheck } from '@/photos/library';
import { PhotoCard } from '@/photos/PhotoCard';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';

let mockChecks: PhotoCheck[] = [];
const mockServices = {
  photos: {
    checks: jest.fn(async () => mockChecks),
    forget: jest.fn(async () => {
      mockChecks = [];
    }),
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const mockPush = jest.fn();
let mockFocus: (() => void) | null = null;
jest.mock('expo-router', () => ({
  router: { push: (to: unknown) => mockPush(to) },
  // Read on focus: back from taking photos, the card shows them (K-601).
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    mockFocus = effect;
    React.useEffect(effect, [effect]);
  },
}));

// The question is the system's alert (ADR-087 #1, K-1057), not a block in the card: the tap on a button of the alert stands in for the user's.
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const lastAlert = () => {
  const [title, message, buttons] = alert.mock.calls[alert.mock.calls.length - 1] as [string, string, AlertButton[]];
  return { title, message, buttons };
};
const tapAlert = async (style: 'cancel' | 'destructive') => act(async () => lastAlert().buttons.find((b) => b.style === style)!.onPress?.());

const fetchSpy = jest.fn();
beforeEach(() => {
  jest.clearAllMocks();
  mockChecks = [];
  global.fetch = fetchSpy;
});
afterEach(() => expect(fetchSpy).not.toHaveBeenCalled());

const TODAY = '2026-10-07';
const check = (takenOn: string): PhotoCheck => ({ takenOn, photos: { front: `file:///docs/${takenOn}-front.jpg` } });

async function show(flowWeek: number | 'over' | null) {
  await render(
    <ThemeProvider scheme="light">
      <PhotoCard today={TODAY} flowWeek={flowWeek} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

test('no photo yet, before week 4: when it is due', async () => {
  await show(2);
  expect(screen.getByText(t('photos.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('photos.first', { week: 4 }))).toBeOnTheScreen();
  expect(screen.queryByText(t('photos.delete'))).toBeNull();
});

// ADR-160 #3: "First photo: week 4." beside "Take photos" said wait and now at once. The button comes with the window (H1 §2.5).
test.each([
  ['before week 4', 2, [] as PhotoCheck[]],
  ['after a photo, before the next window', 'over' as const, [check('2026-09-20')]],
])('the window not open yet (%s): the card says when, with no Take photos', async (_, flowWeek, checks) => {
  mockChecks = checks;
  await show(flowWeek);
  expect(screen.getByTestId('photo-card')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('photos.take') })).toBeNull();
});

test.each([
  ['due', 'over' as const, [] as PhotoCheck[]],
  ['offered any time', null, [] as PhotoCheck[]],
  ['open since a day', 'over' as const, [check('2026-08-01')]],
])('the window %s: Take photos is there', async (_, flowWeek, checks) => {
  mockChecks = checks;
  await show(flowWeek);
  expect(screen.getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
});

test('no photo yet, week 4 reached or the first weeks over: due', async () => {
  await show('over');
  expect(screen.getByText(t('photos.firstDue'))).toBeOnTheScreen();
});

test('no photo yet, the week unknown: offered, not called due', async () => {
  await show(null);
  expect(screen.getByText(t('photos.anytime'))).toBeOnTheScreen();
});

test('after a photo: the day the window opens, then open since that day', async () => {
  mockChecks = [check('2026-08-01'), check('2026-09-20')];
  await show('over');
  expect(screen.getByText(t('photos.next', { date: 'Oct 18' }))).toBeOnTheScreen();
  expect(screen.getByText(t('photos.count.other', { count: 2 }))).toBeOnTheScreen();
});

test('the window open: since when, never how late', async () => {
  mockChecks = [check('2026-08-01')];
  await show('over');
  expect(screen.getByText(t('photos.open', { date: 'Aug 29' }))).toBeOnTheScreen();
  expect(screen.getByText(t('photos.count.one', { count: 1 }))).toBeOnTheScreen();
});

test('delete all: asked first in a system alert, then every photo gone from the phone', async () => {
  mockChecks = [check('2026-09-20')];
  await show('over');
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  expect(mockServices.photos.forget).not.toHaveBeenCalled();
  expect(lastAlert().title).toBe(t('photos.deleteTitle'));
  expect(lastAlert().message).toBe(t('photos.deleteBody'));
  expect(lastAlert().buttons.map((b) => [b.text, b.style])).toEqual([
    [t('photos.deleteKeep'), 'cancel'],
    [t('photos.deleteConfirm'), 'destructive'],
  ]);
  // Nothing inline: no second button in the card for the tab bar to cover.
  expect(screen.queryByText(t('photos.deleteBody'))).toBeNull();
  expect(screen.queryByRole('button', { name: t('photos.deleteConfirm') })).toBeNull();
  await tapAlert('destructive');
  expect(mockServices.photos.forget).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(t('photos.count.one', { count: 1 }))).toBeNull();
  expect(screen.getByText(t('photos.firstDue'))).toBeOnTheScreen();
});

test('"Keep them" keeps them', async () => {
  mockChecks = [check('2026-09-20')];
  await show('over');
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('cancel');
  expect(mockServices.photos.forget).not.toHaveBeenCalled();
  expect(screen.getByText(t('photos.count.one', { count: 1 }))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('photos.delete') })).toBeOnTheScreen();
});

test('a delete that fails says so and is reported by name', async () => {
  mockChecks = [check('2026-09-20')];
  mockServices.photos.forget.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show('over');
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.getByText(t('photos.deleteFailed'))).toBeOnTheScreen();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'FileSystemError' });
});

test('a retry that works clears the failure', async () => {
  mockChecks = [check('2026-09-20')];
  mockServices.photos.forget.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show('over');
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.getByText(t('photos.deleteFailed'))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.queryByText(t('photos.deleteFailed'))).toBeNull();
});

test('a folder that cannot be read: reported by name, no card rather than a wrong one', async () => {
  mockServices.photos.checks.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show('over');
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'FileSystemError' });
  expect(screen.queryByTestId('photo-card')).toBeNull();
});

test('"Take photos" opens the guided capture (K-601); coming back, the card reads the folder again', async () => {
  await show('over');
  await fireEvent.press(screen.getByRole('button', { name: t('photos.take') }));
  expect(mockPush).toHaveBeenCalledWith('/photo-capture');
  mockChecks = [check('2026-10-07')];
  await act(async () => mockFocus?.());
  expect(screen.getByText(t('photos.next', { date: 'Nov 4' }))).toBeOnTheScreen();
});

test('two photo days or more: "Compare" opens the comparison (K-602); one day, no way to it', async () => {
  mockChecks = [check('2026-09-20')];
  await show('over');
  expect(screen.queryByRole('button', { name: t('photos.compare') })).toBeNull();
  mockChecks = [check('2026-08-20'), check('2026-09-20')];
  await act(async () => mockFocus?.());
  await fireEvent.press(screen.getByRole('button', { name: t('photos.compare') }));
  expect(mockPush).toHaveBeenCalledWith('/compare');
});

test('two days, but in different poses: no comparison to offer, so no way to it', async () => {
  mockChecks = [
    { takenOn: '2026-08-20', photos: { front: 'file:///docs/2026-08-20-front.jpg' } },
    { takenOn: '2026-09-20', photos: { side: 'file:///docs/2026-09-20-side.jpg' } },
  ];
  await show('over');
  expect(screen.queryByRole('button', { name: t('photos.compare') })).toBeNull();
});

// K-1246 (ADR-094 Ek 3 #2): one row near the top of Progress; its ground says whether a photo is asked for now.
describe('one row (ADR-094 Ek 3 #2)', () => {
  const ground = () => StyleSheet.flatten(screen.getByTestId('photo-card').props.style).backgroundColor;

  test.each([
    ['due', 'over' as const, [] as PhotoCheck[]],
    ['offered any time', null, [] as PhotoCheck[]],
    ['open since a day', 'over' as const, [check('2026-08-01')]],
  ])('the window %s: on the suggested action ground', async (_, flowWeek, checks) => {
    mockChecks = checks;
    await show(flowWeek);
    expect(ground()).toBe(palettes.light.tintSuggest);
  });

  test.each([
    ['before week 4', 2, [] as PhotoCheck[]],
    ['not open yet', 'over' as const, [check('2026-09-20')]],
  ])('the window %s: on the quiet ground', async (_, flowWeek, checks) => {
    mockChecks = checks;
    await show(flowWeek);
    expect(ground()).toBe(palettes.light.tintDay);
  });

  test('the title in the serif, the sentence and a small Take photos on the same row', async () => {
    await show('over');
    expect(StyleSheet.flatten(screen.getByText(t('photos.title')).props.style).fontFamily).toBe(tokens.face.display.fontFamily);
    const row = screen.getByTestId('photo-row');
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    expect(within(row).getByText(t('photos.firstDue'))).toBeOnTheScreen();
    expect(within(row).getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
  });
});
