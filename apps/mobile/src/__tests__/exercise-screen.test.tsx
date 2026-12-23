/**
 * A move's screen (K-418, ADR-017, K-1065): what the move is (equipment, kind), its cues as short bullets, the muscles it
 * works with the map, and the setup — seat, pad, grip — kept on this phone. No clips are promised: the "not filmed yet" card is gone.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

import type { components } from '@/api/schema';
import ExerciseScreen from '@/app/exercise';
import { t } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { drawingAreas } from '@/train/demo';
import { workoutParams } from '@/train/params';
import { palettes } from '@/theme/tokens';
import type { Move, TrainData } from '@/train/trainData';

type Schemas = components['schemas'];

let mockParams: { exercise?: string } = {};
// The drawing itself is the library's (SVG); what the screen hands it is what is tested.
type BodyData = ReadonlyArray<{ slug?: string; color?: string }>;
const mockBody = jest.fn((_props: { side?: string; data: BodyData; gender?: string }) => null);
jest.mock('react-native-body-highlighter', () => ({ __esModule: true, default: (props: { side?: string; data: BodyData; gender?: string }) => mockBody(props) }));
jest.mock('expo-router', () => ({ router: { back: jest.fn() }, useLocalSearchParams: () => mockParams }));
// The loop's player is native; what the screen sets on it and asks of it is what is tested.
const mockPlayer = { loop: false, muted: false, audioMixingMode: 'auto', play: jest.fn(), pause: jest.fn() };
jest.mock('expo-video', () => {
  const { View } = require('react-native');
  const { useRef } = require('react');
  return {
    // As the real hook: the setup runs once, when the player is made, not on every render.
    useVideoPlayer: (_source: unknown, setup?: (player: typeof mockPlayer) => void) => {
      const made = useRef(false);
      if (!made.current) {
        made.current = true;
        setup?.(mockPlayer);
      }
      return mockPlayer;
    },
    VideoView: (props: object) => <View testID="form-loop-video" {...props} />,
  };
});
let mockReduce = false;
jest.mock('@/theme/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));

const move = (id: string, extra: Partial<Schemas['Exercise']>): Schemas['Exercise'] => ({
  id,
  nameKey: `exercises.${id}.name`,
  kind: 'COMPOUND',
  muscles: [],
  alternatives: [],
  load: 'EXTERNAL',
  equipment: 'MACHINE',
  unilateral: false,
  setupFields: [],
  ...extra,
});
const CATALOG = [
  move('leg_press', { muscles: ['quads', 'glutes'], setupFields: ['seat_height', 'foot_position'] }),
  move('squat', { muscles: ['quads', 'glutes'], equipment: 'BARBELL', image: 'exercises/squat/form.webp' }),
  move('romanian_deadlift', { muscles: ['hamstrings'], equipment: 'BARBELL' }),
  move('future_move', { muscles: ['chest'], image: 'exercises/future_move/form.webp' }),
  move('lateral_raise', { kind: 'ISOLATION', muscles: ['side_delts'], equipment: 'DUMBBELL' }),
  move('bench_press', { muscles: ['chest'], equipment: 'BARBELL', image: 'exercises/bench_press/form.webp', loop: 'exercises/bench_press/loop.mp4' }),
  move('future_loop', { muscles: ['chest'], image: 'exercises/squat/form.webp', loop: 'exercises/future_loop/loop.mp4' }),
];
let mockSetups: Record<string, Record<string, string>> = {};
let mockOwn: Move[] = [];
const mockSave = jest.fn(async (id: string, values: Record<string, string>) => void (mockSetups[id] = values));
const mockData: TrainData = { program: { state: 'none' }, exercises: { state: 'ready', value: CATALOG }, kept: false };
let mockAsked: string[] = [];
const mockPUT = jest.fn(async (_path: string, init: { params: { path: { exerciseId: string } }; body: { muscles: string[] } }) => ({
  data: { ...mockOwn.find((m) => m.id === init.params.path.exerciseId), clientId: 'c1', muscles: init.body.muscles },
  response: new Response(null, { status: 200 }),
}));
const mockServices = {
  api: { PUT: mockPUT },
  // K-1384: the own moves already asked where they are felt.
  musclesAsked: { read: jest.fn(async () => mockAsked), mark: jest.fn(async (id: string) => void mockAsked.push(id)) },
  training: {
    saved: jest.fn(async () => undefined),
    read: async () => mockData,
    own: async () => mockOwn,
    setup: async (id: string) => mockSetups[id] ?? {},
    saveSetup: (id: string, values: Record<string, string>) => mockSave(id, values),
  },
  report: jest.fn(),
  // The figure drawn for the muscle map, from the profile's sex (ADR-037 › 49).
  bodyFigure: jest.fn(async () => 'male' as 'male' | 'female'),
};
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => 'METRIC' }));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { exercise: 'leg_press' };
  mockSetups = {};
  mockOwn = [];
  mockAsked = [];
});

// K-1384: an own move made before 1.0.2 names no muscles; its screen asks once where it is felt, as the session does.
describe('an own move with no muscles: asked once where it is felt', () => {
  const old: Move = { id: 'custom:1', nameKey: '', name: 'Landmine press', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] };
  const question = t('addMove.own.whereFor', { name: 'Landmine press' });
  beforeEach(() => {
    mockParams = { exercise: 'custom:1' };
    mockOwn = [old];
  });

  test('one tap gives it its muscles, and the line goes', async () => {
    await show();
    expect(await screen.findByText(question)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText(`${question} ${t('addMove.own.region.chest')}`));
    expect(mockPUT).toHaveBeenCalledWith('/v1/custom-exercises/{exerciseId}/muscles', {
      params: { path: { exerciseId: 'custom:1' } },
      body: { muscles: ['chest', 'front_delts', 'triceps'] },
    });
    expect(screen.queryByText(question)).toBeNull();
    expect(mockAsked).toEqual(['custom:1']);
  });

  test('"Not now" sends nothing; asked in the session already, it is not asked here', async () => {
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: t('addMove.own.notNow') }));
    expect(mockPUT).not.toHaveBeenCalled();
    expect(mockAsked).toEqual(['custom:1']);
    await screen.unmount();
    await show();
    await screen.findByText('Landmine press');
    expect(screen.queryByText(question)).toBeNull();
  });
});

const show = () =>
  render(
    <ThemeProvider>
      <ExerciseScreen />
    </ThemeProvider>,
  );
const seat = () => screen.getByLabelText(t('exerciseSetup.seat_height.label'));

test("the setup first, saved on the phone and there when the move is opened again", async () => {
  await show();
  expect(await screen.findByText(t('demo.setup'))).toBeOnTheScreen();
  await fireEvent.changeText(seat(), '4');
  await fireEvent.changeText(screen.getByLabelText(t('exerciseSetup.foot_position.label')), 'high');
  await fireEvent.press(screen.getByRole('button', { name: t('demo.save') }));
  expect(mockSave).toHaveBeenCalledWith('leg_press', { seat_height: '4', foot_position: 'high' });
  expect(await screen.findByText(t('demo.saved'))).toBeOnTheScreen();
  await screen.unmount();
  await show();
  expect((await screen.findByLabelText(t('exerciseSetup.seat_height.label'))).props.value).toBe('4');
});

// K1 (K-1372, ADR-171): was "its own three cues as short bullets". The screen now says how to do the move: four numbered steps and its two
// common mistakes (the three cues stay in the move picker's preview); the first muscle is said as the target.
test('what the move is, how to do it in four numbered steps, its two common mistakes, the target muscle first; no clips card, no paragraph', async () => {
  await show();
  expect(await screen.findByText(t('ownMove.equipments.MACHINE'))).toBeOnTheScreen();
  expect(screen.getByText(t('demo.kind.COMPOUND'))).toBeOnTheScreen();
  const howTo = within(screen.getByTestId('how-to'));
  expect(howTo.getByText(t('demo.howTo'))).toBeOnTheScreen();
  for (const [at, step] of ['step1', 'step2', 'step3', 'step4'].entries()) {
    expect(howTo.getByLabelText(t('demo.stepLabel', { number: at + 1, text: t(`exercises.leg_press.${step}`) }))).toBeOnTheScreen();
  }
  const mistakes = within(screen.getByTestId('mistakes'));
  for (const key of ['mistake1', 'mistake2']) expect(mistakes.getByText(t(`exercises.leg_press.${key}`))).toBeOnTheScreen();
  expect(screen.queryByText(t('demo.tip.fullRange'))).toBeNull();
  expect(screen.queryByText(t('demo.tips'))).toBeNull(); // the cues are not said again: the steps say it
  expect(within(screen.getByTestId('target-muscle')).getByText(t('demo.targetPill', { muscle: t('demo.muscle.quads') }))).toBeOnTheScreen();
  expect(screen.getByText(t('demo.muscle.glutes'))).toBeOnTheScreen();
  expect(screen.queryByText(/film/i)).toBeNull();
});

test('the way back is the system header: the screen draws no Done of its own', async () => {
  await show();
  await screen.findByText(t('exercises.leg_press.step1'));
  expect(screen.queryByRole('button', { name: t('history.done') })).toBeNull();
});

test("a move with nothing to set: no setup card; it says its own steps, not leg press's", async () => {
  mockParams = { exercise: 'lateral_raise' };
  await show();
  expect(await screen.findByText(t('exercises.lateral_raise.step1'))).toBeOnTheScreen();
  expect(screen.queryByText(t('demo.setup'))).toBeNull();
  expect(screen.queryByText(t('exercises.leg_press.step1'))).toBeNull();
});

test('a move not in the catalog on this phone says so', async () => {
  mockParams = { exercise: 'zercher_squat' };
  await show();
  expect(await screen.findByText(t('demo.unknown'))).toBeOnTheScreen();
});

test("the user's own move: its name and the tips for its kind; no muscles were asked of it, none said", async () => {
  mockOwn = [
    { id: 'custom:1', nameKey: '', name: 'Landmine press', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] },
  ];
  mockParams = { exercise: 'custom:1' };
  await show();
  expect(await screen.findByText('Landmine press')).toBeOnTheScreen();
  expect(screen.getByText(t('demo.tip.lastRep'))).toBeOnTheScreen();
  expect(screen.queryByText(t('demo.muscles'))).toBeNull();
  expect(screen.queryByText(t('demo.unknown'))).toBeNull();
});

test('one field changed of a saved setup: the others are kept; "Saved." goes at the next change', async () => {
  mockSetups = { leg_press: { seat_height: '4', foot_position: 'high' } };
  await show();
  await fireEvent.changeText(await screen.findByLabelText(t('exerciseSetup.foot_position.label')), 'low');
  await fireEvent.press(screen.getByRole('button', { name: t('demo.save') }));
  expect(mockSave).toHaveBeenCalledWith('leg_press', { seat_height: '4', foot_position: 'low' });
  expect(await screen.findByText(t('demo.saved'))).toBeOnTheScreen();
  await fireEvent.changeText(seat(), '5');
  expect(screen.queryByText(t('demo.saved'))).toBeNull();
});

test('a save that fails says nothing of being saved, and is reported', async () => {
  mockSave.mockImplementationOnce(async () => {
    throw new Error('disk');
  });
  await show();
  await fireEvent.changeText(await screen.findByLabelText(t('exerciseSetup.seat_height.label')), '4');
  await fireEvent.press(screen.getByRole('button', { name: t('demo.save') }));
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'Error' });
  expect(screen.queryByText(t('demo.saved'))).toBeNull();
});

test('an own move: its equipment and kind, and no clips promised', async () => {
  mockOwn = [
    { id: 'custom:1', nameKey: '', name: 'Landmine press', kind: 'COMPOUND', muscles: [], alternatives: [], load: 'EXTERNAL', equipment: 'BARBELL', unilateral: false, setupFields: [] },
  ];
  mockParams = { exercise: 'custom:1' };
  await show();
  expect(await screen.findByText('Landmine press')).toBeOnTheScreen();
  expect(screen.getByText(t('ownMove.equipments.BARBELL'))).toBeOnTheScreen();
  expect(screen.queryByText(/film/i)).toBeNull();
});

test('every muscle the catalog may name has its words; the back muscles are muscles of the catalog', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  const text = fs.readFileSync(path.join(__dirname, '../../../../data/muscles.yaml'), 'utf8');
  const muscles = [...text.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]);
  expect(muscles.length).toBeGreaterThan(0);
  expect(muscles.filter((m) => t(`demo.muscle.${m}`).startsWith('[missing'))).toEqual([]);
  expect(workoutParams.backMuscles.filter((m) => !muscles.includes(m))).toEqual([]);
});

test('the muscle map: front and back, the move\'s areas marked; a move with no muscles has none', async () => {
  await show();
  await screen.findByText(t('exercises.leg_press.step1'));
  const sides = mockBody.mock.calls.map(([props]) => props.side);
  expect(new Set(sides)).toEqual(new Set(['front', 'back']));
  // Every area of the drawing is coloured from the theme (the drawing's own grey is not): the move's in the accent.
  const data = mockBody.mock.calls.at(-1)?.[0].data ?? [];
  const accent = palettes.light.accent;
  expect(data.filter((d) => d.color === accent).map((d) => d.slug)).toEqual(['quadriceps', 'gluteal']);
  expect(data.filter((d) => d.color !== accent).every((d) => d.color === palettes.light.mapBody)).toBe(true);
  expect(data.map((d) => d.slug)).toEqual(expect.arrayContaining(['head', 'chest', 'upper-back']));
  expect(screen.getByLabelText(t('demo.mapLabel', { muscles: `${t('demo.muscle.quads')}, ${t('demo.muscle.glutes')}` }))).toBeOnTheScreen();
});

test('every catalog muscle has an area on the drawing', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  const text = fs.readFileSync(path.join(__dirname, '../../../../data/muscles.yaml'), 'utf8');
  const muscles = [...text.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]);
  expect(muscles.filter((m) => (workoutParams.muscleMapAreas[m] ?? []).length === 0)).toEqual([]);
  // And every area named is one the drawing has: a typo would leave a muscle silently uncoloured.
  const drawing = new Set(drawingAreas());
  expect(Object.values(workoutParams.muscleMapAreas).flat().filter((area) => !drawing.has(area))).toEqual([]);
});

describe('the figure follows the profile (ADR-037 › 49)', () => {
  test("the profile's sex: a female figure, every one of its areas coloured", async () => {
    mockServices.bodyFigure.mockResolvedValueOnce('female');
    await show();
    await screen.findByText(t('exercises.leg_press.step1'));
    await act(async () => {});
    const last = mockBody.mock.calls.at(-1)?.[0];
    expect(last?.gender).toBe('female');
    expect(new Set((last?.data ?? []).map((d) => d.slug))).toEqual(new Set(drawingAreas('female')));
  });

  test('not known (offline, never read): the figure drawn until now', async () => {
    mockServices.bodyFigure.mockRejectedValueOnce(new Error('kv'));
    await show();
    await screen.findByText(t('exercises.leg_press.step1'));
    await act(async () => {});
    expect(mockBody.mock.calls.at(-1)?.[0].gender).toBe('male');
  });

  test('every area named for a muscle is on the female drawing too', () => {
    const drawing = new Set(drawingAreas('female'));
    expect(Object.values(workoutParams.muscleMapAreas).flat().filter((area) => !drawing.has(area))).toEqual([]);
  });
});

test('the drawn form image (ADR-091 #4) is shown above the cues when the server gives it', async () => {
  mockParams = { exercise: 'squat' };
  await show();
  const image = await screen.findByLabelText(t('demo.formImage', { exercise: t('exercises.squat.name') }));
  expect(image).toBeOnTheScreen();
  expect(screen.getByTestId('form-image')).toBe(image);
  // Above the steps (K1, K-1372: was "above the Key cues heading"): the image comes before "How to do it" in the tree.
  const order = screen.toJSON() as unknown;
  const flat = JSON.stringify(order);
  expect(flat.indexOf('form-image')).toBeGreaterThan(-1);
  expect(flat.indexOf('form-image')).toBeLessThan(flat.indexOf(t('demo.howTo')));
});

test('no image when the server gives none (its review has not passed)', async () => {
  mockParams = { exercise: 'romanian_deadlift' };
  await show();
  expect(await screen.findByText(t('demo.howTo'))).toBeOnTheScreen();
  expect(screen.queryByTestId('form-image')).toBeNull();
});

test('no image when this build has no file for the path the server names', async () => {
  mockParams = { exercise: 'future_move' };
  await show();
  expect(await screen.findByText(t('demo.tips'))).toBeOnTheScreen();
  expect(screen.queryByTestId('form-image')).toBeNull();
});

describe('the loop clip (ADR-091 Ek 6)', () => {
  beforeEach(() => {
    mockReduce = false;
    Object.assign(mockPlayer, { loop: false, muted: false, audioMixingMode: 'auto' });
    mockPlayer.play.mockClear();
    mockPlayer.pause.mockClear();
  });

  test('plays in place of the image, silent, looping, without stopping the music the user is playing', async () => {
    mockParams = { exercise: 'bench_press' };
    await show();
    expect(await screen.findByLabelText(t('demo.formLoop', { exercise: t('exercises.bench_press.name') }))).toBeOnTheScreen();
    expect(screen.queryByTestId('form-image')).toBeNull();
    expect(mockPlayer).toMatchObject({ loop: true, muted: true, audioMixingMode: 'mixWithOthers' });
    expect(mockPlayer.play).toHaveBeenCalled();
    const flat = JSON.stringify(screen.toJSON());
    expect(flat.indexOf('form-loop')).toBeLessThan(flat.indexOf(t('demo.howTo')));
  });

  test('can be paused and played again, and the button says which it does', async () => {
    mockParams = { exercise: 'bench_press' };
    await show();
    await fireEvent.press(await screen.findByLabelText(t('demo.loopPause')));
    expect(mockPlayer.pause).toHaveBeenCalledTimes(1);
    await fireEvent.press(await screen.findByLabelText(t('demo.loopPlay')));
    expect(mockPlayer.play).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText(t('demo.loopPause'))).toBeOnTheScreen();
  });

  test('with Reduce Motion on, the still image stands instead and nothing plays', async () => {
    mockReduce = true;
    mockParams = { exercise: 'bench_press' };
    await show();
    expect(await screen.findByTestId('form-image')).toBeOnTheScreen();
    expect(screen.queryByTestId('form-loop')).toBeNull();
    expect(mockPlayer.play).not.toHaveBeenCalled();
  });

  test('a loop this build has no file for leaves the image', async () => {
    mockParams = { exercise: 'future_loop' };
    await show();
    expect(await screen.findByTestId('form-image')).toBeOnTheScreen();
    expect(screen.queryByTestId('form-loop')).toBeNull();
  });
});

