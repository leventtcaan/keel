/**
 * A set done is told apart from one to do by more than colour (K-807, Differentiate Without Color Alone): a mark beside
 * its number, and VoiceOver says "done".
 */
import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { t } from '@/copy';
import { SetTable } from '@/train/SetTable';
import type { ExercisePlan } from '@/train/workout';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

jest.mock('@/services/ServicesProvider', () => ({ useUnits: () => 'METRIC' }));

const move = { id: 'bench_press', unilateral: false } as never;
const plan: ExercisePlan = {
  exerciseId: 'bench_press',
  current: 1,
  rows: [
    { side: 'BOTH', suggested: { loadKg: 80, reps: 8 }, done: { loadKg: 80, reps: 8 }, last: null },
    { side: 'BOTH', suggested: { loadKg: 80, reps: 8 }, done: null, last: null },
  ] as never,
};

test('the set done carries a mark and says it is done; the one to do neither', async () => {
  await render(
    <ThemeProvider scheme="light">
      <SetTable plan={plan} move={move} />
    </ThemeProvider>,
  );
  expect(screen.getByLabelText(t('workout.setDone', { number: '1' }))).toBeOnTheScreen();
  expect(screen.getByLabelText(t('workout.setToDo', { number: '2' }))).toBeOnTheScreen();
  expect(screen.getAllByText(new RegExp(t('workout.doneMark')))).toHaveLength(1);
});

test('a one-sided move: its set column is one width for every row and the header, room for the side in either language (K-1354)', async () => {
  const sided: ExercisePlan = {
    exerciseId: 'one_arm_dumbbell_row',
    current: 0,
    rows: [
      { side: 'LEFT', suggested: { loadKg: 20, reps: 10 }, done: { loadKg: 20, reps: 10 }, last: null },
      { side: 'RIGHT', suggested: { loadKg: 20, reps: 10 }, done: null, last: null },
    ] as never,
  };
  await render(
    <ThemeProvider scheme="light">
      <SetTable plan={sided} move={{ id: 'one_arm_dumbbell_row', unilateral: true } as never} />
    </ThemeProvider>,
  );
  const scale = Math.min(Math.max(1, Dimensions.get('window').fontScale), tokens.textScale.maxMultiplier);
  const widths = [
    screen.getByText(t('workout.head.set')),
    screen.getByLabelText(t('workout.setDone', { number: t('workout.setSide', { number: 1, side: t('workout.side.LEFT') }) })),
    screen.getByLabelText(t('workout.setToDo', { number: t('workout.setSide', { number: 1, side: t('workout.side.RIGHT') }) })),
  ].map((text) => (StyleSheet.flatten(text.props.style) as { width: number }).width);
  expect(widths).toEqual([tokens.size.touch * 2 * scale, tokens.size.touch * 2 * scale, tokens.size.touch * 2 * scale]);
});
