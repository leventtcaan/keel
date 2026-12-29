/**
 * Cardio on the Train tab, one flow "Plan / Done" (K-1274, ADR-098 #2 and #4, ADR-074): the planned cardio row of today's card
 * has a Done that logs it once, with Undo; after it, one line says where it goes. That is what the record does (ProgramController
 * cardioThisWeek, CardioWeek, ReturnService): it counts in the week's cardio tally and the return screen, and nowhere else, so
 * the line says the week's cardio and that food and the week's call stay as they are (U1). The sheet "+ > Cardio" is gone: one
 * record, one flow (the workout's last step is the same Plan / Done at the moment of the workout, through the same function).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as fs from 'fs';
import * as path from 'path';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import { CardioRow } from '@/train/CardioRow';

type Schemas = components['schemas'];

const DAY = '2026-09-29'; // a Tuesday
const cardio = (over: Partial<Schemas['ProgramCardio']> = {}): Schemas['ProgramCardio'] => ({
  source: 'GENERATED',
  minutes: 30,
  sessionsPerWeek: 3,
  sessions: [{ weekday: 'TUESDAY', place: 'AFTER_LIFT' }],
  doneThisWeek: 0,
  afterLiftOverLine: false,
  ...over,
});
const programOf = (c: Schemas['ProgramCardio'] | undefined): Schemas['Program'] => ({ id: 'p', source: 'GENERATED', days: [], ...(c === undefined ? {} : { cardio: c }) });
const session = (over: Partial<Schemas['CardioSession']> = {}): Schemas['CardioSession'] => ({ id: 'srv-1', clientId: 'c-1', day: DAY, minutes: 30, source: 'MANUAL', ...over });

let seq = 0;
const local = (body: { clientId: string; day: string; minutes: number; source: string }): LocalRecord => ({
  seq: ++seq,
  clientId: body.clientId,
  kind: 'cardio',
  parentClientId: null,
  body,
  state: 'PENDING',
  serverId: null,
  serverBody: null,
  errorCode: null,
});

const mockServices = {
  api: { DELETE: jest.fn(async (_path: string, _init?: unknown) => ({ response: new Response(null, { status: 204 }) })) },
  queue: { record: jest.fn(async (_record: { kind: string; body: { clientId: string } }) => true) },
  takeBack: jest.fn(async (_clientId: string, _remove: (serverId: string) => Promise<number>, _known?: string): Promise<'taken' | 'conflict' | 'offline'> => 'taken'),
  report: jest.fn(),
};
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));

const onChanged = jest.fn();
type Show = { program?: Schemas['Program']; kept?: boolean; records?: LocalRecord[]; short?: boolean; date?: string };
async function show({ program = programOf(cardio()), kept = false, records = [], short = false, date = DAY }: Show = {}) {
  await render(
    <ThemeProvider scheme="light">
      <CardioRow program={program} kept={kept} records={records} date={date} short={short} onChanged={onChanged} />
    </ThemeProvider>,
  );
  await act(async () => {});
}
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const doneButton = () => screen.queryByRole('button', { name: t('train.cardioDoneLabel', { minutes: 30 }) });
const undoLabel = t('workout.cardio.undoLabel');
const goes = () => screen.queryByText(t('train.cardioGoes'));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Plan: the row of the cardio the program plans today', () => {
  test('the plan: its name, where it goes, its minutes, and Done', async () => {
    await show();
    expect(screen.getByText(t('train.cardio'))).toBeOnTheScreen();
    expect(screen.getByText(t('train.cardioAfter'))).toBeOnTheScreen();
    expect(screen.getByText(t('train.cardioMinutes', { minutes: 30 }))).toBeOnTheScreen();
    expect(doneButton()).toBeOnTheScreen();
    expect(goes()).toBeNull();
  });

  test('an easy day with no weights has its cardio too; the short version says it is optional', async () => {
    await show({ program: programOf(cardio({ sessions: [{ weekday: 'TUESDAY', place: 'OFF_DAY_LOW_INTENSITY' }] })) });
    expect(screen.getByText(t('train.cardioOffDay'))).toBeOnTheScreen();
    expect(doneButton()).toBeOnTheScreen();
    await screen.unmount();
    await show({ short: true });
    expect(screen.getByText(t('train.cardioOptional'))).toBeOnTheScreen();
  });

  test('no row where the program plans none today: no cardio, turned off, another weekday', async () => {
    for (const program of [
      programOf(undefined),
      programOf(cardio({ sessionsPerWeek: 0, sessions: [] })),
      programOf(cardio({ sessions: [{ weekday: 'THURSDAY', place: 'AFTER_LIFT' }] })),
    ]) {
      await show({ program });
      expect(screen.queryByText(t('train.cardio'))).toBeNull();
      expect(screen.queryByRole('button', { name: /cardio/i })).toBeNull();
      await screen.unmount();
    }
  });
});

describe('Done: one record, kept once, with Undo', () => {
  test('Done keeps a typed session of today with the plan\'s minutes; the row says it is done and where it goes', async () => {
    await show();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    expect(mockServices.queue.record).toHaveBeenCalledTimes(1);
    expect(mockServices.queue.record).toHaveBeenCalledWith({ kind: 'cardio', body: { clientId: expect.any(String), day: DAY, minutes: 30, source: 'MANUAL' } });
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 30 }))).toBeOnTheScreen();
    expect(goes()).toBeOnTheScreen();
    expect(doneButton()).toBeNull();
    expect(screen.getByRole('button', { name: undoLabel })).toBeOnTheScreen();
    expect(onChanged).toHaveBeenCalled();
  });

  test('two taps in one moment keep one session', async () => {
    await show();
    const done = doneButton()!;
    await fireEvent.press(done);
    await fireEvent.press(done);
    await act(async () => {});
    expect(mockServices.queue.record).toHaveBeenCalledTimes(1);
  });

  test('a session the phone could not keep says so, stays plan, and the try again is the same session', async () => {
    mockServices.queue.record.mockRejectedValueOnce(Object.assign(new Error('disk'), { name: 'StoreFailed' }));
    await show();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    expect(screen.getByText(t('workout.cardio.failed'))).toBeOnTheScreen();
    expect(doneButton()).toBeOnTheScreen();
    expect(goes()).toBeNull();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    const ids = mockServices.queue.record.mock.calls.map(([r]) => r.body.clientId);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 30 }))).toBeOnTheScreen();
  });

  test('Undo takes it back by its clientId, and the row is the plan again, said once', async () => {
    await show();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    const [{ body }] = mockServices.queue.record.mock.calls[0] as [{ body: { clientId: string } }];
    await press(undoLabel);
    expect(mockServices.takeBack).toHaveBeenCalledWith(body.clientId, expect.any(Function), undefined);
    expect(screen.getByText(t('workout.cardio.undoneSaid'))).toBeOnTheScreen();
    expect(doneButton()).toBeOnTheScreen();
    expect(goes()).toBeNull();
  });

  test('an Undo that comes too late says so and the cardio stays logged', async () => {
    mockServices.takeBack.mockResolvedValueOnce('conflict');
    await show();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    await press(undoLabel);
    expect(screen.getByText(t('workout.cardio.undoLate'))).toBeOnTheScreen();
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 30 }))).toBeOnTheScreen();
  });

  test('an Undo that could not reach the server says so', async () => {
    mockServices.takeBack.mockResolvedValueOnce('offline');
    await show();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    await press(undoLabel);
    expect(screen.getByText(t('cardioLog.undoFailed'))).toBeOnTheScreen();
  });
});

test('the button names the action, not a status (K-1558): "Log it", in what is seen and in what is said', async () => {
  await show();
  expect(doneButton()).toHaveTextContent('Log it');
  expect(doneButton()?.props.accessibilityLabel).toBe('Log it: cardio, 30 min');
});

describe('what is on record already is shown as done, never asked again (K-1019)', () => {
  test('the server\'s typed record: done with its minutes, the line, Undo by its id', async () => {
    await show({ program: programOf(cardio({ loggedToday: session({ minutes: 45 }) })) });
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 45 }))).toBeOnTheScreen();
    expect(goes()).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Log it: cardio/ })).toBeNull();
    await press(undoLabel);
    expect(mockServices.takeBack).toHaveBeenCalledWith('c-1', expect.any(Function), 'srv-1');
  });

  test('Apple Health\'s record is the watch\'s: done, nothing to undo, nothing to log', async () => {
    await show({ program: programOf(cardio({ loggedToday: session({ source: 'APPLE_HEALTH', minutes: 40 }) })) });
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 40 }))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: undoLabel })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Log it: cardio/ })).toBeNull();
  });

  test('one typed on this phone and not on the server yet is today\'s; another day\'s is not; a kept copy says nothing of today', async () => {
    await show({ records: [local({ clientId: 'c-9', day: DAY, minutes: 25, source: 'MANUAL' })] });
    expect(screen.getByText(t('workout.cardio.loggedSaid', { minutes: 25 }))).toBeOnTheScreen();
    await screen.unmount();
    await show({ records: [local({ clientId: 'c-8', day: '2026-09-28', minutes: 25, source: 'MANUAL' })] });
    expect(doneButton()).toBeOnTheScreen();
    await screen.unmount();
    await show({ kept: true, program: programOf(cardio({ loggedToday: session({ minutes: 45 }) })) });
    expect(doneButton()).toBeOnTheScreen();
  });
});

describe('where it goes (U1): said as the code does it', () => {
  test('the line names the week\'s cardio and says food and the week\'s call stay; it promises nothing else', () => {
    const line = t('train.cardioGoes');
    expect(line).toMatch(/this week's cardio/i);
    expect(line).toMatch(/food/i);
    expect(line).toMatch(/weekly update/i); // K1 (K-1591, ADR-286 #1): was /call/i
    expect(line).not.toMatch(/burn|calorie|kcal|budget|earn|extra/i);
  });
});

describe('one record, one flow', () => {
  const SRC = path.resolve(__dirname, '..');
  const files = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
  const sources = files(SRC).filter((f) => !f.includes('__tests__') && !f.endsWith('schema.ts'));

  test('the cardio sheet is gone: no /cardio route, nothing opens it', () => {
    expect(fs.existsSync(path.join(SRC, 'app/cardio.tsx'))).toBe(false);
    for (const file of sources) {
      const text = fs.readFileSync(file, 'utf8');
      expect(`${path.relative(SRC, file)}: ${/['"]\/cardio['"]/.test(text)}`).toMatch(/: false$/);
      expect(`${path.relative(SRC, file)}: ${/name="cardio"/.test(text)}`).toMatch(/: false$/);
    }
  });

  test('a cardio record is made in one place (train/cardioLog.ts), for the row and for the workout\'s last step', () => {
    const writers = sources.filter((f) => /record\(\{\s*kind:\s*'cardio'/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f));
    expect(writers).toEqual(['train/cardioLog.ts']);
  });
});
