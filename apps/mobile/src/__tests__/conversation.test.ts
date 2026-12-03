/**
 * What the coach says (K-509, ADR-043 #76): the server sends a topic and the call's rule, or the key of the engine's own
 * words — the phone says them from the copy, nothing else. A topic not about the call says only itself (U6: a doctor
 * comes first). A chip from the day is answered on the phone, without the model (no quota, nothing sent).
 */
import type { components } from '@/api/schema';
import { STARTERS, ask, chipAnswer, linesOf, loadHistory, readyQuestions, remember } from '@/coach/conversation';
import type { ApiClient } from '@/api/client';
import type { TodayData } from '@/today/today';
import { has } from '@/copy';

type Schemas = components['schemas'];
// nextReview (the engine's window for the data) and nextCallOn (the day the next call opens, U1) differ on purpose: the sentence names the second.
const CALL = { decisionId: 'd1', copyKey: 'decision.adjust_calories.not_toward_goal', nextReview: '2026-10-12', nextCallOn: '2026-10-19' };
const date = (day: string) => `on ${day}`;

test("why this call, when the server answered the subscription's 403 (it never should — the call needs none): one more call not read", () => {
  expect(chipAnswer('today.chips.why', { state: 'subscription' }, date)).toEqual({ lines: [{ key: 'coach.chip.unread' }] });
});

describe('linesOf', () => {
  test("a classified message: the topic's sentence, the rule's sentence, and that the call stands until its next look", () => {
    const answer: Schemas['CoachAnswer'] = { mode: 'MODEL', topic: 'HUNGER', rule: 'cut_step', call: CALL };
    expect(linesOf(answer, date)).toEqual([
      { key: 'coach.topic.hunger' },
      { key: 'decision.rule.cut_step' },
      { key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } },
    ]);
  });

  test("a call the server gave no next-call day for: the sentence drops the date, it does not borrow nextReview (U1)", () => {
    const { nextCallOn: _none, ...bare } = CALL;
    expect(linesOf({ mode: 'MODEL', topic: 'HUNGER', rule: 'cut_step', call: bare }, date)).toEqual([
      { key: 'coach.topic.hunger' },
      { key: 'decision.rule.cut_step' },
      { key: 'coach.answer.standsNoDate' },
    ]);
  });

  test.each(['HEALTH', 'OFF_TOPIC'] as const)('a topic not about the call (%s) says only itself — no call standing', (topic) => {
    expect(linesOf({ mode: 'MODEL', topic, call: CALL }, date)).toEqual([{ key: `coach.topic.${topic.toLowerCase()}` }]);
  });

  test("a rule the copy has no sentence for is not said; the call still stands", () => {
    expect(linesOf({ mode: 'MODEL', topic: 'WHY', rule: 'no_such_rule', call: CALL }, date)).toEqual([
      { key: 'coach.topic.why' },
      { key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } },
    ]);
  });

  test.each(['HEALTH', 'OFF_TOPIC'] as const)('%s with a rule anyway: still only itself (U6, whatever the server sent)', (topic) => {
    expect(linesOf({ mode: 'MODEL', topic, rule: 'cut_step', call: CALL }, date)).toEqual([{ key: `coach.topic.${topic.toLowerCase()}` }]);
  });

  test('drafts the server sends are not shown yet (ADR-277 #8, cards come in K-1480): the lines are those of the answer without them', () => {
    const drafts: Schemas['CoachDraft'][] = [
      { kind: 'WEIGH_IN', id: '00000000-0000-4000-8000-000000000001', weight: 82.4, unit: 'kg' },
      { kind: 'MEMORY', id: '00000000-0000-4000-8000-000000000002', text: 'I train before work' },
    ];
    const answer: Schemas['CoachAnswer'] = { mode: 'MODEL', topic: 'WHY', reply: 'The call stands.', call: CALL };
    expect(linesOf({ ...answer, drafts }, date)).toEqual(linesOf(answer, date));
  });

  test("the engine's own words without a key: the call as it stands, never an empty answer", () => {
    expect(linesOf({ mode: 'DETERMINISTIC', call: CALL }, date)).toEqual([{ key: 'coach.answer.call' }]);
  });

  test("the engine's own words: its key, nothing added", () => {
    expect(linesOf({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.daily_limit', call: CALL }, date)).toEqual([{ key: 'coach.answer.daily_limit' }]);
    expect(linesOf({ mode: 'DETERMINISTIC', copyKey: 'coach.answer.no_call' }, date)).toEqual([{ key: 'coach.answer.no_call' }]);
  });

  test('every topic the contract allows has its sentence', () => {
    const topics: Schemas['CoachAnswer']['topic'][] = ['LESS', 'MORE', 'LATER', 'HUNGER', 'DOUBTS_DATA', 'FEELS_FINE', 'WORRY', 'FRUSTRATED', 'HEALTH', 'WHY', 'OFF_TOPIC'];
    for (const topic of topics) expect(has(`coach.topic.${String(topic).toLowerCase()}`)).toBe(true);
  });
});

describe('chipAnswer', () => {
  const decision: Schemas['Decision'] = {
    id: 'd1',
    madeOn: '2026-10-05',
    action: { type: 'CONTINUE' } as Schemas['Decision']['action'],
    reasons: [
      { rule: 'toward_goal', source: { tag: 'EXPERIENCE' } },
      { rule: 'energy_floor', source: { tag: 'LITERATURE' } },
    ],
    confidence: 'HIGH',
    nextReview: '2026-10-12',
    nextCallOn: '2026-10-19',
    copyKey: 'decision.continue.toward_goal',
    application: { state: 'NOT_NEEDED' },
    declinable: false,
    changes: [],
  };

  test("'Why this call?': every rule's sentence and that the call stands, with the call", () => {
    expect(chipAnswer('today.chips.why', { state: 'ready', value: decision }, date)).toEqual({
      lines: [{ key: 'decision.rule.toward_goal' }, { key: 'decision.rule.energy_floor' }, { key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } }],
      call: { decisionId: 'd1', copyKey: 'decision.continue.toward_goal', nextReview: '2026-10-12', nextCallOn: '2026-10-19' },
    });
  });

  test("'Why this call?' names the day the next call opens (nextCallOn), never the engine's nextReview (U1)", () => {
    const said = chipAnswer('today.chips.why', { state: 'ready', value: { ...decision, nextReview: '2026-10-13', nextCallOn: '2026-10-19' } }, date);
    expect(said.lines.at(-1)).toEqual({ key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } });
  });

  test('a call without nextCallOn: the sentence has no date', () => {
    const { nextCallOn: _none, ...bare } = decision;
    const said = chipAnswer('today.chips.why', { state: 'ready', value: bare as Schemas['Decision'] }, date);
    expect(said.lines.at(-1)).toEqual({ key: 'coach.answer.standsNoDate' });
    expect(has('coach.answer.standsNoDate')).toBe(true);
  });

  test('a safety call says nothing of why: its general change only (ADR-028 #24)', () => {
    const safety = { ...decision, safety: true, reasons: [{ rule: 'low_energy_safety', source: { tag: 'LITERATURE' as const } }] };
    expect(chipAnswer('today.chips.why', { state: 'ready', value: safety }, date).lines).toEqual([{ key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } }]);
  });

  test("without a call, 'Why this call?' says there is none yet", () => {
    expect(chipAnswer('today.chips.why', { state: 'none' }, date)).toEqual({ lines: [{ key: 'coach.answer.no_call' }] });
  });

  test("a call that could not be read is not 'none': it says so; without the consent, that it needs it", () => {
    for (const problem of ['NoConnection', 'ServerError'] as const) {
      expect(chipAnswer('today.chips.why', { state: 'failed', problem }, date)).toEqual({ lines: [{ key: 'coach.chip.unread' }] });
    }
    expect(chipAnswer('today.chips.why', { state: 'consent' }, date)).toEqual({ lines: [{ key: 'today.consent.body' }] });
  });

  test.each([
    ['today.chips.weighIn', 'coach.chip.weighIn'],
    ['today.chips.start', 'coach.chip.start'],
    ['today.chips.swap', 'coach.chip.swap'],
  ])('%s is answered in its own words', (chip, key) => {
    expect(chipAnswer(chip, { state: 'ready', value: decision }, date, 'a').lines).toEqual([{ key }]);
    expect(has(key)).toBe(true);
  });

  test("the swap leads on to today's session, on its program day; without a session today, nowhere", () => {
    expect(chipAnswer('today.chips.swap', { state: 'ready', value: decision }, date, 'a').open).toEqual({ key: 'coach.chip.openWorkout', day: 'a' });
    expect(chipAnswer('today.chips.swap', { state: 'ready', value: decision }, date).open).toBeUndefined();
  });
});

// K1 (Levent, 27 Nov): the ready questions are questions the day gives a reason for, three at most; no command, no feature.
describe('readyQuestions', () => {
  const none = { state: 'none' } as const;
  const day = (parts: Partial<TodayData>): TodayData => ({ consistency: none, decision: none, program: none, weighIns: { state: 'ready', value: [] }, targets: none, budget: none, ...parts });
  const call: Partial<TodayData> = { decision: { state: 'ready', value: {} as Schemas['Decision'] } };
  const weighed: Partial<TodayData> = { weighIns: { state: 'ready', value: [{} as Schemas['WeighIn']] } };
  const session: Partial<TodayData> = { program: { state: 'ready', value: { id: 'p', source: 'GENERATED', days: [{ id: 'a', nameKey: 'x', weekday: 'TUESDAY', exercises: [] }] } as Schemas['Program'] } };

  test('without the model: why this call, why weigh in (none today), how it works; never the swap or the meal', () => {
    expect(readyQuestions(day({ ...call, ...session }), '2026-09-29', false)).toEqual(['today.chips.why', 'today.chips.weighIn', 'today.chips.start']);
  });

  test('only what the day gives a reason for: no call, weighed already, how it works alone', () => {
    expect(readyQuestions(day(weighed), '2026-09-29', false)).toEqual(['today.chips.start']);
    expect(readyQuestions(day({ ...call, ...weighed }), '2026-09-29', false)).toEqual(['today.chips.why', 'today.chips.start']);
  });

  test("with the model on and paid for: why this call, then the model's two; no \"Explain this call\"", () => {
    expect(readyQuestions(day(call), '2026-09-29', true)).toEqual(['today.chips.why', 'coach.starter.week', 'coach.starter.whatif']);
    expect(readyQuestions(day({}), '2026-09-29', true)).toEqual(['coach.starter.week', 'coach.starter.whatif']);
  });
});

describe("the model's checked words (ADR-092)", () => {
  test('the words come first in the answer, the app adds only that the call stands; no topic or rule sentence said twice', () => {
    const answer: Schemas['CoachAnswer'] = { mode: 'MODEL', topic: 'WHY', rule: 'cut_step', reply: 'Because the trend is flat.', call: CALL };
    expect(linesOf(answer, date)).toEqual([{ key: 'coach.answer.stands', values: { date: 'on 2026-10-19' } }]);
  });

  test('words about a topic that is not about the call are never shown, whatever came (U6)', () => {
    expect(linesOf({ mode: 'MODEL', topic: 'HEALTH', reply: 'Ask a pharmacist.', call: CALL }, date)).toEqual([{ key: 'coach.topic.health' }]);
  });

  test('ask() hands the words on and sends the call it is about', async () => {
    const post = jest.fn().mockResolvedValue({ data: { mode: 'MODEL', topic: 'WHY', reply: 'Because.', call: CALL }, response: new Response(null, { status: 200 }) });
    const asked = await ask({ POST: post } as unknown as ApiClient, 'Why?', date, 'd1');
    expect(post).toHaveBeenCalledWith('/v1/coach/messages', { body: { text: 'Why?', decisionId: 'd1' } });
    expect(asked).toMatchObject({ state: 'ready', standard: false, said: { text: 'Because.' } });
    await ask({ POST: post } as unknown as ApiClient, 'Why?', date);
    expect(post).toHaveBeenLastCalledWith('/v1/coach/messages', { body: { text: 'Why?' } });
  });

  test('the engine\'s own words carry no model words', async () => {
    const post = jest.fn().mockResolvedValue({ data: { mode: 'DETERMINISTIC', copyKey: 'coach.answer.call', reply: 'smuggled', call: CALL }, response: new Response(null, { status: 200 }) });
    const asked = await ask({ POST: post } as unknown as ApiClient, 'Why?', date);
    expect(asked).toMatchObject({ state: 'ready', standard: true });
    expect(asked.state === 'ready' && asked.said.text).toBeUndefined();
  });
});

describe('the conversation read back and what the coach is asked to remember', () => {
  const get = (messages: unknown, status = 200) => ({ GET: jest.fn().mockResolvedValue(status === 200 ? { data: { messages }, response: new Response(null, { status }) } : { error: { code: 'X' }, response: new Response(null, { status }) }) }) as unknown as ApiClient;

  test("the user's words, the coach's checked words and the engine's sentence by its key; a key the copy lacks is left out", async () => {
    const past = await loadHistory(get([
      { id: 'a', role: 'USER', text: 'Hi', createdAt: 'x' },
      { id: 'b', role: 'COACH', text: 'Hello.', createdAt: 'x' },
      { id: 'c', role: 'COACH', copyKey: 'coach.answer.call', createdAt: 'x' },
      { id: 'd', role: 'COACH', copyKey: 'coach.topic.health', createdAt: 'x' },
      { id: 'e', role: 'COACH', copyKey: 'coach.no.such.key', createdAt: 'x' },
      { id: 'f', role: 'USER', createdAt: 'x' },
    ]));
    expect(past).toEqual([
      { from: 'user', text: 'Hi', id: 'a' },
      { from: 'coach', said: { lines: [], text: 'Hello.' }, standard: false, id: 'b' },
      { from: 'coach', said: { lines: [{ key: 'coach.answer.call' }] }, standard: true, id: 'c' },
      { from: 'coach', said: { lines: [{ key: 'coach.topic.health' }] }, standard: false, id: 'd' },
    ]);
  });

  test('a history that cannot be read is none', async () => {
    expect(await loadHistory(get([], 500))).toEqual([]);
    expect(await loadHistory({ GET: jest.fn().mockRejectedValue(new TypeError('offline')) } as unknown as ApiClient)).toEqual([]);
  });

  test('remember: kept, full, refused, failed — and offline is failed', async () => {
    const post = (response: object) => ({ POST: jest.fn().mockResolvedValue(response) }) as unknown as ApiClient;
    expect(await remember(post({ data: { id: 'm' }, response: new Response(null, { status: 201 }) }), 'x')).toBe('saved');
    expect(await remember(post({ error: {}, response: new Response(null, { status: 409 }) }), 'x')).toBe('full');
    expect(await remember(post({ error: {}, response: new Response(null, { status: 400 }) }), 'x')).toBe('refused');
    expect(await remember(post({ error: {}, response: new Response(null, { status: 500 }) }), 'x')).toBe('failed');
    expect(await remember({ POST: jest.fn().mockRejectedValue(new TypeError('offline')) } as unknown as ApiClient, 'x')).toBe('failed');
  });

  // K1 (27 Nov): "Explain this call" is gone ("Why this call?" asks it).
  test('two starters', () => {
    expect(STARTERS).toEqual(['week', 'whatif']);
  });
});
