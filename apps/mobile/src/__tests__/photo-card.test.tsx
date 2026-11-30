/**
 * The photos card on Progress (K-614, ADR-220): the starting photo offered from the first day, then when the next photo is due —
 * a window that opens the person's gap after the last and stays open, never "missed" (U7, H1 §2.5) — the gap a tap away from its
 * page, how many photo days are on the phone, and a way to delete them all (onboarding: "Delete them here and they're gone"). The
 * day of the last photo is kept for the photo morning; nothing here touches the network.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Alert, type AlertButton, StyleSheet } from 'react-native';

import { t } from '@/copy';
import type { PhotoCheck } from '@/photos/library';
import { PhotoCard } from '@/photos/PhotoCard';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';

let mockChecks: PhotoCheck[] = [];
let mockSettings: { enabled: boolean; cue: string; photoWeeks?: number } = { enabled: false, cue: '' };
const mockServices = {
  photos: {
    checks: jest.fn(async () => mockChecks),
    forget: jest.fn(async () => {
      mockChecks = [];
    }),
  },
  reminders: {
    current: () => mockSettings,
    subscribe: () => () => {},
    keepPhotoLast: jest.fn(async (_day: string | null) => {}),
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
  mockSettings = { enabled: false, cue: '' };
  global.fetch = fetchSpy;
});
afterEach(() => expect(fetchSpy).not.toHaveBeenCalled());

const TODAY = '2026-10-07';
const check = (takenOn: string): PhotoCheck => ({ takenOn, photos: { front: `file:///docs/${takenOn}-front.jpg` } });

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <PhotoCard today={TODAY} />
    </ThemeProvider>,
  );
  await act(async () => {});
}

// ADR-220 #1: the first photo is the starting point, offered from the first day, never put off to a week.
test('no photo yet: the starting photo is offered now, with Take photos', async () => {
  await show();
  expect(screen.getByText(t('photos.title'))).toBeOnTheScreen();
  expect(screen.getByText(t('photos.start'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
  expect(screen.queryByText(t('photos.delete'))).toBeNull();
});

// ADR-160 #3: a card that says wait has no button that says now. The button comes with the window (H1 §2.5).
test('after a photo, before the next window: the card says when, with no Take photos', async () => {
  mockChecks = [check('2026-09-20')];
  await show();
  expect(screen.getByTestId('photo-card')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: t('photos.take') })).toBeNull();
});

test.each([
  ['the starting photo', [] as PhotoCheck[]],
  ['open since a day', [check('2026-08-01')]],
])('the window %s: Take photos is there', async (_, checks) => {
  mockChecks = checks;
  await show();
  expect(screen.getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
});

test('after a photo: the day the window opens, then open since that day', async () => {
  mockChecks = [check('2026-08-01'), check('2026-09-20')];
  await show();
  expect(screen.getByText(t('photos.next', { date: 'Oct 18' }))).toBeOnTheScreen();
  expect(screen.getByText(t('photos.count.other', { count: 2 }))).toBeOnTheScreen();
});

test('the window open: since when, never how late, with the same spot and light (ADR-220 #4)', async () => {
  mockChecks = [check('2026-08-01')];
  await show();
  expect(screen.getByText(`${t('photos.open', { date: 'Aug 29' })} ${t('photos.guide')}`)).toBeOnTheScreen();
  expect(screen.getByText(t('photos.count.one', { count: 1 }))).toBeOnTheScreen();
});

describe("the person's gap (ADR-220 #2)", () => {
  test('two weeks chosen: the next window opens two weeks after the last photo', async () => {
    mockSettings = { enabled: false, cue: '', photoWeeks: 2 };
    mockChecks = [check('2026-09-30')];
    await show();
    expect(screen.getByText(t('photos.next', { date: 'Oct 14' }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('photos.every', { weeks: 2 }) })).toBeOnTheScreen();
  });

  test('none chosen: every four weeks, and the gap opens its page in Settings', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: t('photos.every', { weeks: 4 }) }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'photos' } });
  });

  test('a kept gap that is not a choice reads as the default', async () => {
    mockSettings = { enabled: false, cue: '', photoWeeks: 1 };
    await show();
    expect(screen.getByRole('button', { name: t('photos.every', { weeks: 4 }) })).toBeOnTheScreen();
  });
});

describe('the photo morning goes by the last photo on the phone (ADR-220 #3)', () => {
  test('the day of the newest photo is kept, each time the folder is read', async () => {
    mockChecks = [check('2026-08-01'), check('2026-09-20')];
    await show();
    expect(mockServices.reminders.keepPhotoLast).toHaveBeenLastCalledWith('2026-09-20');
    mockChecks = [check('2026-08-01'), check('2026-09-20'), check('2026-10-07')];
    await act(async () => mockFocus?.());
    expect(mockServices.reminders.keepPhotoLast).toHaveBeenLastCalledWith('2026-10-07');
  });

  test('no photo, or all deleted: none kept, so no photo morning', async () => {
    mockChecks = [check('2026-09-20')];
    await show();
    await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
    await tapAlert('destructive');
    expect(mockServices.reminders.keepPhotoLast).toHaveBeenLastCalledWith(null);
  });
});

test('delete all: asked first in a system alert, then every photo gone from the phone', async () => {
  mockChecks = [check('2026-09-20')];
  await show();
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
  expect(screen.getByText(t('photos.start'))).toBeOnTheScreen();
});

test('"Keep them" keeps them', async () => {
  mockChecks = [check('2026-09-20')];
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('cancel');
  expect(mockServices.photos.forget).not.toHaveBeenCalled();
  expect(screen.getByText(t('photos.count.one', { count: 1 }))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('photos.delete') })).toBeOnTheScreen();
});

test('a delete that fails says so and is reported by name', async () => {
  mockChecks = [check('2026-09-20')];
  mockServices.photos.forget.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.getByText(t('photos.deleteFailed'))).toBeOnTheScreen();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'FileSystemError' });
});

test('a retry that works clears the failure', async () => {
  mockChecks = [check('2026-09-20')];
  mockServices.photos.forget.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.getByText(t('photos.deleteFailed'))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.delete') }));
  await tapAlert('destructive');
  expect(screen.queryByText(t('photos.deleteFailed'))).toBeNull();
});

test('a folder that cannot be read: reported by name, no card rather than a wrong one', async () => {
  mockServices.photos.checks.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'FileSystemError' }));
  await show();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'FileSystemError' });
  expect(screen.queryByTestId('photo-card')).toBeNull();
  expect(mockServices.reminders.keepPhotoLast).not.toHaveBeenCalled();
});

test('"Take photos" opens the guided capture (K-601); coming back, the card reads the folder again', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('photos.take') }));
  expect(mockPush).toHaveBeenCalledWith('/photo-capture');
  mockChecks = [check('2026-10-07')];
  await act(async () => mockFocus?.());
  expect(screen.getByText(t('photos.next', { date: 'Nov 4' }))).toBeOnTheScreen();
});

test('two photo days or more: "Compare" opens the comparison (K-602); one day, no way to it', async () => {
  mockChecks = [check('2026-09-20')];
  await show();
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
  await show();
  expect(screen.queryByRole('button', { name: t('photos.compare') })).toBeNull();
});

// K-1246 (ADR-094 Ek 3 #2): one row near the top of Progress; its ground says whether a photo is asked for now.
describe('one row (ADR-094 Ek 3 #2)', () => {
  const ground = () => StyleSheet.flatten(screen.getByTestId('photo-card').props.style).backgroundColor;

  test.each([
    ['the starting photo', [] as PhotoCheck[]],
    ['open since a day', [check('2026-08-01')]],
  ])('the window %s: on the suggested action ground', async (_, checks) => {
    mockChecks = checks;
    await show();
    expect(ground()).toBe(palettes.light.tintSuggest);
  });

  test('the window not open yet: on the quiet ground', async () => {
    mockChecks = [check('2026-09-20')];
    await show();
    expect(ground()).toBe(palettes.light.tintDay);
  });

  test('the title in the serif, the sentence and a small Take photos on the same row', async () => {
    await show();
    expect(StyleSheet.flatten(screen.getByText(t('photos.title')).props.style).fontFamily).toBe(tokens.face.display.fontFamily);
    const row = screen.getByTestId('photo-row');
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('row');
    expect(within(row).getByText(t('photos.start'))).toBeOnTheScreen();
    expect(within(row).getByRole('button', { name: t('photos.take') })).toBeOnTheScreen();
  });
});
