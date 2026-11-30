/**
 * The about-you wheels answered as a person answers them (ADR-150 #2): an untouched wheel is not an answer, so a walk through
 * #ob-about taps the rows the height and year wheels open on. No mocks here: any test file that renders the walk can use it.
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { t } from '@/copy';
import { wheelRow } from '@/onboarding/Wheel';

/**
 * A finger's tap on one of the five rows a wheel shows, counted from the middle one (0: the value, or the suggestion; -2 to 2):
 * a touch that starts and ends with no drag between (Wheel.tsx). The window is measured at the page's top in a test.
 */
export async function tapWheelRow(label: string, fromMiddle = 0) {
  const row = wheelRow(Dimensions.get('window').fontScale);
  const column = screen.getByTestId(`wheel-${label}`);
  const pageY = (2 + fromMiddle) * row + row / 2;
  await fireEvent(column, 'touchStart', { nativeEvent: { pageY } });
  await fireEvent(column, 'touchEnd', { nativeEvent: { pageY } });
}

/** Height and year confirmed on the rows they open on. */
export async function confirmAboutWheels() {
  await tapWheelRow(t('onboarding.about.height'));
  await tapWheelRow(t('onboarding.about.born'));
}
