/**
 * Cardio as the workout's last move, one flow (ADR-200 #3-#6, K-1401): the row offers the kind logged last and keeps it with
 * Done; Change opens the sheet with kind, minutes and the talk test, and Save keeps them through the one record place; a day
 * the plan has none offers "Log it", and cardio turned off offers nothing anywhere; what is on record says the week's count
 * and where it goes, and a talk test said too hard or too easy gets the pace for next time (G2 K-33). No incline, no speed.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import CardioLogScreen from '@/app/cardio-log';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import type { LocalRecord } from '@/sync/store';
import { ThemeProvider } from '@/theme/theme';
import { CARDIO_KINDS, cardioOff, effortNote, startingKind, weekCount } from '@/train/cardioKinds';
import { CardioChoices, type CardioPick } from '@/train/CardioChoices';
import { CardioExtra, CardioRow } from '@/train/CardioRow';
import { CardioEditor } from '@/train/CardioEditor';
import { CardioStep } from '@/train/CardioStep';
import { cardioLine } from '@/train/programLines';

type Schemas = components['schemas'];

const DAY = '2026-09-29'; // a Tuesday
const cardio = (over: Partial<Schemas['ProgramCardio']> = {}): Schemas['ProgramCardio'] => ({
  source: 'GENERATED',
  minutes: 30,
  sessionsPerWeek: 3,
  sessions: [{ weekday: 'TUESDAY', place: 'AFTER_LIFT' }],
  doneThisWeek: 1,
  loggedDays: ['2026-09-28'],
  afterLiftOverLine: false,
  ...over,
});
const programOf = (c: Schemas['ProgramCardio'] | undefined): Schemas['Program'] => ({ id: 'p', source: 'GENERATED', days: [], ...(c === undefined ? {} : { cardio: c }) });

const mockPut = jest.fn(async (_path: string, _init: unknown) => ({ data: programOf(cardio({ source: 'USER', sessionsPerWeek: 0, sessions: [] })), response: new Response(null, { status: 200 }) }));
let mockProgram: Schemas['Program'] = programOf(cardio({ lastKind: 'BIKE' }));
let mockRecords: LocalRecord[] = [];
const mockServices = {
  api: { DELETE: jest.fn(async () => ({ response: new Response(null, { status: 204 }) })), PUT: (path: string, init: unknown) => mockPut(path, init) },
  queue: { record: jest.fn(async (_record: { kind: string; body: Record<string, unknown> }) => true) },
  takeBack: jest.fn(async () => 'taken' as const),
  report: jest.fn(),
  training: { read: async () => ({ program: { state: 'ready', value: mockProgram }, exercises: { state: 'ready', value: [] }, kept: false }) },
  workoutRecords: async (): Promise<LocalRecord[]> => mockRecords,
};
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices }));
const mockBack = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = { day: DAY, minutes: '30', place: 'AFTER_LIFT' };
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (...args: unknown[]) => mockPush(...args) },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => effect(), [effect]);
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockProgram = programOf(cardio({ lastKind: 'BIKE' }));
  mockRecords = [];
  mockParams = { day: DAY, minutes: '30', place: 'AFTER_LIFT' };
});

const themed = (node: React.ReactElement) => render(<ThemeProvider scheme="light">{node}</ThemeProvider>);
const settle = () => act(async () => {});
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
};
const local = (body: Record<string, unknown>): LocalRecord => ({
  seq: 1,
  clientId: String(body.clientId),
  kind: 'cardio',
  parentClientId: null,
  body,
  state: 'PENDING',
  serverId: null,
  serverBody: null,
  errorCode: null,
});

describe('what it was and how it felt (cardioKinds)', () => {
  test('the kinds have no machine settings, and the next session starts from the kind logged last', () => {
    expect(CARDIO_KINDS).toEqual(['BIKE', 'WALK', 'WALK_OUTSIDE', 'ROWER', 'STAIRS', 'CROSS_TRAINER', 'OTHER']);
    expect(startingKind(programOf(cardio({ lastKind: 'ROWER' })))).toBe('ROWER');
    expect(startingKind(programOf(cardio()))).toBeUndefined();
    // A session typed here and not read back is newer; with no cardio in the program the phone's records are all there is.
    expect(startingKind(programOf(cardio({ lastKind: 'ROWER' })), [local({ clientId: 'c', day: DAY, minutes: 20, source: 'MANUAL', kind: 'STAIRS' })])).toBe('STAIRS');
    expect(startingKind(programOf(undefined), [local({ clientId: 'c', day: DAY, minutes: 20, source: 'MANUAL', kind: 'WALK_OUTSIDE' })])).toBe('WALK_OUTSIDE');
    for (const kind of CARDIO_KINDS) expect(t(`cardio.kind.${kind}`)).not.toMatch(/incline|speed|level|km\/h|mph/i);
  });

  test('the talk test: too hard is slower next time, too easy brisker, the pace nothing (G2 K-33)', () => {
    expect(effortNote('FEW_WORDS')).toBe('cardio.effortNote.slower');
    expect(effortNote('FULL_SENTENCES')).toBe('cardio.effortNote.brisker');
    expect(effortNote('SHORT_SENTENCES')).toBeNull();
    expect(effortNote(undefined)).toBeNull();
  });

  test("the week's count: the server's days, today once more when it is not among them yet; none without a target", () => {
    expect(weekCount(programOf(cardio()), DAY, true)).toEqual({ done: 2, of: 3 });
    expect(weekCount(programOf(cardio({ doneThisWeek: 2, loggedDays: ['2026-09-28', DAY] })), DAY, true)).toEqual({ done: 2, of: 3 });
    expect(weekCount(programOf(cardio()), DAY, false)).toEqual({ done: 1, of: 3 });
    expect(weekCount(programOf(cardio({ sessionsPerWeek: 0, sessions: [] })), DAY, true)).toBeNull();
    // A copy of last week's program (offline on a Monday): last week's days are not this week's.
    expect(weekCount(programOf(cardio({ doneThisWeek: 2, loggedDays: ['2026-09-26', '2026-09-27'] })), '2026-09-28', true)).toEqual({ done: 1, of: 3 });
    expect(weekCount(programOf(undefined), DAY, true)).toBeNull();
  });

  test('off is the person\'s own plan with no session; no default is not off', () => {
    expect(cardioOff(programOf(cardio({ source: 'USER', sessionsPerWeek: 0, sessions: [] })))).toBe(true);
    expect(cardioOff(programOf(undefined))).toBe(false);
    expect(cardioOff(programOf(cardio()))).toBe(false);
  });
});

describe("the Train card's row, the workout's last move", () => {
  test('the kind logged last names it, and Done keeps it with the plan\'s minutes', async () => {
    await themed(<CardioRow program={mockProgram} kept={false} records={[]} date={DAY} short={false} onChanged={jest.fn()} />);
    await settle();
    expect(screen.getByText('Bike')).toBeOnTheScreen();
    await press(t('train.cardioDoneLabel', { minutes: 30 }));
    expect(mockServices.queue.record).toHaveBeenCalledWith({ kind: 'cardio', body: { clientId: expect.any(String), day: DAY, minutes: 30, source: 'MANUAL', kind: 'BIKE' } });
    expect(screen.getByText(t('cardio.loggedKind', { kind: 'Bike', minutes: 30 }))).toBeOnTheScreen();
    expect(screen.getByText(t('cardio.weekCount', { done: 2, of: 3 }))).toBeOnTheScreen();
    expect(screen.getByText(t('train.cardioGoes'))).toBeOnTheScreen();
  });

  test('Change opens the cardio sheet for today, with the plan\'s minutes and place', async () => {
    const onOpen = jest.fn();
    await themed(<CardioRow program={mockProgram} kept={false} records={[]} date={DAY} short={false} onChanged={jest.fn()} onOpen={onOpen} />);
    await settle();
    await press(t('cardio.changeLabel'));
    expect(onOpen).toHaveBeenCalledWith({ pathname: '/cardio-log', params: { day: DAY, minutes: '30', place: 'AFTER_LIFT' } });
  });

  test('a session logged too hard says the pace for next time', async () => {
    const records = [local({ clientId: 'c-1', day: DAY, minutes: 30, source: 'MANUAL', kind: 'ROWER', effort: 'FEW_WORDS' })];
    await themed(<CardioRow program={mockProgram} kept={false} records={records} date={DAY} short={false} onChanged={jest.fn()} />);
    await settle();
    expect(screen.getByText(t('cardio.loggedKind', { kind: 'Rower', minutes: 30 }))).toBeOnTheScreen();
    expect(screen.getByText(t('cardio.effortNote.slower'))).toBeOnTheScreen();
  });

  test("where it goes, as the code does it: the call reads the weight trend, cardio is not added to the food (ADR-200 #5)", () => {
    const line = t('train.cardioGoes');
    expect(line).toMatch(/weight trend/);
    expect(line).toMatch(/isn't added to your food/);
  });
});

describe('a day the plan has none: an extra session (ADR-200 #6)', () => {
  test('"Log it" opens the sheet with no plan; a planned day and cardio turned off have none', async () => {
    const onOpen = jest.fn();
    await themed(<CardioExtra program={programOf(cardio({ sessions: [{ weekday: 'THURSDAY', place: 'AFTER_LIFT' }] }))} kept={false} records={[]} date={DAY} onChanged={jest.fn()} onOpen={onOpen} />);
    await settle();
    expect(screen.getByText(t('cardio.extraAsk'))).toBeOnTheScreen();
    await press(t('cardio.extraLabel'));
    expect(onOpen).toHaveBeenCalledWith({ pathname: '/cardio-log', params: { day: DAY, minutes: '', place: '' } });
    await screen.unmount();

    for (const program of [mockProgram, programOf(cardio({ source: 'USER', sessionsPerWeek: 0, sessions: [] }))]) {
      await themed(<CardioExtra program={program} kept={false} records={[]} date={DAY} onChanged={jest.fn()} />);
      await settle();
      expect(screen.queryByText(t('cardio.extraAsk'))).toBeNull();
      await screen.unmount();
    }
  });

  test('a week off shows no plan, but a session done can still be logged', async () => {
    await themed(<CardioExtra program={mockProgram} kept={false} records={[]} date={DAY} onChanged={jest.fn()} restWeek />);
    await settle();
    expect(screen.getByRole('button', { name: t('cardio.extraLabel') })).toBeOnTheScreen();
  });

  test('with no default cardio at all (very active work) a session can still be logged', async () => {
    await themed(<CardioExtra program={programOf(undefined)} kept={false} records={[]} date={DAY} onChanged={jest.fn()} />);
    await settle();
    expect(screen.getByRole('button', { name: t('cardio.extraLabel') })).toBeOnTheScreen();
  });
});

describe('the cardio sheet', () => {
  const show = async () => {
    await themed(<CardioLogScreen />);
    await settle();
  };

  test('starts from the kind logged last and the plan\'s minutes; Save keeps the kind, minutes and talk test picked', async () => {
    await show();
    expect(screen.getByRole('button', { name: 'Bike', selected: true })).toBeOnTheScreen();
    await press('Rower');
    await press(t('programEditor.moreLabel', { what: t('editProgram.cardio.minutesLabel') }));
    await fireEvent.press(screen.getByRole('radio', { name: t('cardio.effortLabel', { effort: t('cardio.effort.FEW_WORDS'), note: t('cardio.effortHard') }) }));
    await settle();
    await press(t('cardio.save', { minutes: 35 }));
    expect(mockServices.queue.record).toHaveBeenCalledWith({
      kind: 'cardio',
      body: { clientId: expect.any(String), day: DAY, minutes: 35, source: 'MANUAL', kind: 'ROWER', effort: 'FEW_WORDS' },
    });
    expect(mockBack).toHaveBeenCalled();
  });

  test('the minutes changed before the program is read do not lose the kind logged last', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const read = mockServices.training.read;
    mockServices.training.read = async () => {
      await gate;
      return read();
    };
    await themed(<CardioLogScreen />);
    await press(t('programEditor.moreLabel', { what: t('editProgram.cardio.minutesLabel') }));
    release();
    await settle();
    mockServices.training.read = read;
    expect(screen.getByRole('button', { name: 'Bike', selected: true })).toBeOnTheScreen();
    await press(t('cardio.save', { minutes: 35 }));
    expect(mockServices.queue.record.mock.calls[0]?.[0].body).toMatchObject({ minutes: 35, kind: 'BIKE' });
  });

  test('a kind tapped again is cleared: a session needs no kind', async () => {
    await show();
    await press('Bike');
    await press(t('cardio.save', { minutes: 30 }));
    expect(mockServices.queue.record.mock.calls[0]?.[0].body).not.toHaveProperty('kind');
  });

  test('an extra session starts from the starting minutes and offers no "Turn off"', async () => {
    mockParams = { day: DAY, minutes: '', place: '' };
    mockProgram = programOf(undefined);
    await show();
    expect(screen.getByText(t('cardio.sheetExtra'))).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: t('cardio.turnOff') })).toBeNull();
  });

  test('"Turn off cardio" asks once, then sends the person\'s own plan with no session', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _body, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    await show();
    await press(t('cardio.turnOff'));
    await settle();
    expect(alert).toHaveBeenCalledWith(t('cardio.offAsk'), t('cardio.offBody'), expect.any(Array));
    expect(mockPut).toHaveBeenCalledWith('/v1/program/cardio', { body: { minutes: 30, sessions: [] } });
    expect(mockBack).toHaveBeenCalled();
    alert.mockRestore();
  });

  test('no incline or speed is asked anywhere on it', async () => {
    await show();
    expect(screen.queryByText(/incline|speed|level/i)).toBe(screen.getByText(t('cardio.noMachine')));
  });
});

describe("the workout's last step", () => {
  const pick: CardioPick = { kind: 'BIKE', minutes: 30, effort: undefined };
  // K1 (K-1442, ADR-242): the choices were open from the start; they are the plan's, chosen already, and open on Change.
  test('the pace is on one line, label then value; the choices are one tap away (Change) before Done', async () => {
    await themed(<CardioStep pick={pick} onPick={jest.fn()} optional={false} said={null} count={null} />);
    expect(screen.getByRole('header', { name: 'Bike' })).toBeOnTheScreen();
    expect(screen.getByText(t('workout.cardio.pace'))).toBeOnTheScreen();
    expect(screen.getByText(t('workout.cardio.talk'))).toBeOnTheScreen();
    expect(screen.queryByTestId('cardio-kinds')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('workout.cardio.change') }));
    expect(screen.getByTestId('cardio-talk-test')).toBeOnTheScreen();
    expect(screen.getByTestId('cardio-kinds')).toBeOnTheScreen();
  });

  test('done: said, the week\'s count and where it goes; the choices step aside', async () => {
    await themed(<CardioStep pick={{ ...pick, effort: 'FULL_SENTENCES' }} onPick={jest.fn()} optional={false} said="Cardio logged: 30 min." count={{ done: 2, of: 3 }} />);
    expect(screen.getByText(t('cardio.weekCount', { done: 2, of: 3 }))).toBeOnTheScreen();
    expect(screen.getByText(t('train.cardioGoes'))).toBeOnTheScreen();
    expect(screen.getByText(t('cardio.effortNote.brisker'))).toBeOnTheScreen();
    expect(screen.queryByTestId('cardio-kinds')).toBeNull();
  });

  test('the choices block is one for the sheet and the step', async () => {
    const onChange = jest.fn();
    await themed(<CardioChoices pick={pick} onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Stairs' }));
    expect(onChange).toHaveBeenCalledWith({ ...pick, kind: 'STAIRS' });
  });
});

describe('steps that cover a gaining week (ADR-200 #1, G2 K-42)', () => {
  const covered: Schemas['Program'] = { id: 'p', source: 'GENERATED', days: [], cardioStepsCover: 8450 };

  test('the cardio row says the steps cover it, with the average, and a session can still be logged', async () => {
    await themed(<CardioExtra program={covered} kept={false} records={[]} date={DAY} onChanged={jest.fn()} />);
    await settle();
    expect(screen.getByText(t('cardio.stepsCover', { steps: formatNumber(8450) }))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('cardio.extraLabel') })).toBeOnTheScreen();
  });

  test('a copy kept offline does not show the steps (a consent withdrawn since must not keep them on screen)', async () => {
    await themed(<CardioExtra program={covered} kept records={[]} date={DAY} onChanged={jest.fn()} />);
    await settle();
    expect(screen.queryByText(t('cardio.stepsCover', { steps: formatNumber(8450) }))).toBeNull();
    expect(screen.getByText(t('cardio.extraAsk'))).toBeOnTheScreen();
  });

  test('the server keeps what was logged in a covered week: no plan, today logged, the row shows it', async () => {
    const week = { ...covered, cardio: cardio({ sessionsPerWeek: 0, sessions: [], loggedToday: { id: 's', clientId: 'c', day: DAY, minutes: 20, source: 'MANUAL' as const, kind: 'BIKE' as const } }) };
    await themed(<CardioExtra program={week} kept={false} records={[]} date={DAY} onChanged={jest.fn()} />);
    await settle();
    expect(screen.getByText(t('cardio.loggedKind', { kind: 'Bike', minutes: 20 }))).toBeOnTheScreen();
  });

  test('Settings can keep cardio off for good, apart from what the steps say now', async () => {
    const onSave = jest.fn();
    await themed(<CardioEditor program={covered} lifts={['MONDAY']} busy={false} onSave={onSave} onCoach={jest.fn()} />);
    await press(t('cardio.keepOff'));
    expect(onSave).toHaveBeenCalledWith({ minutes: expect.any(Number), sessions: [] });
  });

  test('Settings names it, not "Off"', () => {
    expect(cardioLine(covered)).toBe(t('cardio.stepsCoverValue'));
    expect(cardioLine(programOf(undefined))).toBe(t('editProgram.cardio.off'));
  });

  test('switched on in Settings, the days are picked there: there is no default to go back to', async () => {
    const onCoach = jest.fn();
    const onSave = jest.fn();
    await themed(<CardioEditor program={covered} lifts={['MONDAY', 'WEDNESDAY', 'FRIDAY']} busy={false} onSave={onSave} onCoach={onCoach} />);
    await fireEvent(screen.getByRole('switch'), 'valueChange', true);
    await settle();
    expect(onCoach).not.toHaveBeenCalled();
    await press(t('programEditor.weekdayName.MONDAY'));
    await press(t('editProgram.cardio.save'));
    expect(onSave).toHaveBeenCalledWith({ minutes: expect.any(Number), sessions: [{ weekday: 'MONDAY', place: 'AFTER_LIFT' }] });
  });
});

describe("the workout's last step names what was logged", () => {
  test('with a kind: "Bike, 30 min logged."', () => {
    expect(t('cardio.loggedKind', { kind: t('cardio.kind.BIKE'), minutes: 30 })).toBe('Bike, 30 min logged.');
  });
});
