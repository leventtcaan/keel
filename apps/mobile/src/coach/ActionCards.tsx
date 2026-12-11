import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { announce } from '@/components/ProblemText';
import { t } from '@/copy';
import { amountLine } from '@/food/amountText';
import { DraftPicks, type PickItem } from '@/food/DraftPicks';
import { type HandedMeal, handOffMeal } from '@/food/handoff';
import { savedMeal } from '@/food/savedMeal';
import { mid } from '@/food/single';
import { useSaved } from '@/saved/saved';
import { useAppServices } from '@/services/ServicesProvider';
import { mealSource } from '@/telemetry/mealSource';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type MealDraft, type MealPick, handedOf, newMealOf } from './mealDraft';

type Schemas = components['schemas'];

/** Today's walk as the reminders keep it (K-1216): the steps left and their line, the nudge's time, whether it is planned today. */
export type WalkToday = { day: string; remaining: number; body: string; at: string; planned: boolean };

/** What "Add to plan" said back, or that it could not be asked. */
type Planned = 'set' | 'off' | 'late' | 'quiet' | 'none' | 'failed';

/** What a press says on the card: today's reminder set, the reminders off (with the way to Settings), past the time, or a failure. */
const SAID: Record<Exclude<Planned, 'none'>, string> = {
  set: 'coach.action.walk.set',
  off: 'coach.action.walk.off',
  late: 'coach.action.walk.late',
  quiet: 'coach.action.walk.quiet',
  failed: 'coach.action.walk.failed',
};

/**
 * The engine's walk for the steps left (K-1236, ADR-092 Ek 2 #2): the line is Today's own read (U1: the engine's target less
 * Health's count, against the user's routes), the coach makes none up. "Add to plan" sets today's evening walk reminder alone;
 * the plan, the targets, the call and the user's own reminder switch stay as they are.
 */
export function WalkCard({ walk }: { walk: WalkToday }) {
  const { reminders } = useAppServices();
  const [said, setSaid] = useState<Planned | null>(walk.planned ? 'set' : null);
  const add = async () => {
    const answer: Planned = await reminders.planWalkToday().catch((): Planned => 'failed');
    setSaid(answer);
    if (answer !== 'none') announce(t(SAID[answer], { time: walk.at }));
  };
  // Nothing left to walk by the time it was pressed (past midnight, a newer read): the card has nothing to offer.
  if (said === 'none') return null;
  const line = said === null ? null : <Words words={t(SAID[said], { time: walk.at })} />;
  const way =
    said === null ? (
      <Button label={t('coach.action.walk.add')} onPress={() => void add()} />
    ) : said === 'off' ? (
      <Button label={t('coach.action.walk.settings')} variant="secondary" size="sm" onPress={() => router.push('/settings')} />
    ) : said === 'failed' ? (
      <Button label={t('coach.action.walk.add')} onPress={() => void add()} />
    ) : null;
  return (
    <Card id="walk" title={t('coach.action.walk.title')}>
      <Words words={walk.body} strong />
      {line}
      {way}
    </Card>
  );
}

/**
 * What fits what is left today (K-1236, K-507): the user's own food in their usual amount, as the database has it. "Log" takes it
 * to the meal screen as a draft (in memory, V3), where it is saved; nothing is logged from here.
 */
export function MealCard({ suggestion }: { suggestion: Schemas['Suggestion'] }) {
  const log = () => {
    handOffMeal([{ foodId: suggestion.foodId, name: suggestion.name, quantity: suggestion.amount.quantity, unit: suggestion.amount.unit }]);
    router.push('/meal');
  };
  return (
    <Card id="meal" title={t('coach.action.meal.title')}>
      <Words words={amountLine(suggestion.name, suggestion.amount)} strong />
      <Button label={t('coach.action.meal.log')} onPress={log} />
    </Card>
  );
}

/** Where a meal the coach drafted is: still a draft, being saved, saved, or a save that failed. */
type Drafted = 'draft' | 'saving' | 'saved' | 'failed';

/**
 * A meal the coach drafted from the person's words (K-1480, ADR-277 #3): the database's foods in their measure and the single numbers
 * of the ranges (U5: the record's middle; the ranges in the meal's detail). Save logs it as the meal form does — the offline queue's
 * meal (POST /v1/meals), counted as a meal from words, with the app's banner and Undo; Edit hands the foods to the meal screen to
 * change. Nothing is written before Save.
 */
export function MealDraftCard({ draft }: { draft: MealDraft }) {
  const { api, queue, takeBack, report } = useAppServices();
  const saved = useSaved();
  const [state, setState] = useState<Drafted>('draft');
  const slot = t(`food.slot.${draft.slot}`);
  const save = async () => {
    if (state === 'saving' || state === 'saved') return;
    setState('saving');
    const meal = newMealOf(draft, new Date());
    try {
      await queue.record({ kind: 'meal', body: meal });
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setState('failed');
      announce(t('meal.saveFailed'));
      return;
    }
    track('MEAL_LOGGED', { source: mealSource(draft.items.map((item) => item.foodId), 'WORDS', { own: () => false, favorites: new Set() }) });
    setState('saved');
    announce(t('coach.draft.meal.saved', { slot }));
    saved(savedMeal({ clientId: meal.clientId, slot: draft.slot, items: draft.items.length }, { api, takeBack, report }));
  };
  const edit = () => {
    handOffMeal(handedOf(draft), 'coach', draft.slot);
    router.push('/meal');
  };
  const problem = state === 'failed' ? <Words words={t('meal.saveFailed')} /> : null;
  const ways =
    state === 'saved' ? null : (
      <View style={styles.ways}>
        <Button label={t('coach.draft.save')} onPress={() => void save()} busy={state === 'saving'} disabled={state === 'saving'} />
        <Button label={t('coach.draft.edit')} variant="secondary" onPress={edit} disabled={state === 'saving'} />
      </View>
    );
  return (
    // Saved, its title says so (tour O38).
    <Card id="draft" title={state === 'saved' ? t('coach.draft.meal.saved', { slot }) : t('coach.draft.meal.title', { slot })}>
      {draft.items.map((item) => (
        <Words key={item.foodId} words={amountLine(item.name, item.amount)} strong />
      ))}
      <Words words={t('coach.draft.meal.numbers', { kcal: mid(draft.kcal), protein: mid(draft.proteinG) })} />
      {problem}
      {ways}
    </Card>
  );
}

/**
 * A meal the coach found but could not make sure of (K-1484): a measure the food does not have, no number the person wrote, or two foods
 * alike ("pide"). Its foods, the database's matches to pick from (a sure one picked), and one way: the meal screen with the picks, where
 * the amount is chosen. No energy is shown and nothing is written from it: no gram is guessed.
 */
export function MealPickCard({ draft }: { draft: MealPick }) {
  const open = (items: HandedMeal) => {
    // Into the meal the card names (K-1491), changeable there.
    handOffMeal(items, 'coach', draft.slot);
    router.push('/meal');
  };
  return (
    <Card id="pick" title={t('coach.draft.pick.title', { slot: t(`food.slot.${draft.slot}`) })}>
      <DraftPicks draft={draft} describe={pickLine} onLog={open} label={t('coach.draft.pick.open')} />
    </Card>
  );
}

/** A food to choose: the person's words, and the amount when the server was sure of it. */
const pickLine = (item: PickItem) => (item.amount === undefined ? item.food : amountLine(item.food, item.amount));

/** A card the engine's suggestion is on: the coral ground and the petrol button (ADR-094 §3), its title in the serif voice. */
export function Card({ id, title, children }: { id: 'walk' | 'meal' | 'draft' | 'pick' | 'weighIn' | 'cardio' | 'sets' | 'swap' | 'memory'; title: string; children: ReactNode }) {
  const { color } = useTheme();
  return (
    <View testID={`coach-action-${id}`} style={[styles.card, { backgroundColor: color.tintSuggest }]}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function Words({ words, strong = false }: { words: string; strong?: boolean }) {
  const { color } = useTheme();
  return <Text style={[styles.words, { color: strong ? color.text : color.textSecondary }]}>{words}</Text>;
}

const styles = StyleSheet.create({
  card: { borderRadius: tokens.radius.card, padding: tokens.space.md, gap: tokens.space.sm },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  words: { fontSize: tokens.type.body },
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
