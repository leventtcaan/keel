/**
 * Settings › Reminders › Progress photos (ADR-220 #2): the gap between progress photos, the source's choices only (H1 §2.5: 2 to 4
 * weeks, no weekly one), the kept one ticked and said as selected, a tap keeps it; a gap that cannot be kept says so.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { t } from '@/copy';
import { PhotoCadence } from '@/settings/PhotoCadence';
import { ThemeProvider } from '@/theme/theme';

let mockSettings: { enabled: boolean; cue: string; photoWeeks?: number } = { enabled: false, cue: '' };
const listeners = new Set<() => void>();
const mockServices = {
  reminders: {
    current: () => mockSettings,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setPhotoWeeks: jest.fn(async (weeks: number) => {
      mockSettings = { ...mockSettings, photoWeeks: weeks };
      listeners.forEach((listener) => listener());
    }),
  },
  report: jest.fn(),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSettings = { enabled: false, cue: '' };
});

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <PhotoCadence />
    </ThemeProvider>,
  );
  await act(async () => {});
}

const choice = (weeks: number) => screen.getByRole('button', { name: t('settings.photos.choiceLabel', { weeks }) });

test('three choices, 2, 3 and 4 weeks, no weekly one; the default ticked; why, under them', async () => {
  await show();
  for (const weeks of [2, 3, 4]) expect(screen.getByText(t('photos.every', { weeks }))).toBeOnTheScreen();
  expect(screen.queryByText(t('photos.every', { weeks: 1 }))).toBeNull();
  expect(choice(4).props.accessibilityState).toMatchObject({ selected: true });
  expect(choice(2).props.accessibilityState).toMatchObject({ selected: false });
  expect(screen.getByText(t('settings.photos.note'))).toBeOnTheScreen();
});

test('a tap keeps the gap, and the tick moves to it', async () => {
  await show();
  await fireEvent.press(choice(2));
  expect(mockServices.reminders.setPhotoWeeks).toHaveBeenCalledWith(2);
  expect(choice(2).props.accessibilityState).toMatchObject({ selected: true });
  expect(choice(4).props.accessibilityState).toMatchObject({ selected: false });
});

test('a gap that could not be kept says so', async () => {
  mockServices.reminders.setPhotoWeeks.mockRejectedValueOnce(new Error('disk'));
  await show();
  await fireEvent.press(choice(3));
  expect(screen.getByText(t('settings.reminders.failed'))).toBeOnTheScreen();
});
