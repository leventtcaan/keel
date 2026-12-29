/**
 * The workout's end (K-974, ADR-075 #7; the cards K-1590, ADR-288): "Workout complete" (still under Reduce Motion), the cards to share
 * with the server's minutes, kg lifted, working sets and the record or the baseline (no energy: Apple Health's is not read, K-1271),
 * what goes up next time, the records the card has no room for, what moved, the muscle map, this week's sessions as segments; Done and
 * Share. No e1RM, no badge. Not on the server yet: the hero and a way to try again, no number made up.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import WorkoutEndScreen from '@/app/workout-end';
import type { components } from '@/api/schema';
import type { Sticker } from '@/share/stickers';
import { t } from '@/copy';
import { reviewParams } from '@/review/reviewPrompt';
import { ThemeProvider } from '@/theme/theme';
import { palettes, tokens } from '@/theme/tokens';
import type { Move } from '@/train/trainData';
import type { WorkoutEnd } from '@/train/workoutEnd';
import { setFloor, setWall } from '@/wall/current';
import type { Floor } from '@/wall/floor';
import type { Wall } from '@/wall/wall';

type Schemas = components['schemas'];

const DAY: Schemas['ProgramDay'] = {
  id: 'a',
  nameKey: 'programDays.full_body_a.name',
  weekday: 'TUESDAY',
  exercises: [{ exerciseId: 'squat', baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg: 100, nextReps: 9 }],
};
const PROGRAM: Schemas['Program'] = { id: 'p', source: 'GENERATED', days: [DAY], week: [] };
const MUSCLES: Schemas['MuscleSets'][] = [{ muscle: 'quads', plannedSets: 10, doneSets: 6, targetSets: 10, plannedShare: 1, doneShare: 0.6 }];
const SUMMARY: Schemas['WorkoutSummary'] = {
  workoutId: 'srv',
  minutes: 52,
  liftedKg: 4200,
  liftedChangePercent: 6,
  workingSets: 15,
  // In the server's order (first done): the card shows the first record, never one the phone picks.
  marks: [
    { exerciseId: 'squat', kind: 'RECORD', loadKg: 100, reps: 8 },
    { exerciseId: 'bench_press', kind: 'RECORD', loadKg: 120, reps: 3 },
  ],
  // The "what moved" card shows only when moves are listed; the tests of it give their own.
  moves: [],
  weekOf: '2026-09-28',
  muscles: MUSCLES,
};
const READY: WorkoutEnd = { kind: 'ready', summary: SUMMARY, program: PROGRAM, programDayId: 'a', week: { done: 2, planned: 3 }, moves: new Map() };
// The user's own move: not in the catalog, so its name is only in what the end read.
const OWN = new Map([['custom-1', { id: 'custom-1', name: 'Zercher squat' } as Move]]);

let mockEnd: WorkoutEnd = READY;
const mockLoad = jest.fn(async () => mockEnd);
jest.mock('@/train/workoutEnd', () => ({ loadWorkoutEnd: () => mockLoad() }));
const FINISH = { endedAt: '2026-09-29T18:00:00.000Z', uncleanExerciseIds: ['squat'], pausedSeconds: 60 };
const mockWorkoutRecords = jest.fn(async (): Promise<unknown[]> => [{ kind: 'finish', parentClientId: 'w1', state: 'SYNCED', seq: 2, body: FINISH }]);
const mockQueue = { record: jest.fn(async (_o: unknown) => {}) };
const mockHaptic = jest.fn();
jest.mock('@/train/haptics', () => ({ haptics: { record: () => mockHaptic(), setDone: () => undefined } }));
let mockReduce = false;
jest.mock('@/theme/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
const mockMap = jest.fn((_props: unknown) => null);
jest.mock('@/components/MuscleMap', () => ({ MuscleMap: (props: unknown) => mockMap(props) }));
const mockReview = { noteFinish: jest.fn(async () => {}), notePaywall: jest.fn(async () => {}), maybeAsk: jest.fn(async () => true) };
// The lock screen offer (ADR-120 #7) is not offered here: the reminders are not quiet.
const mockServices = { queue: mockQueue, workoutRecords: () => mockWorkoutRecords(), bodyFigure: async () => 'female', reviewPrompt: mockReview, reminders: { lockScreenOffer: async () => false }, report: jest.fn() };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));
// The cards on the end (K-1590): the picture itself is share-sticker-view's; here a card is its kind, its title and its ground.
const mockShareImage = jest.fn(async (_base64: string) => {});
const mockGET = jest.fn(async (path: string): Promise<unknown> => mockReads[path] ?? { error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) });
let mockReads: Record<string, unknown> = {};
Object.assign(mockServices, { api: { GET: mockGET }, shareImage: mockShareImage });
jest.mock('@/share/background', () => ({ pickBackground: jest.fn(async () => null), discardBackground: jest.fn() }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async (ref: { current: { kind: string } | null }) => (ref.current === null ? '' : `png-${ref.current.kind}`)) }));
const mockTrack = jest.fn();
jest.mock('@/telemetry/track', () => ({ ...jest.requireActual('@/telemetry/track'), track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('@/share/Sticker', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View: MockView } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    StickerImage: React.forwardRef(function MockSticker({ sticker, backdrop }: { sticker: Sticker; backdrop: { kind: string } }, ref) {
      React.useImperativeHandle(ref, () => ({ kind: sticker.kind }));
      const words = [...sticker.stats.map((s) => `${s.value} ${s.label}`), ...(sticker.mark ? [`${sticker.mark.label}: ${sticker.mark.text}`] : []), ...sticker.lines];
      return <MockView testID={`card-${sticker.kind}`} accessibilityLabel={`${sticker.kicker} / ${sticker.title} / ${backdrop.kind}`} accessibilityHint={words.join(' | ')} />;
    }),
  };
});
const mockPush = jest.fn();
const mockDismiss = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: () => 'note-1' }));
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), dismissTo: (...a: unknown[]) => mockDismiss(...a) },
  useLocalSearchParams: () => ({ workout: 'w1' }),
  useFocusEffect: (effect: () => void | (() => void)) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      const cleanup = effect();
      mockFocusEffects.set(effect, typeof cleanup === 'function' ? cleanup : undefined);
      return () => {
        mockFocusEffects.get(effect)?.();
        mockFocusEffects.delete(effect);
      };
    }, [effect]);
  },
}));
// The screen comes to the front again (back from the meal log): every focus effect that is up runs once more.
const mockFocusEffects = new Map<() => void | (() => void), (() => void) | undefined>();
const mockFocusBack = () =>
  [...mockFocusEffects.keys()].forEach((effect) => {
    mockFocusEffects.get(effect)?.();
    const cleanup = effect();
    mockFocusEffects.set(effect, typeof cleanup === 'function' ? cleanup : undefined);
  });
const mockBar = jest.fn();
jest.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: (style: string) => mockBar(style) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockEnd = READY;
  mockReduce = false;
});

const show = () =>
  render(
    <ThemeProvider>
      <WorkoutEndScreen />
    </ThemeProvider>,
  );

/** What a card says under its title, its no-break spaces as plain ones: the numbers, the record or the baseline, its lines. */
const onCard = async (kind: string) => String((await screen.findByTestId(`card-${kind}`)).props.accessibilityHint).replace(/\u00a0/g, ' ');

// K1 (K-1590, Levent 29 Dec): was three boxes under the title. The workout's card says the same three numbers, so the boxes are gone.
test("the hero, the day's name, and the server's numbers on the workout's card: minutes, kg lifted, sets; the change against last time in one line", async () => {
  await show();
  expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
  expect(screen.getByText('Full body A')).toBeTruthy();
  // Three numbers, no energy (K-1271, ADR-098 #4).
  expect((await onCard('workout')).split(' | ').slice(0, 3)).toEqual([`52 ${t('workoutEnd.minutes.other')}`, `4,200 ${t('workoutEnd.liftedKg')}`, `15 ${t('workoutEnd.sets.other')}`]);
  expect(screen.getByText(t('workoutEnd.change', { percent: '+6' }))).toBeTruthy();
  expect(screen.queryByText('Apple Watch')).toBeNull();
});

test('closed by itself (no minutes known): no minutes on the card, none made up', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, minutes: undefined } };
  await show();
  expect(await onCard('workout')).toContain('4,200');
  expect(await onCard('workout')).not.toContain(t('workoutEnd.minutes.other'));
});

// K1 (Evre 7 C3): the card named only the first record ("Record", "Best ever. Next: ..."); a finish is an achievement, so every record of the session is
// named, each the real set, in the server's order, under "New best".
// K1 (K-1590, Levent 29 Dec): the first is on the workout's card, so only the ones the card has no room for are listed under it.
test("every record of the session: the first on the card, the others under 'New best', the real sets in the server's order", async () => {
  await show();
  expect(await onCard('workout')).toContain(`${t('workoutEnd.recordKicker')}: ${t('share.sticker.mark', { move: 'Squat', set: '100 kg × 8' })}`);
  expect(screen.getByText(t('workoutEnd.recordKicker'))).toBeTruthy();
  expect(screen.getAllByTestId('record')).toHaveLength(1);
  expect(screen.getByText(t('workoutEnd.record', { move: 'Bench press', set: '120 kg × 3' }))).toBeTruthy();
  expect(screen.queryByText(/e1RM|estimated/i)).toBeNull();
});

test("a record's set is not broken in two: a long name takes the next line, the set goes with it whole", async () => {
  await show();
  const [row] = await screen.findAllByTestId('record');
  expect(within(row).getByText(t('workoutEnd.record', { move: 'Bench press', set: '120 kg × 3' })).props.children).toBe('Bench press 120\u00a0kg\u00a0×\u00a03');
});

test('one record: it is on the card, and nothing under it says it again', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, marks: SUMMARY.marks.slice(0, 1) } };
  await show();
  expect(await onCard('workout')).toContain('100 kg × 8');
  expect(screen.queryByTestId('record')).toBeNull();
  expect(screen.queryByText(t('workoutEnd.recordKicker'))).toBeNull();
});

test('a record: the haptic once (ADR-075 #7, Ek 5); none without a record', async () => {
  await show();
  expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
  expect(mockHaptic).toHaveBeenCalledTimes(1);
});

describe('asking for a rating (K-1254, ADR-095)', () => {
  afterEach(() => jest.useRealTimers());

  test('every finish is counted once, by its workout; with a new best, Apple\'s prompt is asked for a moment after the screen is seen', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
    expect(mockReview.noteFinish).toHaveBeenCalledTimes(1);
    expect(mockReview.noteFinish).toHaveBeenCalledWith('w1');
    expect(mockReview.maybeAsk).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(reviewParams.promptDelayMs));
    expect(mockReview.maybeAsk).toHaveBeenCalledWith({ newBest: true });
  });

  test('no new best: counted, never asked', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    mockEnd = { ...READY, summary: { ...SUMMARY, marks: [{ exerciseId: 'squat', kind: 'BASELINE', loadKg: 60, reps: 8 }] } };
    await show();
    expect(await onCard('workout')).toContain(t('workoutEnd.baseline'));
    await act(async () => jest.advanceTimersByTime(reviewParams.promptDelayMs * 2));
    expect(mockReview.noteFinish).toHaveBeenCalledTimes(1);
    expect(mockReview.maybeAsk).not.toHaveBeenCalled();
  });

  test('the screen is left before the moment: nothing is asked', async () => {
    jest.useFakeTimers({ advanceTimers: true });
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
    await act(async () => {});
    await act(async () => screen.unmount());
    await act(async () => jest.advanceTimersByTime(reviewParams.promptDelayMs * 2));
    expect(mockReview.maybeAsk).not.toHaveBeenCalled();
  });

  test('not on the server yet: not counted', async () => {
    mockEnd = { kind: 'pending' };
    await show();
    await act(async () => {});
    expect(mockReview.noteFinish).not.toHaveBeenCalled();
  });
});

test('no record (a baseline only): no haptic', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, marks: [{ exerciseId: 'squat', kind: 'BASELINE', loadKg: 60, reps: 8 }] } };
  await show();
  expect(await onCard('workout')).toContain(t('workoutEnd.baseline'));
  expect(mockHaptic).not.toHaveBeenCalled();
});

test("the first session: Baseline set, and what it's for", async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, liftedChangePercent: undefined, marks: [{ exerciseId: 'squat', kind: 'BASELINE', loadKg: 60, reps: 8 }] } };
  await show();
  expect(await onCard('workout')).toContain(t('workoutEnd.baseline'));
  expect(await onCard('pr')).toContain(t('workoutEnd.baselineBody'));
  expect(screen.queryByText(t('workoutEnd.change', { percent: '+6' }))).toBeNull();
});

test('a worse session than the last is never shown as a negative percent: the weight lifted stands alone (U7, Evre 7 C3)', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, liftedChangePercent: -94 } };
  await show();
  expect(await screen.findByText(t('workoutEnd.week', { done: 2, planned: 3 }))).toBeTruthy();
  expect(screen.queryByText(/vs last time/)).toBeNull();
  expect(screen.queryByText(/-94/)).toBeNull();
});

test('a session the server could not compare with the last one (K-1014) shows the weight lifted and no percent', async () => {
  // The server leaves liftedChangePercent out for a half session against a whole one; the phone does not make one up, not even 0.
  mockEnd = { ...READY, summary: { ...SUMMARY, liftedChangePercent: undefined } };
  await show();
  expect(await screen.findByText(t('workoutEnd.week', { done: 2, planned: 3 }))).toBeTruthy();
  expect(screen.queryByText(/vs last time/)).toBeNull();
});

test("the muscle map from the server's muscles, in the user's figure; this week as segments", async () => {
  await show();
  expect(await screen.findByText(t('workoutEnd.week', { done: 2, planned: 3 }))).toBeTruthy();
  expect(screen.getAllByTestId('segment')).toHaveLength(3);
  expect(screen.getAllByTestId('segment-done')).toHaveLength(2);
  expect(mockMap).toHaveBeenLastCalledWith({ muscles: MUSCLES, figure: 'female' });
});

// K1 (K-1590): was "Share opens the stickers of this workout". The cards are here, and Share hands over the one shown.
test('Share hands the card shown to the share sheet, once, and counts its kind; Done goes back to the tabs', async () => {
  await show();
  await screen.findByTestId('card-workout');
  await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
  await act(async () => {});
  expect(mockShareImage.mock.calls).toEqual([['png-workout']]);
  expect(mockTrack).toHaveBeenCalledWith('STICKER_SHARED', { kind: 'WORKOUT' });
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.done') }));
  expect(mockDismiss).toHaveBeenCalledWith('/train');
});

// K-1590 (ADR-286, ADR-288): the cards of the workout just done, on its end.
describe('the cards', () => {
  afterEach(() => {
    mockReads = {};
  });
  const ground = (key: string) => screen.getByRole('radio', { name: t(`share.ground.${key}`) });

  test("the workout's card first, with the day it ended, then the record's; dark until another ground is chosen", async () => {
    await show();
    expect((await screen.findByTestId('card-workout')).props.accessibilityLabel).toMatch(/Sep 29 \/ Full body A \/ dark$/);
    expect(screen.getByTestId('card-pr').props.accessibilityLabel).toMatch(/Squat \/ dark$/);
    await fireEvent.press(ground('light'));
    for (const kind of ['workout', 'pr']) expect(screen.getByTestId(`card-${kind}`).props.accessibilityLabel).toMatch(/light$/);
  });

  test('the weeks and the lifts join when the server gives them', async () => {
    const record = { onTrackWeeks: 11, countedWeeks: 12, currentRun: 4, forgivenWeeks: 1 };
    mockReads = { '/v1/consistency': { data: { record, weeks: [] }, response: new Response(null, { status: 200 }) } };
    await show();
    expect(await screen.findByTestId('card-streak')).toBeTruthy();
  });

  test('above what the workout says: the cards come before the numbers', async () => {
    await show();
    await screen.findByTestId('card-workout');
    const tree = JSON.stringify(screen.toJSON());
    expect(tree.indexOf('card-workout')).toBeLessThan(tree.indexOf(t('workoutEnd.week', { done: 2, planned: 3 })));
  });

  test('a share that fails says so, and Done still works', async () => {
    mockShareImage.mockRejectedValueOnce(new Error('sheet'));
    await show();
    await screen.findByTestId('card-workout');
    await fireEvent.press(screen.getByRole('button', { name: t('share.share') }));
    await act(async () => {});
    expect(screen.getByText(t('share.failed'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.done') }));
    expect(mockDismiss).toHaveBeenCalledWith('/train');
  });

  test('not on the server yet: no card and no Share', async () => {
    mockEnd = { kind: 'pending' } as WorkoutEnd;
    await show();
    expect(await screen.findByText(t('workoutEnd.retry'))).toBeOnTheScreen();
    expect(screen.queryByTestId('card-workout')).toBeNull();
    expect(screen.queryByRole('button', { name: t('share.share') })).toBeNull();
  });
});

test('not on the server yet: the hero, why the numbers wait, and a way to try again', async () => {
  mockEnd = { kind: 'pending' };
  await show();
  expect(await screen.findByText(t('workoutEnd.pending'))).toBeTruthy();
  expect(screen.queryByTestId('card-workout')).toBeNull();
  mockEnd = READY;
  await fireEvent.press(screen.getByText(t('workoutEnd.retry')));
  expect(await onCard('workout')).toContain('4,200');
});

test('Reduce Motion: the hero is still, nothing animates', async () => {
  mockReduce = true;
  await show();
  expect(await screen.findByTestId('hero-mark')).toHaveStyle({ opacity: 1, transform: [{ scale: 1 }] });
  await act(async () => undefined);
});

test("the record's move not on the program's day (or the program not read): the set alone, no next target made up", async () => {
  mockEnd = { ...READY, program: null };
  await show();
  expect(await onCard('workout')).toContain(t('share.sticker.mark', { move: 'Squat', set: '100 kg × 8' }));
  expect(screen.queryByText(t('workoutEnd.nextTime'))).toBeNull();
});

// K1 (K-1510, ADR-094 Ek 10): was "the status bar is light while this screen is in front, and back once it leaves". The celebration
// takes the person's theme like the session before it; it sets no status bar of its own.
test('no status bar of its own: the app theme holds it', async () => {
  const { unmount } = await show();
  expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
  await unmount();
  expect(mockBar).not.toHaveBeenCalled();
});

test('the summary not read: said, and Try again reads once however often it is tapped', async () => {
  let answer: (v: WorkoutEnd) => void = () => undefined;
  mockLoad.mockImplementationOnce(async () => ({ kind: 'failed', problem: 'NoConnection' }));
  await show();
  expect(await screen.findByText(t('workoutEnd.failed'))).toBeTruthy();
  mockLoad.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const retry = screen.getByText(t('workoutEnd.retry'));
  await fireEvent.press(retry);
  await fireEvent.press(retry);
  expect(mockLoad).toHaveBeenCalledTimes(2);
  await act(async () => answer(READY));
  expect(await onCard('workout')).toContain('4,200');
});

test('a read that throws is failed, not a blank screen', async () => {
  mockLoad.mockImplementationOnce(async () => {
    throw new Error('store');
  });
  await show();
  expect(await screen.findByText(t('workoutEnd.failed'))).toBeTruthy();
});

test('pending, failed and ready are said to VoiceOver as they come', async () => {
  const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  mockEnd = { kind: 'pending' };
  await show();
  expect(await screen.findByText(t('workoutEnd.pending'))).toBeTruthy();
  expect(said).toHaveBeenCalledWith(t('workoutEnd.pending'));
  mockEnd = READY;
  await fireEvent.press(screen.getByText(t('workoutEnd.retry')));
  expect(await onCard('workout')).toContain('4,200');
  expect(said).toHaveBeenCalledWith(t('workoutEnd.ready'));
});

const MOVES: Schemas['MoveChange'][] = [
  { exerciseId: 'romanian_deadlift', best: { loadKg: 90, reps: 9 }, change: 'REPS', by: 1 },
  { exerciseId: 'seated_row', best: { loadKg: 55, reps: 9 }, change: 'LOAD', by: -5 },
  { exerciseId: 'bench_press', best: { loadKg: 72.5, reps: 8 }, change: 'HELD' },
];

test('what moved: a row per move from the catalog, the set and what improved; a lighter day is not said (U7)', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, moves: MOVES } };
  await show();
  expect(await screen.findByText(t('workoutEnd.moved'))).toBeTruthy();
  expect(screen.getAllByTestId('moved-row')).toHaveLength(3);
  expect(screen.getByText('Romanian deadlift')).toBeTruthy();
  expect(screen.getByText('90 × 9')).toBeTruthy();
  expect(screen.getByText(t('workoutEnd.move.repsUp.one', { count: 1 }))).toBeTruthy();
  expect(screen.queryByText(/lighter|fewer/)).toBeNull(); // a lighter day is not said (U7)
  expect(screen.getByText(t('workoutEnd.move.held'))).toBeTruthy();
  // Each row is said as one line to VoiceOver, with the unit.
  const spoken = t('workoutEnd.move.labelPlain', { move: 'Seated row', set: '55 kg × 9' });
  expect(screen.getByLabelText(spoken)).toBeTruthy();
  expect(screen.queryByText(/e1RM|estimated/i)).toBeNull();
});

test("what moved: the user's own move (not in the catalog) is named in the row and to VoiceOver, never by its id", async () => {
  const own: Schemas['MoveChange'] = { exerciseId: 'custom-1', best: { loadKg: 80, reps: 6 }, change: 'LOAD', by: 5 };
  mockEnd = { ...READY, summary: { ...SUMMARY, moves: [own] }, moves: OWN };
  await show();
  expect(await screen.findByText('Zercher squat')).toBeTruthy();
  expect(screen.queryByText('custom-1')).toBeNull();
  const spoken = t('workoutEnd.move.label', { move: 'Zercher squat', set: '80 kg × 6', change: t('workoutEnd.move.loadUp', { amount: '5 kg' }) });
  expect(screen.getByLabelText(spoken)).toBeTruthy();
});

test("a record on the user's own move names it as they called it", async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, marks: [{ exerciseId: 'custom-1', kind: 'RECORD', loadKg: 80, reps: 6 }] }, moves: OWN };
  await show();
  expect(await onCard('workout')).toContain(t('share.sticker.mark', { move: 'Zercher squat', set: '80 kg × 6' }));
  expect(screen.queryByText(/custom-1/)).toBeNull();
});

test('what moved: a long list shows the first few and how many more', async () => {
  const many: Schemas['MoveChange'][] = Array.from({ length: 5 }, (_, i) => ({ exerciseId: 'squat', best: { loadKg: 100 + i, reps: 8 }, change: 'SAME' }));
  mockEnd = { ...READY, summary: { ...SUMMARY, moves: many } };
  await show();
  expect(await screen.findByText(t('workoutEnd.moved'))).toBeTruthy();
  expect(screen.getAllByTestId('moved-row')).toHaveLength(3);
  expect(screen.getByText(t('workoutEnd.move.more', { count: 2 }))).toBeTruthy();
});

test('what moved: the first session (every move first time) has no list, only the baseline', async () => {
  const first: Schemas['MoveChange'] = { exerciseId: 'squat', best: { loadKg: 60, reps: 8 }, change: 'FIRST' };
  mockEnd = { ...READY, summary: { ...SUMMARY, marks: [{ exerciseId: 'squat', kind: 'BASELINE', loadKg: 60, reps: 8 }], moves: [first] } };
  await show();
  expect(await onCard('workout')).toContain(t('workoutEnd.baseline'));
  expect(screen.queryByText(t('workoutEnd.moved'))).toBeNull();
  expect(screen.queryAllByTestId('moved-row')).toHaveLength(0);
});

test('what moved: no moves, no card', async () => {
  await show();
  expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
  expect(screen.queryByText(t('workoutEnd.moved'))).toBeNull();
});

// Evre 7 final pass (#684, 30 Oct walk): Apple Health is a permission ask, and the end of a workout is the achievement, not the
// place for it. It is asked at the first weigh-in (weigh-in-screen.test.tsx) and lives in Settings; nothing of it is here.
// K-1590 (ADR-288, the chosen frame): what goes up next time, from the program's own targets; green is only a weight that goes up.
describe('next time', () => {
  const planned = (exerciseId: string, nextLoadKg?: number, nextReps?: number) => ({ exerciseId, baseSets: 3, sets: 3, reps: { min: 6, max: 10 }, targetRir: 1, nextLoadKg, nextReps });
  const done = (exerciseId: string, loadKg: number) => ({ exerciseId, best: { loadKg, reps: 8 }, change: 'SAME' as const });
  const withDay = (exercises: Schemas['PlannedExercise'][], summary: Partial<Schemas['WorkoutSummary']>) => {
    mockEnd = { ...READY, program: { ...PROGRAM, days: [{ ...DAY, exercises }] }, summary: { ...SUMMARY, marks: [], ...summary } };
  };

  test('each move whose next weight is over the one just lifted: its name, a green arrow and the set to come', async () => {
    withDay([planned('squat', 102.5, 6), planned('bench_press', 80, 9), planned('seated_row')], { moves: [done('squat', 100), done('bench_press', 80), done('seated_row', 55)] });
    await show();
    expect(await screen.findByText(t('workoutEnd.nextTime'))).toBeOnTheScreen();
    expect(screen.getAllByTestId('next-row')).toHaveLength(1);
    expect(screen.getByLabelText(t('workoutEnd.nextLabel', { move: 'Squat', set: '102.5 kg × 6' }))).toBeOnTheScreen();
    expect(screen.getByText('102.5 kg × 6')).toHaveStyle({ color: palettes.light.up });
  });

  test("a move not lifted today is not in it; a record that goes up is", async () => {
    withDay([planned('squat', 102.5, 6), planned('bench_press', 80, 9)], { moves: [done('squat', 100)], marks: [{ exerciseId: 'squat', kind: 'RECORD', loadKg: 100, reps: 8 }] });
    await show();
    expect(await screen.findByLabelText(t('workoutEnd.nextLabel', { move: 'Squat', set: '102.5 kg × 6' }))).toBeOnTheScreen();
    expect(screen.getAllByTestId('next-row')).toHaveLength(1);
  });

  test('nothing goes up, or the program is not read: no card', async () => {
    withDay([planned('squat', 97.5, 10)], { moves: [done('squat', 100)] });
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeOnTheScreen();
    expect(screen.queryByText(t('workoutEnd.nextTime'))).toBeNull();
    mockEnd = { ...READY, program: null, summary: { ...SUMMARY, moves: [done('squat', 100)] } };
    await screen.unmount();
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeOnTheScreen();
    expect(screen.queryByText(t('workoutEnd.nextTime'))).toBeNull();
  });
});

test('what went up is green (ADR-288, K-1590)', async () => {
  mockEnd = { ...READY, summary: { ...SUMMARY, moves: [{ exerciseId: 'squat', best: { loadKg: 100, reps: 8 }, change: 'LOAD', by: 2.5 }] } };
  await show();
  expect(await screen.findByText(t('workoutEnd.move.loadUp', { amount: '2.5 kg' }))).toHaveStyle({ color: palettes.light.up });
});

describe('no Apple Health ask at the end of a workout', () => {
  const original = { ...mockServices };
  afterEach(() => {
    for (const key of Object.keys(mockServices)) if (!(key in original)) delete (mockServices as Record<string, unknown>)[key];
  });

  test.each([
    ['never asked, Apple Health available', { asked: false }],
    ['asked at the first weigh-in already', { asked: true }],
  ])('%s: no card, no Continue, no Not now', async (_, { asked }) => {
    Object.assign(mockServices, {
      api: { PUT: jest.fn() },
      health: { available: true, requestRead: jest.fn() },
      consents: { granted: async (kind: string) => kind === 'HEALTH_DATA', remember: jest.fn(async () => {}) },
      healthAsk: { asked: async () => asked, markAsked: jest.fn(async () => {}), forget: jest.fn(async () => {}) },
      report: jest.fn(),
    });
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeTruthy();
    expect(screen.queryByTestId('health-jit')).toBeNull();
    expect(screen.queryByRole('header', { name: t('health.jit.title') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('health.jit.continue') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('health.jit.notNow') })).toBeNull();
  });
});

// K-1047 (ADR-070 Ek 2 #1): the screen has one primary, Done; Share is the alternative beside it.
describe('one primary (ADR-070 Ek 2 #1)', () => {
  const fill = (name: string) => StyleSheet.flatten(screen.getByRole('button', { name }).props.style)?.backgroundColor;
  const primaries = () => screen.getAllByRole('button').filter((b) => StyleSheet.flatten(b.props.style)?.backgroundColor === palettes.light.cta);

  // K1 (K-1243; ADR-094 Ek 2 › Uygulama #9, the founder chose "the calm flow"): Share is words under Done, not a filled secondary.
  // K1 (K-1590, ADR-288, the chosen frame): was Done filled and Share as words. The cards are on this screen, so Share is its action; Done stands beside it.
  test('with the cards, Share is the only primary, in the orange of the theme in force; Done is the secondary beside it', async () => {
    await show();
    await screen.findByText(t('workoutEnd.title'));
    expect(primaries().map((b) => b.props.accessibilityLabel)).toEqual([t('share.share')]);
    expect(fill(t('workoutEnd.done'))).toBe(palettes.light.surface);
    expect(fill(t('share.share'))).toBe(palettes.light.cta);
    // K1 (K-1585, ADR-288 §1): was "the fill is the accent". The action's fill and the action as words are two oranges now.
    expect(palettes.light.cta).toBe('#E9510F');
  });

  // K1 (K-1243): was "Done comes last, under Share". Done and Share stand at the foot of the screen, out of the scroll, Done first.
  test('Done and then Share stand at the foot of the screen, out of the scroll', async () => {
    await show();
    await screen.findByText(t('workoutEnd.title'));
    const dock = within(screen.getByTestId('end-dock'));
    const names = dock.getAllByRole('button').map((b) => b.props.accessibilityLabel);
    expect(names).toEqual([t('workoutEnd.done'), t('share.share')]);
    expect(within(screen.getByTestId('end-scroll')).queryByRole('button', { name: t('workoutEnd.done') })).toBeNull();
  });

  // 9c-7 (ADR-094 Ek 2 › Uygulama #9): the Sıcak defter roles on the celebration: the title in the serif, the mark and the week coral
  // (how far you came), the record on a sand card with its coral kicker, never a dark petrol block.
  test('the display title, the green mark, the week in the progress colour, the record on sand with a coral kicker', async () => {
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toHaveStyle({ fontFamily: tokens.face.display.fontFamily });
    expect(screen.getByTestId('hero-mark')).toHaveStyle({ backgroundColor: palettes.light.doneMark }); // K1 (K-1585): green is done (ADR-288)
    for (const seg of screen.getAllByTestId('segment-done')) expect(seg).toHaveStyle({ backgroundColor: palettes.light.progress });
    const record = screen.getAllByTestId('record')[0];
    expect(screen.getByText(t('workoutEnd.recordKicker'))).toHaveStyle({ color: palettes.light.progressText });
    expect(StyleSheet.flatten(record.parent?.props.style)?.backgroundColor).not.toBe(palettes.light.accentSoft);
  });

  test('not on the server yet: Try again is a secondary, and Done is still the one primary', async () => {
    mockEnd = { kind: 'pending' } as WorkoutEnd;
    await show();
    expect(await screen.findByText(t('workoutEnd.retry'))).toBeOnTheScreen();
    expect(fill(t('workoutEnd.retry'))).toBe(palettes.light.surface);
    expect(primaries().map((b) => b.props.accessibilityLabel)).toEqual([t('workoutEnd.done')]);
  });
});

// K-1217 (#725): the end of a workout looks at the rest of the day: one line of protein (the server's numbers) and the way to log a meal.
describe('the day goes on (K-1217)', () => {
  const WITH_PROTEIN: WorkoutEnd = { ...READY, protein: { eaten: 74, target: 175 } };

  test('"Protein: 74 / 175 g" from the server\'s numbers, and "Log a meal" opens the meal log', async () => {
    mockEnd = WITH_PROTEIN;
    await show();
    expect(await screen.findByText(t('workoutEnd.protein', { eaten: 74, target: 175 }))).toBeOnTheScreen();
    expect(screen.getByText('Protein: 74 / 175 g')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.logMeal') }));
    expect(mockPush).toHaveBeenCalledWith('/meal');
  });

  test('the protein line is read as words (not a slash) to VoiceOver, and the button is a button', async () => {
    mockEnd = WITH_PROTEIN;
    await show();
    expect(await screen.findByLabelText('Protein so far today: 74 of 175 grams')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log a meal' })).toBeOnTheScreen();
  });

  test('Done still goes back to the tabs', async () => {
    mockEnd = WITH_PROTEIN;
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: t('workoutEnd.done') }));
    expect(mockDismiss).toHaveBeenCalledWith('/train');
  });

  test('no protein read (no consent, no target, offline): neither the line nor the button; nothing made up', async () => {
    await show();
    expect(await screen.findByText(t('workoutEnd.title'))).toBeOnTheScreen();
    expect(screen.queryByText(/Protein:/)).toBeNull();
    expect(screen.queryByRole('button', { name: t('workoutEnd.logMeal') })).toBeNull();
  });

  test('coming back from the meal log reads the day again: the line shows the meal just logged', async () => {
    mockEnd = WITH_PROTEIN;
    await show();
    expect(await screen.findByText('Protein: 74 / 175 g')).toBeOnTheScreen();
    mockEnd = { ...READY, protein: { eaten: 110, target: 175 } };
    await act(async () => mockFocusBack());
    expect(await screen.findByText('Protein: 110 / 175 g')).toBeOnTheScreen();
  });
});

test("a new best with an added load says it is added, as every other screen does (K-1560)", async () => {
  const pullUp = { id: 'pull_up', load: 'BODYWEIGHT_PLUS_EXTERNAL', muscles: [], unilateral: false } as unknown as Move;
  mockEnd = { ...READY, summary: { ...SUMMARY, marks: [{ exerciseId: 'pull_up', kind: 'RECORD', loadKg: 2.5, reps: 8 }] }, moves: new Map([['pull_up', pullUp]]) };
  await show();
  expect(await onCard('workout')).toMatch(/\+2\.5 kg/);
});

describe('the finish note (K-1563, ADR-284 #4)', () => {
  const floorWith = (share: () => Promise<boolean> = async () => true) => {
    const view = { week: [], items: [], whole: true, notes: [{ id: 'door', text: 'Pushed the door. It said pull.' }] };
    const subscribe = () => () => undefined;
    setFloor({ subscribe, current: () => view, failed: () => false, read: async () => true, share } as unknown as Floor);
    setWall({ subscribe, isOn: () => true } as unknown as Wall);
  };
  afterEach(() => {
    setFloor(null);
    setWall(null);
  });

  test('is last, under what the person did, and Done works while it is being shared', async () => {
    floorWith(() => new Promise(() => undefined));
    await show();
    const page = within(await screen.findByTestId('end-scroll'));
    expect(page.getByTestId('finish-note')).toBeTruthy();
    const words = page.getAllByText(/./).map((node) => String(node.props.children));
    expect(words.indexOf(t('floor.finish.title'))).toBeGreaterThan(words.indexOf(t('workoutEnd.worked')));
    await fireEvent.press(screen.getByRole('button', { name: t('floor.finish.share') }));
    await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.done') }));
    expect(mockDismiss).toHaveBeenCalledWith('/train');
  });

  test('is not there while the finish has not reached the server', async () => {
    floorWith();
    mockEnd = { kind: 'pending' } as WorkoutEnd;
    await show();
    expect(await screen.findByText(t('workoutEnd.pending'))).toBeTruthy();
    expect(screen.queryByTestId('finish-note')).toBeNull();
  });
});

// K-422, moved here from the sheet before the finish (K-1585): the server takes a later finish with a note as the same finish and its note.
describe("the session's note", () => {
  const add = async () => fireEvent.press(await screen.findByRole('button', { name: t('workout.note.sessionAdd') }));
  const write = async (words: string) => {
    await add();
    await fireEvent.changeText(screen.getByLabelText(t('workout.note.session')), words);
    await fireEvent.press(screen.getByRole('button', { name: t('workoutEnd.saveNote') }));
  };

  test('one tap away, not a field that waits; saved, it goes as the same finish with the note, and is shown', async () => {
    await show();
    await screen.findByRole('button', { name: t('workout.note.sessionAdd') });
    expect(screen.queryByLabelText(t('workout.note.session'))).toBeNull();
    await write(' Slept 5 hours ');
    expect(mockQueue.record).toHaveBeenCalledTimes(1);
    expect(mockQueue.record.mock.calls[0][0]).toEqual({ kind: 'finish', clientId: expect.any(String), workoutClientId: 'w1', body: { ...FINISH, note: 'Slept 5 hours' } });
    expect(await screen.findByText('Slept 5 hours')).toBeOnTheScreen();
    expect(screen.queryByLabelText(t('workout.note.session'))).toBeNull();
  });

  // Seen on the simulator (29 Dec): the keyboard covered the whole field.
  test('the page moves up for the keyboard, and Save note takes the first tap with the keyboard open', async () => {
    await show();
    const page = screen.getByTestId('end-scroll').props;
    expect(page.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(page.keyboardShouldPersistTaps).toBe('handled');
  });

  test('only spaces is no note: nothing is sent', async () => {
    await show();
    await write('   ');
    expect(mockQueue.record).not.toHaveBeenCalled();
  });

  test('offline too: the finish is on the phone, so its note can be', async () => {
    mockEnd = { kind: 'pending' };
    await show();
    await write('Slept 5 hours');
    expect(mockQueue.record).toHaveBeenCalledTimes(1);
  });

  test('one the phone could not keep is said, and what was written stays', async () => {
    mockQueue.record.mockRejectedValueOnce(new Error('disk'));
    await show();
    await write('Slept 5 hours');
    expect(await screen.findByText(t('workoutEnd.noteFailed'))).toBeOnTheScreen();
    expect(screen.getByLabelText(t('workout.note.session')).props.value).toBe('Slept 5 hours');
  });
});
