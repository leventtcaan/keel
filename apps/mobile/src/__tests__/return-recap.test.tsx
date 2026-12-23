/**
 * "How did the days go?" (K-1502, ADR-278): after unlogged days an optional recap comes before the return flow's training choice,
 * and a short gap gets a card on This week. The server cuts the gap into blocks and says which questions to ask; the phone shows
 * them with nothing chosen, keeps what is tapped, sends only what was said, and "Start from today" sends nothing at all.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import en from '../../../../data/copy/en.json';
import type { components } from '@/api/schema';
import RecapScreen from '@/app/recap';
import ReturnScreen from '@/app/return';
import { t } from '@/copy';
import { RecapFlow } from '@/return/RecapFlow';
import { answerOf, pagesOf } from '@/return/recap';
import { RecapCard } from '@/today/RecapCard';
import { ThemeProvider } from '@/theme/theme';

type Schemas = components['schemas'];
type Plan = Schemas['RecapPlan'];

const ok = (data: unknown) => ({ data, response: new Response(null, { status: 200 }) });
const missing = () => ({ error: { code: 'NOT_FOUND', message: 'x' }, response: new Response(null, { status: 404 }) });

const SAT: Schemas['RecapBlock'] = { kind: 'DAY', from: '2026-12-05', to: '2026-12-05', days: 1, asksSteps: true };
const SUN: Schemas['RecapBlock'] = { kind: 'DAY', from: '2026-12-06', to: '2026-12-06', days: 1, asksSteps: false };
const CARD: Plan = {
  lastLogOn: '2026-12-04',
  unloggedDays: 2,
  offer: 'CARD',
  answered: false,
  blocks: [SAT, SUN],
  anchor: { day: '2026-11-30', meals: [{ slot: 'BREAKFAST', items: [{ name: 'Oats', amount: { quantity: 1, unit: 'cup' } }] }] },
  sessionsPerWeek: 3,
  weighInToday: true,
};

let mockPlan: Plan | null;
let mockDismissed: string | null;
const mockGet = jest.fn(async (path: string) => {
  if (path === '/v1/return/recap') return mockPlan === null ? missing() : ok(mockPlan);
  if (path === '/v1/return') return ok({ awayDays: 9, shouldPrompt: true, suggested: 'PICK_UP' });
  return missing();
});
const mockPost = jest.fn(async (path: string, _init?: unknown) => (path === '/v1/return/recap' ? ok({ ...mockPlan, answered: true }) : ok({ awayDays: 9, shouldPrompt: false, suggested: 'PICK_UP' })));
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockServices = {
  api: { GET: mockGet, POST: mockPost },
  training: { read: async () => ({ program: { state: 'none' }, exercises: { state: 'ready', value: [] }, kept: false }) },
  report: jest.fn(),
  recapCards: {
    dismissed: async (plan: Plan) => mockDismissed === plan.lastLogOn,
    dismiss: jest.fn(async (plan: Plan) => {
      mockDismissed = plan.lastLogOn;
    }),
  },
};
jest.mock('@/services/ServicesProvider', () => ({ useUnits: () => 'METRIC', useAppServices: () => mockServices }));
jest.mock('expo-router', () => ({
  router: { back: () => mockBack(), replace: (...args: unknown[]) => mockReplace(...args), push: (...args: unknown[]) => mockPush(...args) },
}));

// The first render of a run loads the screens' modules: more than the default five seconds on a busy machine.
jest.setTimeout(30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockPlan = CARD;
  mockDismissed = null;
});

async function shown(node: React.ReactElement) {
  await render(<ThemeProvider>{node}</ThemeProvider>);
  await act(async () => {});
}
const press = async (label: string) => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  await act(async () => {});
};
const recapPosts = () => mockPost.mock.calls.filter(([path]) => path === '/v1/return/recap');

describe('what is asked', () => {
  test('food and the usual plan always; steps only where a block asks; training with a plan; the weigh-in when none today', () => {
    expect(pagesOf(CARD)).toEqual(['food', 'steps', 'training', 'usual', 'weighIn']);
    const health: Plan = { ...CARD, blocks: [SUN], weighInToday: false };
    delete health.sessionsPerWeek;
    expect(pagesOf(health)).toEqual(['food', 'usual']);
  });

  test('only what was said is sent: a block with nothing said is left out, "not sure" sessions are nothing, and nothing said sends nothing', () => {
    expect(answerOf(CARD, {})).toBeNull();
    expect(answerOf(CARD, { 'DAY:2026-12-05': { sessions: 'NOT_SURE' } })).toBeNull();
    expect(answerOf(CARD, { 'DAY:2026-12-05': { food: 'LESS', sessions: 0 }, 'DAY:2026-12-06': { steps: 'MORE', usualPlan: 'NO' } })).toEqual({
      blocks: [
        { kind: 'DAY', from: '2026-12-05', food: 'LESS', sessions: 0 },
        // Sunday asks no steps (Health has them): the answer keeps only the plan.
        { kind: 'DAY', from: '2026-12-06', usualPlan: 'NO' },
      ],
    });
  });
});

describe('the recap', () => {
  test('"Start from today" leaves at once and sends nothing', async () => {
    const onLeave = jest.fn();
    await shown(<RecapFlow plan={CARD} onDone={jest.fn()} onLeave={onLeave} />);

    expect(screen.getByText(t('return.recap.away.other', { days: 2 }))).toBeOnTheScreen();
    await press(t('return.recap.today'));

    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(mockPost).not.toHaveBeenCalled();
  });

  test('a day the person logged is the anchor, by its meals, with no number of calories; nothing is chosen to begin with', async () => {
    await shown(<RecapFlow plan={CARD} onDone={jest.fn()} onLeave={jest.fn()} />);
    await press(t('return.recap.add'));

    expect(screen.getByText(t('return.recap.food.meal', { slot: t('food.slot.BREAKFAST'), items: t('food.suggestions.item', { name: 'Oats', quantity: 1, unit: 'cup' }) }))).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/kcal|calorie/i);
    for (const chip of screen.getAllByRole('button', { name: t('return.recap.food.choice.SAME') })) {
      expect(chip.props.accessibilityState).toMatchObject({ selected: false });
    }
    expect(screen.getByText(t('return.recap.food.why'))).toBeOnTheScreen();
  });

  test('every page goes on with nothing chosen, a chip tapped twice is taken back, and only what was said is sent', async () => {
    const onDone = jest.fn();
    await shown(<RecapFlow plan={CARD} onDone={onDone} onLeave={jest.fn()} />);
    await press(t('return.recap.add'));
    // Food: Saturday "Ate less", then taken back.
    const less = () => screen.getAllByRole('button', { name: t('return.recap.food.choice.LESS') })[0];
    await fireEvent.press(less());
    expect(less().props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(less());
    expect(less().props.accessibilityState).toMatchObject({ selected: false });
    await press(t('return.recap.next'));
    // Steps: only Saturday asks them.
    expect(screen.getAllByRole('button', { name: t('return.recap.steps.choice.USUAL') })).toHaveLength(1);
    await press(t('return.recap.next'));
    // Training: none on Saturday.
    expect(screen.getByText(t('return.recap.training.plan.other', { count: 3 }))).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: '0' })[0]);
    await press(t('return.recap.next'));
    // The usual plan: Sunday was not.
    await fireEvent.press(screen.getAllByRole('button', { name: t('return.recap.usual.choice.NO') })[1]);
    await press(t('return.recap.next'));
    // The weigh-in, last: skipped.
    await press(t('return.recap.weighIn.no'));

    expect(recapPosts()).toHaveLength(1);
    expect(recapPosts()[0][1]).toEqual({ body: { blocks: [{ kind: 'DAY', from: '2026-12-05', sessions: 0 }, { kind: 'DAY', from: '2026-12-06', usualPlan: 'NO' }] } });
    expect(onDone).toHaveBeenCalledWith(false);
  });

  test('no word of blame or of good and bad food anywhere in it (U7, the eating-disorder note)', () => {
    const words = JSON.stringify(en.return.recap);
    expect(words).not.toMatch(/missed|streak|behind|failed|cheat|good food|bad food|junk|binge|overate|on track|off track/i);
  });
});

describe('in the return flow', () => {
  test('offered before the training choice; "Start from today" goes on to it with nothing sent', async () => {
    mockPlan = { ...CARD, offer: 'RETURN', unloggedDays: 8 };
    await shown(<ReturnScreen />);

    expect(screen.getByRole('header', { name: t('return.recap.title') })).toBeOnTheScreen();
    await press(t('return.recap.today'));

    expect(screen.getByRole('header', { name: t('return.title') })).toBeOnTheScreen();
    expect(mockPost).not.toHaveBeenCalled();
  });

  test("answered already, it is not offered: the training choice comes first", async () => {
    mockPlan = { ...CARD, offer: 'RETURN', answered: true };
    await shown(<ReturnScreen />);
    expect(screen.getByRole('header', { name: t('return.title') })).toBeOnTheScreen();
  });

  test('the weigh-in asked for comes after the training answer, never before it', async () => {
    mockPlan = { ...CARD, offer: 'RETURN', blocks: [SUN] };
    delete mockPlan.sessionsPerWeek;
    await shown(<ReturnScreen />);
    await press(t('return.recap.add'));
    await press(t('return.recap.next'));
    await press(t('return.recap.next'));
    await press(t('return.recap.weighIn.yes'));
    expect(mockReplace).not.toHaveBeenCalled();

    await press(t('return.continue'));
    expect(mockReplace).toHaveBeenCalledWith('/weigh-in');
  });
});

describe("This week's card", () => {
  test('a short gap shows it; "Add context" opens the recap', async () => {
    await shown(<RecapCard readAt={0} />);

    expect(screen.getByText(t('return.recap.card.away.other', { days: 2 }))).toBeOnTheScreen();
    await press(t('return.recap.add'));
    expect(mockPush).toHaveBeenCalledWith('/recap');
  });

  test('"Start from today" sets it aside for this gap on this phone and sends nothing', async () => {
    await shown(<RecapCard readAt={0} />);
    await press(t('return.recap.today'));

    expect(screen.queryByTestId('recap-card')).toBeNull();
    expect(mockServices.recapCards.dismiss).toHaveBeenCalledWith(CARD);
    expect(mockPost).not.toHaveBeenCalled();
  });

  test('a card set aside for this gap is not shown again', async () => {
    mockDismissed = CARD.lastLogOn;
    await shown(<RecapCard readAt={0} />);
    expect(screen.queryByTestId('recap-card')).toBeNull();
  });

  test.each([
    ['the return flow\'s gap', { ...CARD, offer: 'RETURN' as const }],
    ['an answered one', { ...CARD, answered: true }],
    ['nothing to recap', null],
  ])('no card for %s', async (_name, plan) => {
    mockPlan = plan;
    await shown(<RecapCard readAt={0} />);
    expect(screen.queryByTestId('recap-card')).toBeNull();
  });

  test('the recap from the card leaves for the weigh-in when asked, and "Start from today" sets the card aside', async () => {
    await shown(<RecapScreen />);
    await press(t('return.recap.today'));
    expect(mockServices.recapCards.dismiss).toHaveBeenCalledWith(CARD);
    expect(mockBack).toHaveBeenCalled();
  });
});

// K-1557 (the walk of 24 Dec): "7 days without a log", then "8 days away" one tap later, for the same gap.
describe('one gap, one number', () => {
  const RETURN: Plan = { ...CARD, offer: 'RETURN', unloggedDays: 8 };

  test('the training choice after the recap says the number the recap said, not the days since the last log', async () => {
    mockPlan = RETURN;
    await shown(<ReturnScreen />);
    expect(screen.getByText(t('return.recap.away.other', { days: 8 }))).toBeOnTheScreen();
    await press(t('return.recap.today'));
    expect(screen.getByText(t('return.unlogged.other', { days: 8 }))).toBeOnTheScreen();
    expect(screen.queryByText(/9/)).toBeNull();
  });

  test('the recap answered already: still its number', async () => {
    mockPlan = { ...RETURN, answered: true };
    await shown(<ReturnScreen />);
    expect(screen.getByText(t('return.unlogged.other', { days: 8 }))).toBeOnTheScreen();
  });

  test('no recap to say it: the days away, alone', async () => {
    mockPlan = null;
    await shown(<ReturnScreen />);
    expect(screen.getByText(t('return.away.other', { days: 9 }))).toBeOnTheScreen();
  });
});
