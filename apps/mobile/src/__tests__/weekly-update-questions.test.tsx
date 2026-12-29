/**
 * The weekly update's questions (K-501, U9, K-1589): only what the server asks, in its order, each with why it is asked; the answers go
 * once, under one clientId, and the same screen then shows what the engine made of them. Nothing of it is kept on the phone: a failed
 * send leaves the answers on the screen only. CYCLE_STOPPED is never kept or logged anywhere (V4, ADR-020 L-1).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import WeeklyUpdateScreen from '@/app/weekly-update';
import type { components } from '@/api/schema';
import { t, tp } from '@/copy';
import { ThemeProvider } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Schemas = components['schemas'];
type Answer = { data?: unknown; error?: { code: string; message: string }; response: Response };
const ok = (data: unknown, status = 200): Answer => ({ data, response: new Response(null, { status }) });
const refused = (status: number, code: string): Answer => ({ error: { code, message: 'x' }, response: new Response(null, { status }) });

const TRAINING: Schemas['Question'] = {
  kind: 'TRAINING',
  format: 'CHOICE',
  choices: ['IMPROVING', 'STABLE', 'DECLINING', 'NOT_TRAINED'],
  copyKey: 'checkIn.question.training',
  reasonCopyKey: 'checkIn.reason.training',
};
const CYCLE: Schemas['Question'] = {
  kind: 'CYCLE_STOPPED',
  format: 'CHOICE',
  choices: ['YES', 'NO'],
  copyKey: 'checkIn.question.cycle_stopped',
  reasonCopyKey: 'checkIn.reason.cycle_stopped',
};
const ENERGY: Schemas['Question'] = { kind: 'ENERGY', format: 'SCALE_1_10', copyKey: 'checkIn.question.training', reasonCopyKey: 'checkIn.reason.training' };
const CALL: Schemas['Decision'] = {
  id: 'c1',
  madeOn: '2026-10-05',
  action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
  reasons: [{ rule: 'toward_goal', source: { tag: 'LITERATURE' }, facts: { kgPerWeek: -0.4, weeks: 3 } }],
  confidence: 'HIGH',
  nextReview: '2026-10-19',
  nextCallOn: '2026-10-12',
  copyKey: 'decision.continue.toward_goal',
  application: { state: 'NOT_NEEDED' },
  declinable: false,
  changes: [],
};

let mockCheckIn: () => Promise<Answer> = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING, CYCLE] });
let mockSend: () => Promise<Answer> = async () => ok(CALL);
// The answers in, the server's week is answered and its update is there to read.
let mockIn = false;
const theirs = async (): Promise<Answer> => (mockIn ? ok(CALL) : refused(404, 'NOT_FOUND'));
let mockUpdate = theirs;
const mockGET = jest.fn(async (path: string): Promise<Answer> => {
  if (path === '/v1/check-ins/current') return mockIn ? ok({ weekOf: '2026-10-05', answered: true, questions: [] }) : mockCheckIn();
  return path === '/v1/decisions/current' ? mockUpdate() : refused(404, 'NOT_FOUND');
});
const checkInReads = () => mockGET.mock.calls.filter(([path]) => path === '/v1/check-ins/current').length;
const mockPOST = jest.fn(async (_path: string, _init: { body: Schemas['CheckInAnswers'] }) => {
  const answer = await mockSend();
  if (answer.data !== undefined) mockIn = true;
  return answer;
});
const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID() }));
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), push: (to: unknown) => mockPush(to) },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
// The answers have nowhere to be kept, by design: no key-value store on hand. The queue is for the optional waist alone (K-1272).
const mockOrder: string[] = [];
const mockQueue = {
  record: jest.fn(async (record: { kind: string }) => {
    mockOrder.push(`record ${record.kind}`);
    return true;
  }),
  drain: jest.fn(async () => {
    mockOrder.push('drain');
  }),
};
let mockUnits: 'METRIC' | 'IMPERIAL' = 'METRIC';
const mockSyncHealth = jest.fn(async () => ({ weighIns: 0, stepsToday: null }));
const mockServices = { api: { GET: mockGET, POST: mockPOST }, report: jest.fn(), queue: mockQueue, syncHealth: mockSyncHealth };
jest.mock('@/services/ServicesProvider', () => ({ useAppServices: () => mockServices, useUnits: () => mockUnits }));

beforeEach(() => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  mockUnits = 'METRIC';
  mockIn = false;
  mockUpdate = theirs;
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING, CYCLE] });
  mockSend = async () => ok(CALL);
});

async function show() {
  await render(
    <ThemeProvider>
      <WeeklyUpdateScreen />
    </ThemeProvider>,
  );
  await act(async () => {});
}
// The screen's first render loads and compiles what it draws. Paid once here, under its own budget, as today-screen.test.tsx does.
beforeAll(async () => {
  await show();
  await screen.unmount();
}, 30_000);
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => {});
};
const sendButton = () => screen.getByRole('button', { name: t('weeklyUpdate.see') });
const sent = () => mockPOST.mock.calls.map(([, init]) => init.body);

test("the server's questions, in its order, each with why it is asked", async () => {
  await show();
  expect(mockGET).toHaveBeenCalledWith('/v1/check-ins/current');
  const texts = [t('checkIn.question.training'), t('checkIn.reason.training'), t('checkIn.question.cycle_stopped'), t('checkIn.reason.cycle_stopped')];
  for (const text of texts) expect(screen.getByText(text)).toBeOnTheScreen();
  // In the server's order: the first question above the second on the screen.
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf(t('checkIn.question.training'))).toBeLessThan(tree.indexOf(t('checkIn.question.cycle_stopped')));
  expect(screen.getByRole('button', { name: t('checkIn.choice.training.improving') })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('checkIn.choice.cycle_stopped.yes') })).toBeOnTheScreen();
});

test('the call is asked for only once every question is answered; the answers go in the order asked, then on to the call', async () => {
  await show();
  expect(sendButton()).toBeDisabled();
  await press(t('checkIn.choice.cycle_stopped.no'));
  expect(sendButton()).toBeDisabled();
  await press(t('checkIn.choice.training.stable'));
  expect(sendButton()).toBeEnabled();
  await press(t('weeklyUpdate.see'));
  expect(sent()).toEqual([
    {
      clientId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      weekOf: '2026-10-05',
      answers: [
        { kind: 'TRAINING', choice: 'STABLE' },
        { kind: 'CYCLE_STOPPED', choice: 'NO' },
      ],
    },
  ]);
  // K-1589: the same screen shows what the engine made of them.
  expect(screen.getByText(t('weeklyUpdate.keepPlan'))).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
});

test('a choice can be changed before sending: the last one goes', async () => {
  await show();
  await press(t('checkIn.choice.training.stable'));
  await press(t('checkIn.choice.training.declining'));
  await press(t('checkIn.choice.cycle_stopped.no'));
  await press(t('weeklyUpdate.see'));
  expect(sent()[0].answers[0]).toEqual({ kind: 'TRAINING', choice: 'DECLINING' });
});

test('"Haven\'t trained" (K-1031): the fourth choice is the server\'s, a full touch target, and goes as the plain fact NOT_TRAINED', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING] });
  await show();
  const chip = screen.getByRole('button', { name: t('checkIn.choice.training.not_trained') });
  expect(chip).toHaveStyle({ minHeight: tokens.size.touch, minWidth: tokens.size.touch });
  expect(t('checkIn.choice.training.not_trained')).toBe("Haven't trained");
  await press(t('checkIn.choice.training.not_trained'));
  expect(chip).toBeSelected();
  await press(t('weeklyUpdate.see'));
  // The phone sends what was picked; what it means for the call is the engine's (U1).
  expect(sent()).toEqual([{ clientId: expect.any(String), weekOf: '2026-10-05', answers: [{ kind: 'TRAINING', choice: 'NOT_TRAINED' }] }]);
});

test('a question the server reads only after some answers (onlyAfter): hidden, not required and not sent after the others', async () => {
  const APPETITE: Schemas['Question'] = {
    kind: 'APPETITE',
    format: 'CHOICE',
    choices: ['NORMAL', 'GONE'],
    copyKey: 'checkIn.question.appetite',
    reasonCopyKey: 'checkIn.reason.appetite',
    onlyAfter: { kind: 'TRAINING', choices: ['IMPROVING', 'STABLE'] },
  };
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING, APPETITE] });
  await show();
  // Not answered yet: both show, and the call waits for both.
  expect(screen.getByText(t('checkIn.question.appetite'))).toBeOnTheScreen();
  await press(t('checkIn.choice.training.not_trained'));
  expect(screen.queryByText(t('checkIn.question.appetite'))).toBeNull();
  expect(sendButton()).toBeEnabled();
  await press(t('weeklyUpdate.see'));
  expect(sent()[0].answers).toEqual([{ kind: 'TRAINING', choice: 'NOT_TRAINED' }]);
});

test('onlyAfter: another training answer brings the question back, and an answer given before is dropped when it goes', async () => {
  const APPETITE: Schemas['Question'] = {
    kind: 'APPETITE',
    format: 'CHOICE',
    choices: ['NORMAL', 'GONE'],
    copyKey: 'checkIn.question.appetite',
    reasonCopyKey: 'checkIn.reason.appetite',
    onlyAfter: { kind: 'TRAINING', choices: ['IMPROVING', 'STABLE'] },
  };
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING, APPETITE] });
  await show();
  await press(t('checkIn.choice.training.stable'));
  expect(screen.getByText(t('checkIn.question.appetite'))).toBeOnTheScreen();
  expect(sendButton()).toBeDisabled();
  await press(t('checkIn.choice.appetite.normal'));
  await press(t('checkIn.choice.training.declining'));
  expect(screen.queryByText(t('checkIn.question.appetite'))).toBeNull();
  expect(sendButton()).toBeEnabled();
  // With a choice that leaves it needed, it is back, and what was picked is sent with it.
  await press(t('checkIn.choice.training.improving'));
  expect(screen.getByText(t('checkIn.question.appetite'))).toBeOnTheScreen();
  await press(t('weeklyUpdate.see'));
  expect(sent()[0].answers).toEqual([
    { kind: 'TRAINING', choice: 'IMPROVING' },
    { kind: 'APPETITE', choice: 'NORMAL' },
  ]);
});

test('nothing to ask: it says so, and the call is one tap away', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  expect(screen.getByText(t('weeklyUpdate.nothingToAsk'))).toBeOnTheScreen();
  await press(t('weeklyUpdate.see'));
  expect(sent()).toEqual([{ clientId: expect.any(String), weekOf: '2026-10-05', answers: [] }]);
});

test('a send that does not arrive says so, keeps the answers on the screen only, and goes again under the same clientId', async () => {
  mockSend = async () => Promise.reject(new TypeError('Network request failed'));
  await show();
  await press(t('checkIn.choice.training.stable'));
  await press(t('checkIn.choice.cycle_stopped.yes'));
  await press(t('weeklyUpdate.see'));
  expect(screen.getByText(t('checkIn.screen.sendFailed'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('checkIn.choice.cycle_stopped.yes') })).toBeSelected();
  expect(mockBack).not.toHaveBeenCalled();
  mockSend = async () => ok(CALL);
  await press(t('weeklyUpdate.see'));
  expect(sent()[1].clientId).toBe(sent()[0].clientId);
  expect(screen.getByText(t('weeklyUpdate.keepPlan'))).toBeOnTheScreen();
});

test('V4: the cycle answer is sent and nowhere else — not reported, not logged', async () => {
  const logs = [jest.spyOn(console, 'log'), jest.spyOn(console, 'warn'), jest.spyOn(console, 'error')];
  mockSend = async () => refused(500, 'INTERNAL');
  await show();
  await press(t('checkIn.choice.training.stable'));
  await press(t('checkIn.choice.cycle_stopped.yes'));
  await press(t('weeklyUpdate.see'));
  const said = JSON.stringify([...logs.flatMap((spy) => spy.mock.calls), ...mockServices.report.mock.calls]);
  expect(said).not.toMatch(/YES|CYCLE/);
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'ServerError' });
  logs.forEach((spy) => spy.mockRestore());
});

test('the week moved under it (409): the check-in is read again, and its answers start over', async () => {
  let reads = 0;
  mockCheckIn = async () => (++reads === 1 ? ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING] }) : ok({ weekOf: '2026-10-12', answered: false, questions: [TRAINING] }));
  mockSend = async () => refused(409, 'CONFLICT');
  await show();
  await press(t('checkIn.choice.training.stable'));
  await press(t('weeklyUpdate.see'));
  expect(checkInReads()).toBe(2);
  expect(screen.getByText(t('weeklyUpdate.moved'))).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: t('checkIn.choice.training.stable') })).not.toBeSelected();
  expect(sendButton()).toBeDisabled();
});

test('every answer chip is a full touch target (44 pt, user test 10 Oct: they were about 35), choices and the scale alike', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING, ENERGY] });
  await show();
  const chips = [
    screen.getByRole('button', { name: t('checkIn.choice.training.improving') }),
    ...Array.from({ length: 10 }, (_, i) => screen.getByRole('button', { name: t('checkIn.screen.scaleSpoken', { n: i + 1 }) })),
  ];
  for (const chip of chips) expect(chip).toHaveStyle({ minHeight: tokens.size.touch, minWidth: tokens.size.touch });
});

test('a scale question: ten steps, the number sent', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [ENERGY] });
  await show();
  for (let n = 1; n <= 10; n++) expect(screen.getByRole('button', { name: t('checkIn.screen.scaleSpoken', { n }) })).toBeOnTheScreen();
  await press(t('checkIn.screen.scaleSpoken', { n: 7 }));
  await press(t('weeklyUpdate.see'));
  expect(sent()[0].answers).toEqual([{ kind: 'ENERGY', scale: 7 }]);
});

test('the check-in that cannot be read says so, and can be read again', async () => {
  mockCheckIn = async () => Promise.reject(new TypeError('Network request failed'));
  await show();
  expect(screen.getByText(t('weeklyUpdate.failed'))).toBeOnTheScreen();
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING] });
  await press(t('weeklyUpdate.retry'));
  expect(screen.getByText(t('checkIn.question.training'))).toBeOnTheScreen();
});

test("Apple Health is read before the check-in (K-1450): opened from a reminder, the first call still reads the scale's last weeks", async () => {
  const order: string[] = [];
  mockSyncHealth.mockImplementationOnce(async () => (order.push('sync'), { weighIns: 0, stepsToday: null }));
  mockGET.mockImplementationOnce(async () => (order.push('read'), mockCheckIn()));
  await show();
  expect(order).toEqual(['sync', 'read']);
  expect(screen.getByText(t('checkIn.question.training'))).toBeOnTheScreen();
});

test('a Health read that fails is reported and the check-in still opens', async () => {
  mockSyncHealth.mockImplementationOnce(async () => Promise.reject(new TypeError('HealthKit')));
  await show();
  expect(mockServices.report).toHaveBeenCalledWith({ name: 'TypeError' });
  expect(screen.getByText(t('checkIn.question.training'))).toBeOnTheScreen();
});

test('without the health data consent: one line and the way to Settings', async () => {
  mockCheckIn = async () => refused(403, 'CONSENT_REQUIRED');
  mockUpdate = mockCheckIn;
  await show();
  expect(screen.getByText(t('today.consent.body'))).toBeOnTheScreen();
  await press(t('today.consent.open'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings-detail', params: { part: 'consent' } });
});

test('two taps on send while it is on its way send once', async () => {
  let answer: (a: Answer) => void = () => {};
  mockSend = () => new Promise((resolve) => (answer = resolve));
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  const overlapNote = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await act(async () => {
      void fireEvent.press(sendButton());
      void fireEvent.press(sendButton());
    });
  } finally {
    overlapNote.mockRestore();
  }
  expect(mockPOST).toHaveBeenCalledTimes(1);
  await act(async () => answer(ok(CALL)));
});

test('the screen left while the answers are on their way: nothing is closed when they arrive', async () => {
  let answer: (a: Answer) => void = () => {};
  mockSend = () => new Promise((resolve) => (answer = resolve));
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  await fireEvent.press(sendButton());
  await screen.unmount();
  await act(async () => answer(ok(CALL)));
  expect(mockBack).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test('the consent withdrawn meanwhile (403 on the send): said as the consent, not as a fault', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  mockSend = async () => refused(403, 'CONSENT_REQUIRED');
  await show();
  await press(t('weeklyUpdate.see'));
  expect(screen.getByText(t('today.consent.body'))).toBeOnTheScreen();
  expect(screen.queryByText(t('checkIn.screen.serverError'))).toBeNull();
});

test('the week moved and its update is already made (409): the update itself shows, with nothing said of a move', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  mockSend = async () => {
    mockIn = true;
    return refused(409, 'CONFLICT');
  };
  await show();
  await press(t('weeklyUpdate.see'));
  expect(screen.getByText(t('weeklyUpdate.keepPlan'))).toBeOnTheScreen();
  expect(screen.queryByText(t('weeklyUpdate.moved'))).toBeNull();
});

describe('the first week (K-978, ADR-077 #2)', () => {
  const WEEK1: Schemas['Question'] = {
    kind: 'WEEK1_FEEL',
    format: 'CHOICE',
    choices: ['TOO_MUCH', 'ABOUT_RIGHT', 'COULD_DO_MORE'],
    copyKey: 'checkIn.question.week1_feel',
    reasonCopyKey: 'checkIn.reason.week1_feel',
  };

  test('"How did week 1 feel?" with its three answers and its reason; the answer goes as the week-1 feel', async () => {
    mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [WEEK1] });
    await show();
    expect(screen.getByText('How did week 1 feel?')).toBeOnTheScreen();
    expect(screen.getByText(t('checkIn.reason.week1_feel'))).toBeOnTheScreen();
    for (const choice of ['too_much', 'about_right', 'could_do_more']) {
      expect(screen.getByRole('button', { name: t(`checkIn.choice.week1_feel.${choice}`) })).toBeOnTheScreen();
    }
    await press(t('checkIn.choice.week1_feel.could_do_more'));
    await press(t('weeklyUpdate.see'));
    expect(sent()).toEqual([expect.objectContaining({ answers: [{ kind: 'WEEK1_FEEL', choice: 'COULD_DO_MORE' }] })]);
  });

});

// ── the optional waist (K-1272, ADR-098 #4) ──────────────────────────────────────────────────────────────────

const typeWaist = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText(t('checkIn.screen.waist.centimetres')), text);
  await act(async () => {});
};

test('the waist is asked, optional: left empty, the call goes as before and no measurement is queued', async () => {
  await show();
  expect(screen.getByText(t('checkIn.screen.waist.question'))).toBeOnTheScreen();
  expect(screen.getByText(t('checkIn.screen.waist.why'))).toBeOnTheScreen();
  await press(t('checkIn.choice.cycle_stopped.no'));
  await press(t('checkIn.choice.training.stable'));
  await press(t('weeklyUpdate.see'));
  expect(mockQueue.record).not.toHaveBeenCalled();
  expect(sent()).toHaveLength(1);
});

test('a week with no questions still offers the waist, and sends it with the call', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  await typeWaist('71.5');
  await press(t('weeklyUpdate.see'));
  expect(mockQueue.record).toHaveBeenCalledWith({
    kind: 'waist',
    body: { clientId: expect.any(String), measuredOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), cm: 71.5 },
  });
  expect(sent()).toEqual([{ clientId: expect.any(String), weekOf: '2026-10-05', answers: [] }]);
});

test('the waist is on the server before the answers go, so the call reads it', async () => {
  mockSend = async () => {
    mockOrder.push('answers');
    return ok(CALL);
  };
  await show();
  await press(t('checkIn.choice.cycle_stopped.no'));
  await press(t('checkIn.choice.training.stable'));
  await typeWaist('80');
  await press(t('weeklyUpdate.see'));
  expect(mockOrder).toEqual(['record waist', 'drain', 'answers']);
});

test('a waist that is not a number holds the call back; clearing it frees it', async () => {
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  await typeWaist('abc');
  expect(sendButton()).toBeDisabled();
  await typeWaist('');
  expect(sendButton()).toBeEnabled();
});

test('imperial: the waist is typed in inches and goes in centimetres', async () => {
  mockUnits = 'IMPERIAL';
  mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
  await show();
  await fireEvent.changeText(screen.getByLabelText(t('checkIn.screen.waist.inches')), '30');
  await act(async () => {});
  await press(t('weeklyUpdate.see'));
  expect(mockQueue.record).toHaveBeenCalledWith({ kind: 'waist', body: expect.objectContaining({ cm: 76.2 }) });
});

test('no body fat figure is shown on the check-in (U4)', async () => {
  await show();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/%|body fat|fat percent/i);
});

describe('what the screen found, said as it is (K-1351)', () => {
  test('while it reads, a sign that it is reading, never a blank page', async () => {
    let answer: (value: Answer) => void = () => {};
    mockCheckIn = () => new Promise<Answer>((resolve) => (answer = resolve));
    await show();
    expect(screen.getByLabelText(t('weeklyUpdate.loading'))).toBeOnTheScreen();
    await act(async () => answer(ok({ weekOf: '2026-10-05', answered: false, questions: [TRAINING] })));
    expect(screen.queryByLabelText(t('weeklyUpdate.loading'))).toBeNull();
    expect(screen.getByText(t('checkIn.question.training'))).toBeOnTheScreen();
  });

  test('before the first week has ended (404): no check-in yet, said as that, with nothing to retry', async () => {
    mockCheckIn = async () => refused(404, 'NOT_FOUND');
    await show();
    expect(screen.getByText(t('weeklyUpdate.notYet'))).toBeOnTheScreen();
    expect(screen.queryByText(t('weeklyUpdate.failed'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('weeklyUpdate.retry') })).toBeNull();
  });

  test('the questions could not be read, last week\'s update could: that one never stands in for this week\'s', async () => {
    mockCheckIn = async () => refused(500, 'INTERNAL');
    mockUpdate = async () => ok(CALL);
    await show();
    expect(screen.queryByText(t('weeklyUpdate.keepPlan'))).toBeNull();
    expect(screen.getByText(t('weeklyUpdate.failed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('weeklyUpdate.retry') })).toBeOnTheScreen();
  });

  test('a subscription asked for (403 ENTITLEMENT_REQUIRED) is not a blank page: the way to the plans', async () => {
    mockCheckIn = async () => refused(403, 'ENTITLEMENT_REQUIRED');
    mockUpdate = mockCheckIn;
    await show();
    await press(t('subscription.seePlans'));
    expect(mockPush).toHaveBeenCalledWith('/paywall');
  });

  test('while the call cannot be asked for, the line under the button counts the questions left', async () => {
    await show();
    expect(screen.getByText(tp('checkIn.screen.left', 2))).toBeOnTheScreen();
    await press(t('checkIn.choice.training.stable'));
    expect(screen.getByText(tp('checkIn.screen.left', 1))).toBeOnTheScreen();
    await press(t('checkIn.choice.cycle_stopped.no'));
    expect(screen.queryByText(tp('checkIn.screen.left', 1))).toBeNull();
    expect(sendButton()).toBeEnabled();
  });

  test('the line under the button keeps its place once every question is answered: a ready line, so the button does not move', async () => {
    await show();
    expect(screen.queryByText(t('checkIn.screen.ready'))).toBeNull();
    await press(t('checkIn.choice.training.stable'));
    await press(t('checkIn.choice.cycle_stopped.no'));
    expect(screen.getByText(t('checkIn.screen.ready'))).toBeOnTheScreen();
    expect(screen.queryByText(tp('checkIn.screen.left', 1))).toBeNull();
  });

  test('a waist the phone could not keep: said, nothing sent, the answers stay to go again', async () => {
    mockQueue.record.mockRejectedValueOnce(new Error('Disk full'));
    mockCheckIn = async () => ok({ weekOf: '2026-10-05', answered: false, questions: [] });
    await show();
    await fireEvent.changeText(screen.getByLabelText(t('checkIn.screen.waist.centimetres')), '84');
    await press(t('weeklyUpdate.see'));
    expect(screen.getByText(t('checkIn.screen.sendFailed'))).toBeOnTheScreen();
    expect(mockPOST).not.toHaveBeenCalled();
    expect(sendButton()).toBeEnabled();
  });
});
