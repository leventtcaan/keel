// constitution-audit (tools/anayasa-denetimi.sh)
/**
 * This week's call as a share card (ADR-076 Ek 2). Only a training or adherence call that
 * share.json lists by its copy key: its sentence and one reason whose short line counts only the plan and the sessions. Never
 * a safety call, a call that waits, a calorie, direction or body call; never a weight pace, a calorie step, a body weight or a
 * body fat (U4, U5, V3, ADR-055 #104). Every word a card can say is held to the forbidden phrases and the share list.
 */
import en from '../../../../data/copy/en.json';
import forbidden from '../../../../data/copy/forbidden-phrases.json';
import shareForbidden from '../../../../data/copy/share-forbidden.json';
import type { components } from '@/api/schema';
import { t } from '@/copy';
import { shareParams } from '@/share/params';
import { type StickerFacts, stickersFor } from '@/share/stickers';

type Decision = components['schemas']['Decision'];

const call = (extra: Partial<Decision> = {}): Decision => ({
  id: 'd1',
  madeOn: '2026-12-14',
  action: { type: 'STOP_LOAD_INCREASE' } as Decision['action'],
  reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' }, facts: { sessions: 3 } }],
  confidence: 'MEDIUM',
  nextReview: '2026-12-28',
  nextCallOn: '2026-12-21',
  copyKey: 'decision.stop_load_increase.plateau',
  application: { state: 'APPLIED' },
  declinable: true,
  changes: [],
  ...extra,
});

const facts = (decision: Decision | null): StickerFacts => ({ workout: null, consistency: null, progress: null, moves: new Map(), call: decision });
const card = (decision: Decision | null, units: 'METRIC' | 'IMPERIAL' = 'METRIC') => stickersFor(facts(decision), units).find((s) => s.kind === 'call');

test("a call that holds the weight: the kicker, the call's sentence, and the reason with the sessions it read", () => {
  const sticker = card(call())!;
  expect(sticker.kicker).toBe(t('share.sticker.call.kicker'));
  expect(sticker.title).toBe('Keep the same weight this week.');
  expect(sticker.lines).toEqual(['Sessions stalled: 3. The weight holds while reps catch up.']);
  expect(sticker.stats).toEqual([]);
  expect(sticker.weeks).toEqual([]);
});

test('a call resting on the safety net is never a card', () => {
  expect(card(call({ safety: true }))).toBeUndefined();
});

test.each([
  ['a call that waits', 'decision.no_decision_yet.data_insufficient', 'data_insufficient'],
  ['a safety stop', 'decision.hard_stop.low_energy_safety', 'low_energy_safety'],
  ['a calorie step', 'decision.adjust_calories.stall_window', 'stall_window'],
  ['a calorie hold at the floor', 'decision.continue.energy_floor', 'energy_floor'],
  ['a short cut', 'decision.continue.mini_cut_running', 'mini_cut_running'],
  ['food held, movement up', 'decision.change_movement.bmr_floor', 'bmr_floor'],
])('%s is never a card (not on share.json\'s list)', (_, copyKey, rule) => {
  expect(card(call({ copyKey, reasons: [{ rule, source: { tag: 'LITERATURE' } }] }))).toBeUndefined();
});

test('a reason that reads a weight pace is never on a card: the next reason that counts only the plan is', () => {
  const going = call({
    action: { type: 'CONTINUE' } as Decision['action'],
    copyKey: 'decision.continue.toward_goal',
    reasons: [
      { rule: 'toward_goal', source: { tag: 'EXPERIENCE' }, facts: { kgPerWeek: -0.4, weeks: 3 } },
      { rule: 'training_log_stable', source: { tag: 'EXPERIENCE' } },
    ],
  });
  const sticker = card(going)!;
  expect(sticker.title).toBe('Keep going exactly as you are.');
  expect(sticker.lines).toEqual(['Your log shows your lifts holding, so it decides.']);
  expect(card(going, 'IMPERIAL')!.lines.join(' ')).not.toMatch(/kg|lb|0\.4/);
});

test('a reason about the body or food is never on a card, even one with no number in it', () => {
  const steady = (rule: string) =>
    call({
      action: { type: 'CONTINUE' } as Decision['action'],
      copyKey: 'decision.continue.toward_goal',
      reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' }, facts: { kgPerWeek: -0.4, weeks: 3 } }, { rule, source: { tag: 'LITERATURE' } }],
    });
  for (const rule of ['weight_steady_waist_down', 'bulk_ceiling', 'low_fat_floor', 'energy_floor', 'cycle_check_needed', 'data_insufficient']) {
    expect([rule, card(steady(rule))]).toEqual([rule, undefined]);
  }
  expect(card(steady('training_log_stable'))).toBeDefined();
});

test('no reason that can be said (only a weight pace, or a count the call did not keep): no card', () => {
  expect(card(call({ copyKey: 'decision.continue.toward_goal', reasons: [{ rule: 'toward_goal', source: { tag: 'EXPERIENCE' }, facts: { kgPerWeek: -0.4, weeks: 3 } }] }))).toBeUndefined();
  expect(card(call({ reasons: [{ rule: 'plateau', source: { tag: 'EXPERIENCE' } }] }))).toBeUndefined();
});

test('no call, or one that could not be read: no card, and the other stickers are as before', () => {
  expect(card(null)).toBeUndefined();
  expect(stickersFor({ workout: null, consistency: null, progress: null, moves: new Map() }, 'METRIC')).toEqual([]);
});

describe('every word a card can say (the lists in share.json)', () => {
  type Tree = { [key: string]: string | Tree };
  const lookup = (key: string): string => key.split('.').reduce<string | Tree>((node, part) => (node as Tree)[part], en as unknown as Tree) as string;
  const allowed = new Set(shareParams.callCardReasonNumbers);
  const reasonKeys = shareParams.callCardReasonRules;
  const words = [
    t('share.sticker.call.kicker'),
    ...shareParams.callCardKeys.map((key) => lookup(`${key}.title`)),
    ...reasonKeys.map((rule) => lookup(`decision.ruleShort.${rule}`)),
  ];

  test('each listed call has its sentence, in a training or adherence call', () => {
    for (const key of shareParams.callCardKeys) {
      expect(typeof lookup(`${key}.title`)).toBe('string');
      expect(key).toMatch(/^decision\.(stop_load_increase|deload|full_rest_week|continue|fix_adherence|add_training_day|move_missed_sessions|fix_recovery)\./);
    }
  });

  test('a reason may count only the plan and the sessions: never a weight pace or a calorie step', () => {
    expect([...allowed].sort()).toEqual(['done', 'planned', 'sessions', 'weeks']);
    for (const rule of reasonKeys) {
      for (const [, name] of lookup(`decision.ruleShort.${rule}`).matchAll(/\{(\w+)\}/g)) expect([rule, allowed.has(name)]).toEqual([rule, true]);
    }
  });

  test('no sentence says a body weight, a calorie or a body fat (a week number, as in "week 2", is the plan\'s)', () => {
    for (const text of words) expect(text).not.toMatch(/\d\s*(kg|lb|kcal|%)|\bkg\b|\blb\b|kcal|calorie|\bfat\b|body\s*weight|weigh-in|weighed|\bwaist\b|\blean/i);
  });

  test('held to the forbidden phrases and the share list', () => {
    const rules = [...forbidden.rules, ...shareForbidden.rules].map((r) => new RegExp(r.pattern, 'i'));
    for (const text of words) for (const rule of rules) expect(text).not.toMatch(rule);
  });
});
