/**
 * The set table (ADR-288, K-1585): last time's set, the weight, the reps and the tick on one row, filled in; a set done is one tap, a set
 * done is told from one to come by more than colour; and the workout's own number pad.
 */
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Dimensions, StyleSheet } from 'react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { type ColorScheme, palettes, tokens } from '@/theme/tokens';
import type { Entry } from '@/train/boxEntry';
import { Keypad } from '@/train/Keypad';
import { MoveFacts } from '@/train/MoveFacts';
import { type OpenBox, SetGrid } from '@/train/SetGrid';
import type { ExercisePlan } from '@/train/workout';

type Schemas = components['schemas'];

let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
jest.mock('@/services/ServicesProvider', () => ({ useUnits: () => mockUnits }));
beforeEach(() => {
  mockUnits = 'METRIC';
});

const BENCH = { id: 'bench_press', load: 'EXTERNAL', unilateral: false } as Schemas['Exercise'];
const set = (loadKg: number, reps: number, more: Partial<Schemas['NewSet']> = {}): Schemas['NewSet'] =>
  ({ clientId: `s${loadKg}-${reps}`, exerciseId: 'bench_press', setType: 'WORKING', loadKg, reps, ...more }) as Schemas['NewSet'];
const row = (done: Schemas['NewSet'] | null, last: Schemas['NewSet'] | null, side: Schemas['Side'] = 'BOTH') => ({ side, suggested: { loadKg: 62.5, reps: 8 }, last, done });
const PLAN: ExercisePlan = {
  exerciseId: 'bench_press',
  rows: [row(set(62.5, 9), set(60, 10)), row(null, set(60, 10)), row(null, null)],
  current: 1,
};
const ENTRY: Entry = { load: '62.5', loadKg: 62.5, reps: '8', rir: null, note: null };

const on = { step: jest.fn(), change: jest.fn(), log: jest.fn(), edit: jest.fn(), add: jest.fn(), box: jest.fn() };
beforeEach(() => jest.clearAllMocks());

type Over = { plan?: ExercisePlan; move?: Schemas['Exercise']; entry?: Entry; scheme?: ColorScheme; box?: OpenBox | null; busy?: boolean };
const show = ({ plan = PLAN, move = BENCH, entry = ENTRY, scheme = 'light', box = null, busy = false }: Over = {}) =>
  render(
    <ThemeProvider scheme={scheme}>
      <SetGrid plan={plan} move={move} entryOf={() => entry} onChange={on.change} onStep={on.step} onLog={on.log} onEdit={on.edit} onAddSet={on.add} box={box} onBox={on.box} busy={busy} />
    </ThemeProvider>,
  );
const flat = (node: { props: Record<string, unknown> }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

test('the set to do now: last time, the weight, the reps and the tick on its one row, filled in; one tap saves it', async () => {
  await show();
  const now = within(screen.getByTestId('set-now'));
  expect(now.getByText('60 × 10')).toBeTruthy();
  expect(now.getByLabelText(t('workout.previousLabel', { set: '60 kg × 10' }))).toBeTruthy();
  expect(now.getByLabelText('Weight (kg)').props.value).toBe('62.5');
  expect(now.getByLabelText('Reps').props.value).toBe('8');
  await fireEvent.press(now.getByRole('button', { name: t('workout.log', { number: 2 }) }));
  expect(on.log).toHaveBeenCalledTimes(1);
});

test('every row is tall enough to hit, the tick wider than 44', async () => {
  await show();
  const tick = flat(screen.getByTestId('set-tick'));
  expect(tick.minHeight).toBeGreaterThanOrEqual(tokens.size.touch);
  expect(tick.width).toBeGreaterThanOrEqual(tokens.size.touch);
});

test.each(['light', 'dark'] as const)('in %s: done is green with a tick, now is inverted with an orange tick, to come is an empty outlined box', async (scheme) => {
  const p = palettes[scheme];
  await show({ scheme });
  const done = within(screen.getByTestId('set-done'));
  expect(flat(done.getByText('62.5')).color).toBe(p.onDone);
  expect(flat(screen.getByTestId('set-tick')).backgroundColor).toBe(p.cta);
  expect(flat(screen.getByLabelText('Reps'))).toMatchObject({ backgroundColor: p.text, color: p.background });
  const waiting = screen.getByLabelText(t('workout.setToDo', { number: '3' }));
  expect(flat(waiting)).toMatchObject({ borderColor: p.edge, borderWidth: tokens.border.outline });
  expect(flat(waiting).backgroundColor).toBeUndefined();
  expect(within(waiting).queryByTestId(/symbol/)).toBeNull(); // no grey tick that reads as done
});

test('a set done has a tick, not only its colour (K-807); one to come has none', async () => {
  await show();
  const ticks = (node: ReturnType<typeof screen.getByTestId>): number =>
    node.children.reduce((count, child) => (typeof child === 'string' ? count : count + (child.props.name === 'checkmark' ? 1 : 0) + ticks(child)), 0);
  expect(ticks(screen.getByTestId('set-done'))).toBe(1);
  expect(ticks(screen.getByTestId('set-to-do'))).toBe(0);
});

test('a set done is one button: what it was, with the reps left when they were said, and a tap corrects it', async () => {
  const said = set(62.5, 9, { rir: 1 });
  await show({ plan: { ...PLAN, rows: [row(said, null), ...PLAN.rows.slice(1)] } });
  await fireEvent.press(screen.getByRole('button', { name: t('workout.doneSet', { number: '1', set: '62.5 kg × 9', left: '1' }) }));
  expect(on.edit).toHaveBeenCalledWith(said, '1');
});

test('no set last time: a plain mark on the screen, words for a screen reader', async () => {
  await show();
  expect(within(screen.getByTestId('set-to-do')).getByLabelText(t('workout.previousNone'))).toBeTruthy();
});

test('typed: the text goes up as typed, the load no longer the one the phone set; letters are not taken', async () => {
  await show();
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '60,5');
  expect(on.change).toHaveBeenLastCalledWith(1, { load: '60,5', loadKg: null });
  await fireEvent.changeText(screen.getByLabelText('Reps'), '1a');
  expect(on.change).toHaveBeenCalledTimes(1);
});

test('a row to come can be filled ahead of its turn, and says which set it is', async () => {
  await show();
  await fireEvent.changeText(screen.getByLabelText(t('workout.boxOf', { number: '3', name: 'Reps' })), '6');
  expect(on.change).toHaveBeenCalledWith(2, { reps: '6' });
});

test('VoiceOver steps a box with a swipe, and hears its number with the unit', async () => {
  await show();
  const load = screen.getByLabelText('Weight (kg)');
  expect(load.props.accessibilityRole).toBe('adjustable');
  expect(load.props.accessibilityValue).toEqual({ text: '62.5 kg' });
  await fireEvent(load, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(on.step).toHaveBeenCalledWith({ row: 1, field: 'load' }, -1);
});

test('the rest taken before a set stands under its row and is said with it', async () => {
  await show({ plan: { ...PLAN, rows: [row(set(62.5, 9, { restSeconds: 135 }), null), ...PLAN.rows.slice(1)] } });
  expect(within(screen.getByTestId('set-done')).getByText(t('workout.rest.taken', { time: '2:15' }))).toBeTruthy();
  expect(screen.getByTestId('set-done').props.accessibilityLabel).toContain(t('workout.rest.takenLabel', { time: '2:15' }));
});

test("a box opened: the phone's own keyboard stays down, the screen hears which box", async () => {
  await show();
  const load = screen.getByLabelText('Weight (kg)');
  expect(load.props.showSoftInputOnFocus).toBe(false);
  await fireEvent(load, 'focus');
  expect(on.box).toHaveBeenCalledWith({ row: 1, field: 'load' });
});

test('no weight yet: the box is empty and the tick waits for one', async () => {
  await show({ entry: { ...ENTRY, load: '', loadKg: null } });
  const tick = screen.getByRole('button', { name: t('workout.log', { number: 2 }) });
  expect(tick).toBeDisabled();
  await fireEvent.press(tick);
  expect(on.log).not.toHaveBeenCalled();
});

test('a bodyweight move has no weight column; an added load says its plus', async () => {
  const body = await show({ move: { ...BENCH, load: 'BODYWEIGHT' } });
  expect(screen.queryByLabelText('Weight (kg)')).toBeNull();
  await body.unmount();
  await show({ move: { ...BENCH, load: 'BODYWEIGHT_PLUS_EXTERNAL' } });
  expect(screen.getByLabelText(t('workout.addedLabel', { unit: 'kg' }))).toBeTruthy();
});

test('a one-sided move: a row for each side, the tick says which', async () => {
  const plan: ExercisePlan = { exerciseId: 'bench_press', rows: [row(null, null, 'LEFT'), row(null, null, 'RIGHT')], current: 0 };
  await show({ plan, move: { ...BENCH, unilateral: true } });
  expect(screen.getByRole('button', { name: t('workout.logSide', { number: 1, side: 'left' }) })).toBeTruthy();
  expect(screen.getByText('1L')).toBeTruthy();
  expect(screen.getByText('1R')).toBeTruthy();
});

test('a one-sided move: its set column is one width in the head, the side done and the side to do (K-1354)', async () => {
  const size = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
  try {
    const plan: ExercisePlan = { exerciseId: 'bench_press', rows: [row(set(20, 10, { side: 'LEFT' }), null, 'LEFT'), row(null, null, 'RIGHT')], current: 1 };
    await show({ plan, move: { ...BENCH, unilateral: true } });
    const head = flat(screen.getByText(t('workout.head.setName'), { includeHiddenElements: true })).width;
    const cells = ['1L', '1R'].map((number) => flat(screen.getByText(number).parent!).width);
    expect([head, ...cells]).toEqual(Array(3).fill(tokens.size.setNumberCellSided));
  } finally {
    size.mockRestore();
  }
});

test('a long weight steps down a size, so it is not cut on a small phone', async () => {
  await show({ entry: { ...ENTRY, load: '102.5', loadKg: 102.5 } });
  expect(flat(screen.getByLabelText('Weight (kg)')).fontSize).toBe(tokens.type.setNumberLong);
  expect(flat(screen.getByLabelText('Reps')).fontSize).toBe(tokens.type.setNumber);
});

test('at a larger text size the weight and the reps take a line of their own under the set, still one tick to save it', async () => {
  const size = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 2 });
  try {
    await show();
    const now = within(screen.getByTestId('set-now'));
    for (const name of ['Weight (kg)', 'Reps']) expect(flat(now.getByLabelText(name)).flex).toBe(1);
    expect(now.getAllByText('Reps', { includeHiddenElements: true })).toHaveLength(1); // its name over the box: the table's own are gone
    await fireEvent.press(now.getByRole('button', { name: t('workout.log', { number: 2 }) }));
    expect(on.log).toHaveBeenCalledTimes(1);
  } finally {
    size.mockRestore();
  }
});

test('Add set adds one', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: t('workout.addSet') }));
  expect(on.add).toHaveBeenCalledTimes(1);
});

describe('the number pad', () => {
  const press = { key: jest.fn(), less: jest.fn(), more: jest.fn(), next: jest.fn(), close: jest.fn() };
  const pad = (over: Partial<Parameters<typeof Keypad>[0]> = {}) =>
    render(
      <ThemeProvider scheme="light">
        <Keypad label="Weight (kg)" decimals onKey={press.key} less={press.less} more={press.more} next="Next" nextDisabled={false} onNext={press.next} onClose={press.close} {...over} />
      </ThemeProvider>,
    );

  test('ten digits, the decimal mark and delete, each at least 44 tall', async () => {
    await pad();
    for (const key of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.']) await fireEvent.press(screen.getByLabelText(key));
    await fireEvent.press(screen.getByLabelText(t('workout.pad.delete')));
    expect(press.key.mock.calls.map(([key]) => key)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', 'delete']);
    expect(tokens.size.padKey).toBeGreaterThanOrEqual(tokens.size.touch);
  });

  test('reps take no decimal mark', async () => {
    await pad({ decimals: false });
    expect(screen.queryByLabelText('.')).toBeNull();
  });

  test('a step down and up say what they change; one that would not move it is off', async () => {
    await pad({ less: null });
    await fireEvent.press(screen.getByRole('button', { name: t('stepper.increase', { label: 'Weight (kg)' }) }));
    expect(press.more).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('stepper.decrease', { label: 'Weight (kg)' }) })).toBeDisabled();
  });

  test('Next and close', async () => {
    await pad();
    await fireEvent.press(screen.getByRole('button', { name: 'Next' }));
    await fireEvent.press(screen.getByRole('button', { name: t('workout.pad.close') }));
    expect(press.next).toHaveBeenCalledTimes(1);
    expect(press.close).toHaveBeenCalledTimes(1);
  });
});

describe('the line under the name', () => {
  const facts = (planned: Partial<Schemas['PlannedExercise']> | undefined) =>
    render(
      <ThemeProvider scheme="light">
        <MoveFacts planned={planned === undefined ? undefined : ({ reps: { min: 6, max: 10 }, ...planned } as Schemas['PlannedExercise'])} move={BENCH} restSeconds={120} />
      </ThemeProvider>,
    );

  test('the rest, and in green how much the weight went up', async () => {
    await facts({ nextLoadKg: 62.5, lastBestSet: { loadKg: 60, reps: 10 } });
    expect(screen.getByText('2:00 rest')).toBeTruthy();
    expect(screen.getByText('+2.5 kg')).toHaveStyle({ color: palettes.light.up });
  });

  test.each([
    ['held', { nextLoadKg: 60, lastBestSet: { loadKg: 60, reps: 10 } }],
    ['lowered', { nextLoadKg: 55, lastBestSet: { loadKg: 60, reps: 10 } }],
    ['with nothing to compare', { nextLoadKg: 60 }],
    ['outside the plan', undefined],
  ])('a weight %s says nothing: no fall is pointed at (U7)', async (_, planned) => {
    await facts(planned);
    expect(screen.queryByTestId('move-raised')).toBeNull();
  });
});
