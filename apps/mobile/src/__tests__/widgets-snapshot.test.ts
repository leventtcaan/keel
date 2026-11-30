/**
 * The "This week" widget's words (K-1391, ADR-191): from what Today read, nothing asked of the server. The lock screen's lines carry
 * no weight, calorie or protein (V3, ADR-048); the call is the engine's label (U1); food past its target is said once, plainly (U7);
 * after midnight yesterday's training and food are gone; signed out, nobody's week is left.
 */
import type { components } from '@/api/schema';
import { t } from '@/copy';
import type { TodayCard } from '@/today/todayWorkout';
import { WIDGET_LINKS, emptySnapshot, nextDay, widgetSnapshot } from '@/widgets/snapshot';

type Schemas = components['schemas'];

const DAY = { id: 'day-a', nameKey: 'programDays.upper_a.name', weekday: 'MONDAY', exercises: [] } as unknown as Schemas['ProgramDay'];
const decision = {
  id: 'd1',
  madeOn: '2026-11-23',
  action: { type: 'CONTINUE' },
  reasons: [],
  confidence: 'MEDIUM',
  nextReview: '2026-12-14',
  nextCallOn: '2026-12-07',
  copyKey: 'decision.continue.toward_goal',
  application: { state: 'NOT_NEEDED' },
} as unknown as Schemas['Decision'];
const week = { from: '2026-11-30', to: '2026-12-07', weighedDays: ['2026-11-30', '2026-12-01'], needed: 4 } as unknown as Schemas['WeighInWeek'];
const budget = (low: number, high: number, protein: [number, number] = [60, 70]): { state: 'ready'; value: Schemas['DayBudget'] } => ({
  state: 'ready',
  value: {
    day: '2026-12-01',
    targetKcal: 2300,
    targetProteinG: 160,
    eaten: { kcal: { low: 0, high: 0 }, proteinG: { low: 0, high: 0 } },
    left: { kcal: { low, high }, proteinG: { low: protein[0], high: protein[1] } },
  } as unknown as Schemas['DayBudget'],
});
const session: TodayCard = { kind: 'session', day: DAY, session: {} as Schemas['WeekSession'] };
const input = { day: '2026-12-01', card: session, decision: { state: 'ready' as const, value: decision }, weighInWeek: week, budget: budget(1200, 1300) };

// Any digit but a date's ("Mon, Dec 7") or the weigh-ins' count of mornings is a number the lock screen must not show.
const lockText = (lines: ReturnType<typeof widgetSnapshot>['lines']) => [lines.call, lines.callNext ?? '', lines.train, lines.trainSub ?? '', lines.inline, lines.lockFoot].join(' | ');

describe('widgetSnapshot', () => {
  test("today's training, the call by its label and next look, the week's weigh-ins as a count", () => {
    const { lines } = widgetSnapshot(input);
    expect(lines.train).toBe(t('programDays.upper_a.name'));
    expect(lines.trainSub).toBe(t('widget.train.today'));
    expect(lines.call).toBe(t('decision.continue.label'));
    expect(lines.callNext).toBe(t('today.call.nextCall', { date: 'Mon, Dec 7' }));
    expect(lines.weighIns).toBe(t('thisWeek.counter.of', { count: 2, needed: 4 }));
    expect(lines.weighInsShort).toBe(t('widget.weighInsShort', { count: 2, needed: 4 }));
    expect(lines.inline).toBe(t('widget.inline', { call: lines.call, train: lines.train }));
    expect(lines.lockFoot).toBe(t('widget.lockFoot', { train: lines.train, count: 2, needed: 4 }));
  });

  test('the lock screen lines carry no calorie, protein or weight: only a date and the count of weigh-ins have digits (V3)', () => {
    const { lines, food } = widgetSnapshot({ ...input, budget: budget(1234, 1300, [87, 95]) });
    const text = lockText(lines);
    expect(text).not.toMatch(/1[,.]?2\d\d|kcal|8\d|9\d|\bkg\b|protein/i);
    expect(text.replace('Dec 7', '').replace(/2 of 4/g, '').replace(/2\/4/g, '')).not.toMatch(/\d/);
    expect(food).not.toBeNull(); // the home screen's side has it
  });

  test('the food left is the middle of the server range, as Today says it; past the target once, plainly (U7)', () => {
    expect(widgetSnapshot(input).food).toEqual({
      lead: t('thisWeek.food.left'),
      kcal: t('food.budget.single', { value: '1,250', unit: t('food.budget.kcalUnit') }),
      protein: t('food.budget.single', { value: '65', unit: t('food.budget.proteinUnit') }),
    });
    const over = widgetSnapshot({ ...input, budget: budget(-300, -200, [-5, -1]) }).food;
    expect(over).toEqual({ lead: t('thisWeek.food.over'), kcal: t('food.budget.single', { value: '250', unit: t('food.budget.kcalUnit') }), protein: t('food.budget.proteinDone') });
    expect(widgetSnapshot({ ...input, budget: budget(-50, 50) }).food?.kcal).toBeNull();
    expect(widgetSnapshot({ ...input, budget: { state: 'consent' } }).food).toBeNull();
  });

  test('each kind of day says what it is: rest, done, moved, skipped, under way, a week off, no program', () => {
    const train = (card: TodayCard) => widgetSnapshot({ ...input, card }).lines;
    expect(train({ kind: 'rest' }).train).toBe(t('widget.train.rest'));
    expect(train({ kind: 'restWeek' }).train).toBe(t('widget.train.restWeek'));
    expect(train({ kind: 'none' }).train).toBe(t('widget.train.none'));
    expect(train({ kind: 'done', day: DAY, workoutId: 'w' })).toMatchObject({ train: t('widget.train.done'), trainSub: t('programDays.upper_a.name') });
    expect(train({ kind: 'open', day: DAY, sets: 2, onPhone: true, workoutId: null }).trainSub).toBe(t('widget.train.underWay'));
    expect(train({ kind: 'moved', day: DAY, to: '2026-12-03', undoable: false }).trainSub).toBe(
      t('widget.train.moved', { name: t('programDays.upper_a.name'), weekday: t('onboarding.schedule.dayName.THURSDAY') }),
    );
    expect(train({ kind: 'skipped', day: DAY, undoable: false }).trainSub).toBe(t('widget.train.skipped', { name: t('programDays.upper_a.name') }));
  });

  test('a call behind the subscription is said to be ready, never what it says; no call says so', () => {
    expect(widgetSnapshot({ ...input, decision: { state: 'locked' } }).lines).toMatchObject({ call: t('widget.call.ready'), callNext: null });
    expect(widgetSnapshot({ ...input, decision: { state: 'none' } }).lines).toMatchObject({ call: t('widget.call.none'), inline: t('widget.call.none') });
  });

  test('no week to count: no weigh-ins, the rectangle ends with the training', () => {
    const { lines } = widgetSnapshot({ ...input, weighInWeek: null });
    expect(lines).toMatchObject({ weighIns: null, weighInsShort: null, lockFoot: lines.train });
  });
});

describe('the next midnight and signing out', () => {
  test("from midnight the training and food say to open the app; the call stays; the weigh-ins while the week lasts", () => {
    const next = nextDay(widgetSnapshot(input), '2026-12-02');
    expect(next.food).toBeNull();
    expect(next.lines).toMatchObject({ train: t('widget.newDay'), trainSub: null, trainLink: WIDGET_LINKS.today, call: t('decision.continue.label') });
    expect(next.lines.weighIns).toBe(t('thisWeek.counter.of', { count: 2, needed: 4 }));
    expect(nextDay(widgetSnapshot(input), '2026-12-08').lines.weighIns).toBeNull();
  });

  test('signed out: nothing of anyone’s week', () => {
    const empty = emptySnapshot('2026-12-01');
    expect(empty.food).toBeNull();
    expect(empty.lines).toMatchObject({ train: t('widget.empty'), call: t('widget.call.none'), weighIns: null, callNext: null });
  });
});
