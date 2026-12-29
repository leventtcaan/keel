/** The first questions and the plan at large text sizes (K-1589): side by side, a digit was cut and a move's name broke in a word. */
import { mockKept, mockState, open } from './support/onboardingFlow';

import { render } from '@testing-library/react-native';
import { screen, within } from 'expo-router/testing-library';
import { Dimensions, StyleSheet } from 'react-native';

import { t } from '@/copy';
import { type Draft, emptyDraft } from '@/onboarding/draft';
import { PlanBlocks } from '@/onboarding/first/PlanBlocks';
import { ThemeProvider } from '@/theme/theme';

jest.setTimeout(30_000);

const DRAFT: Draft = { ...emptyDraft, planFirst: true, adult: true, goal: 'LOSE_FAT', experience: 'Y1_3', healthConsent: 'granted' };

const rowsAt = async (fontScale: number) => {
  mockState.signedIn = false;
  mockKept.draft = DRAFT;
  const sizes = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  await open('/onboarding/about');
  sizes.mockRestore();
  return screen.getAllByTestId('about-wheels').map((row) =>
    (['height', 'weight', 'born'] as const).filter((key) => within(row).queryByTestId(`wheel-${t(`onboarding.about.${key}`)}`) !== null),
  );
};

test('the usual text size: the three wheels side by side', async () => {
  expect(await rowsAt(1)).toEqual([['height', 'weight', 'born']]);
});

test('large text: two at most side by side, so no digit is cut', async () => {
  expect(await rowsAt(2)).toEqual([['height', 'weight'], ['born']]);
});

test.each([[1, 'row'], [2, 'column']] as const)('the plan at text size %s: a move and its sets in a %s', async (fontScale, direction) => {
  const sizes = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  await render(
    <ThemeProvider scheme="light">
      <PlanBlocks plan={{ firstWorkout: { nameKey: 'programDays.full_body_a.name', date: '2026-12-30', exercises: [{ exerciseId: 'squat', sets: 3, reps: { min: 6, max: 10 }, targetRir: 2 }] } }} />
    </ThemeProvider>,
  );
  sizes.mockRestore();
  expect(StyleSheet.flatten(screen.getByTestId('plan-move').props.style).flexDirection).toBe(direction);
});
