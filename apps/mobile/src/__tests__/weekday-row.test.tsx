/**
 * The week's seven days as one row (Levent, 30 Nov: the day chips were weak and Sunday fell to a second line): seven equal
 * cells on one line whatever the width and the text size, each a full touch target, the chosen one marked by more than its
 * colour (a ring and a dot), the full day's name for a screen reader, a day another one has shown and not offered.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { WeekdayRow } from '@/components/WeekdayRow';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

// The phone's text at its usual size unless a test says otherwise (jest's default window has a larger font scale).
let dims: jest.SpyInstance;
beforeEach(() => {
  dims = jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 1 });
});
afterEach(() => dims.mockRestore());

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

const show = async (props: Partial<Parameters<typeof WeekdayRow>[0]> = {}) => {
  const onPress = jest.fn();
  await render(
    <ThemeProvider>
      <WeekdayRow selected={['THURSDAY']} onPress={onPress} {...props} />
    </ThemeProvider>,
  );
  return onPress;
};
const cell = (day: (typeof DAYS)[number]) => screen.getByRole('button', { name: t(`programEditor.weekdayName.${day}`) });

test('seven cells, Monday to Sunday, on one line that never wraps, each as wide as the others', async () => {
  await show();
  const row = screen.getByTestId('weekday-row');
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'nowrap' });
  for (const day of DAYS) expect(StyleSheet.flatten(cell(day).props.style)).toMatchObject({ flex: 1 });
  expect(screen.getAllByRole('button')).toHaveLength(7);
});

test('each cell is a full touch target and says its short name', async () => {
  await show();
  for (const day of DAYS) {
    expect(StyleSheet.flatten(cell(day).props.style).minHeight).toBeGreaterThanOrEqual(tokens.size.touch);
    expect(screen.getByText(t(`programEditor.weekdayShort.${day}`))).toBeTruthy();
  }
});

test('the chosen day is said as chosen and marked by a ring and a dot, not by colour alone', async () => {
  await show({ selected: ['THURSDAY', 'MONDAY'] });
  expect(cell('THURSDAY')).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
  expect(cell('MONDAY')).toHaveProp('accessibilityState', expect.objectContaining({ selected: true }));
  expect(cell('FRIDAY')).toHaveProp('accessibilityState', expect.objectContaining({ selected: false }));
  expect(screen.getAllByTestId('weekday-dot')).toHaveLength(2);
  expect(StyleSheet.flatten(cell('THURSDAY').props.style).borderWidth).toBe(tokens.border.selected);
});

test('a tap gives the day', async () => {
  const onPress = await show();
  await fireEvent.press(cell('SUNDAY'));
  expect(onPress).toHaveBeenCalledWith('SUNDAY');
});

test('a day that is not to be had is shown, said so, and gives nothing', async () => {
  const onPress = await show({ unavailable: ['TUESDAY'] });
  expect(cell('TUESDAY')).toHaveProp('accessibilityState', expect.objectContaining({ disabled: true }));
  await fireEvent.press(cell('TUESDAY'));
  expect(onPress).not.toHaveBeenCalled();
});

test('at a large text size the day is its letter, so the seven still fit one line; the text is never cut or shrunk', async () => {
  dims.mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 2 });
  await show();
  expect(screen.getAllByText(t('thisWeek.strip.letter.TUESDAY'))).toHaveLength(2);
  expect(screen.queryByText(t('programEditor.weekdayShort.TUESDAY'))).toBeNull();
  expect(cell('TUESDAY')).toBeTruthy();
});
