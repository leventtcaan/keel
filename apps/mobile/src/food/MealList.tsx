import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { amountPhrase } from './amountText';
import { QUICK } from './draft';
import { type DayMeal, groupBySlot } from './meals';
import { dayOrder } from './slots';
import { kcalText, mid } from './single';
import { SwipeRow } from './SwipeRow';
import { useStacked } from './useStacked';

type Schemas = components['schemas'];
type Meal = Schemas['Meal'];
type Slot = Schemas['MealSlot'];

/** The amount line of a logged item; a quick add has no food or portion, and its name already says what it is: no second line (K-1066). */
const amountOf = (item: Schemas['EstimatedItem']) => (item.foodId === QUICK ? null : amountPhrase(item.amount));

/** Spoken: food names carry commas ("Oats, rolled"), so items are set apart by a stronger pause. */
const spokenItems = (meal: Meal) => meal.items.map((item) => item.name).join('; ');
/** A slot's total: the middle of each log's range, added. */
const slotKcal = (meals: Meal[]) => kcalText(meals.reduce((sum, meal) => sum + mid(meal.kcal), 0));

type ListProps = {
  meals: DayMeal[];
  /** The server's list was read; only then can it say nothing is logged. */
  complete: boolean;
  /** Today, or a day gone by: what "nothing logged" says. */
  isToday: boolean;
  /** The meals with nothing in them on this day: each offers its own add, and yesterday's. */
  emptySlots: Slot[];
  /** Yesterday's meals (the day before's, on a past day) for the empty slots: one tap logs all of a slot's again (K-407). */
  offers?: Meal[];
  /** "Same as yesterday", worded for the day shown. */
  repeatTitle?: string;
  onRepeat?: (meals: Meal[]) => void;
  /** A tap is still being kept: the offers wait. */
  busy?: boolean;
  /** Tap an item: change its amount or portion in place. */
  onEditItem: (meal: Meal, index: number) => void;
  /** Swipe an item away (the screen takes it out and offers Undo). */
  onDeleteItem: (meal: Meal, index: number) => void;
  /** The slot's menu: delete every log of the slot (one Undo puts them all back). */
  onDeleteSlot: (meals: Meal[]) => void;
  /** Add a food to this slot of the day being shown. */
  onAdd: (slot: Slot) => void;
  /** The slot's menu offers this on a day that is not today: log its meals again for today. */
  onLogToday?: (meals: Meal[]) => void;
};

/**
 * The day's meals, each item with its amount and its kcal as one number (K-1063, ADR-090 #5): tap an item to change its amount or
 * portion where it stands, swipe it left to delete it (the app's banner offers Undo). Logs of the same slot are one section under one header (K-1066): the
 * slot's total is their sum and its menu acts on all of them. A meal not sent yet has no numbers: the server estimates it when it arrives. Every
 * meal is there, empty or not, in one fixed order with its own plus (ADR-286, ADR-288); an empty one offers yesterday's in one tap.
 */
export function MealList({ meals, complete, isToday, emptySlots, offers = [], repeatTitle, onRepeat = () => {}, busy = false, onEditItem, onDeleteItem, onDeleteSlot, onAdd, onLogToday }: ListProps) {
  const { color } = useTheme();
  const stacked = useStacked();
  const menu = (slot: Slot, logs: Meal[]) =>
    Alert.alert(t(`food.slot.${slot}`), undefined, [
      ...(onLogToday === undefined ? [] : [{ text: t('food.meals.logToday'), onPress: () => onLogToday(logs) }]),
      { text: t('food.meals.deleteMeal'), style: 'destructive' as const, onPress: () => onDeleteSlot(logs) },
      { text: t('food.meals.cancel'), style: 'cancel' as const },
    ]);
  const groups = groupBySlot(meals);
  // The plus of every meal: a square on the card, orange as words and marks are (ADR-288).
  const plus = (slot: Slot) => (
    <Pressable
      testID={`add-${slot}`}
      accessibilityRole="button"
      accessibilityLabel={t('food.meals.addTo', { slot: t(`food.slot.${slot}`) })}
      onPress={() => onAdd(slot)}
      style={({ pressed }) => [styles.plus, { backgroundColor: color.raise }, pressed && styles.dim]}>
      <Icon name="plus" size="small" tone="accent" />
    </Pressable>
  );
  const emptySection = (slot: Slot) => {
    const yesterday = offers.filter((meal) => meal.slot === slot);
    const slotName = t(`food.slot.${slot}`);
    const name = (
      <Text testID={`name-empty-${slot}`} accessibilityRole="header" style={[styles.slot, { color: color.text }]}>
        {slotName}
      </Text>
    );
    // An empty day says so once, above the meals; a list that was not read says nothing of it (walk-through of 30 Nov #2).
    const nothing = meals.length === 0 || !complete ? null : <Text style={[styles.amount, { color: color.muted }]}>{t('food.meals.emptySlot')}</Text>;
    const same =
      yesterday.length === 0 ? (
        nothing
      ) : (
        <Pressable
          testID={`same-${slot}`}
          accessibilityRole="button"
          accessibilityLabel={t('food.repeat.spoken', { slot: slotName, items: yesterday.map(spokenItems).join('; ') })}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => onRepeat(yesterday)}
          style={({ pressed }) => [styles.same, pressed && styles.dim]}>
          <Text style={[styles.sameWords, { color: color.accent }]}>{repeatTitle}</Text>
          <Text style={[styles.amount, { color: color.muted }]}>{slotKcal(yesterday)}</Text>
        </Pressable>
      );
    return (
      <View key={slot} testID={`empty-${slot}`} style={[styles.card, styles.emptySlot, stacked && styles.wrap, { backgroundColor: color.surface }]}>
        <View testID={`what-empty-${slot}`} style={[styles.what, stacked && styles.ownLine]}>
          {name}
          {same}
        </View>
        {plus(slot)}
      </View>
    );
  };
  const noneLine =
    meals.length === 0 && complete ? <Text style={[styles.empty, { color: color.textSecondary }]}>{t(isToday ? 'food.meals.none' : 'food.meals.noneDay')}</Text> : null;
  return (
    <View testID="meals" key={stacked ? 'stacked' : 'row'} style={styles.list}>
      {noneLine}
      {dayOrder(groups.map((group) => group.slot), emptySlots).map((slot) => {
        const group = groups.find((one) => one.slot === slot);
        if (group === undefined) return emptySection(slot);
        const slotName = t(`food.slot.${group.slot}`);
        // Every log of the slot lists its items in one card, in the order they were logged; each item still acts on its own log.
        // Built outside the JSX children (the raw-text guard reads them).
        const items = group.meals.flatMap((meal) => meal.items.map((item, index) => ({ meal, item, index })));
        const sent = group.meals.length > 0;
        const menuButton = sent ? (
          <Pressable
            testID={`menu-${group.slot}`}
            accessibilityRole="button"
            accessibilityLabel={t('food.meals.menu', { slot: slotName })}
            onPress={() => menu(group.slot, group.meals)}
            style={({ pressed }) => [styles.menu, pressed && styles.dim]}>
            <Icon name="ellipsis" size="small" tone="muted" />
          </Pressable>
        ) : null;
        const card = items.length === 0 ? null : (
          <View>
            {items.map(({ meal, item, index }) => {
              const amount = amountOf(item);
              return (
                <SwipeRow key={`${meal.id}-${item.foodId}-${index}`} testID={`swipe-${meal.id}-${index}`} label={t('food.meals.delete')} onDelete={() => onDeleteItem(meal, index)}>
                  <Pressable
                    testID={`item-${meal.id}-${index}`}
                    accessibilityRole="button"
                    accessibilityLabel={t('food.meals.correct', { slot: slotName, items: item.name, kcal: kcalText(mid(item.kcal)) })}
                    onPress={() => onEditItem(meal, index)}
                    style={[styles.item, stacked && styles.wrap]}>
                    <View style={[styles.what, stacked && styles.ownLine]}>
                      <Text style={[styles.name, { color: color.text }]}>{item.name}</Text>
                      {amount !== null && <Text style={[styles.amount, { color: color.muted }]}>{amount}</Text>}
                    </View>
                    <Text style={[styles.kcal, { color: color.muted }]}>{kcalText(mid(item.kcal))}</Text>
                  </Pressable>
                </SwipeRow>
              );
            })}
          </View>
        );
        const waiting = group.waiting > 0 && sent ? <Text style={[styles.amount, styles.waiting, { color: color.muted }]}>{t('food.meals.waiting')}</Text> : null;
        return (
          <View key={group.slot} style={[styles.card, styles.meal, { backgroundColor: color.surface }]} testID={`meal-${group.slot}`}>
            <View testID={`header-${group.slot}`} style={[styles.header, stacked && styles.wrap]}>
              <Text testID={`slot-${group.slot}`} accessibilityRole="header" style={[styles.slot, stacked && styles.ownLine, { color: color.text }]}>
                {slotName}
              </Text>
              {menuButton}
              <Text style={sent ? [styles.mealKcal, { color: color.text }] : [styles.amount, { color: color.muted }]}>{sent ? slotKcal(group.meals) : t('food.meals.waiting')}</Text>
              {plus(group.slot)}
            </View>
            {card}
            {waiting}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: tokens.space.sm },
  // A meal is one block: its name, its total and its plus, then what it holds (ADR-288).
  card: { borderRadius: tokens.radius.card, overflow: 'hidden' },
  meal: { paddingBottom: tokens.space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingLeft: tokens.space.md, paddingRight: tokens.space.sm, paddingVertical: tokens.space.sm },
  slot: { flexGrow: 1, flexShrink: 1, ...tokens.face.display, fontSize: tokens.type.heading },
  mealKcal: { ...tokens.face.displayBold, fontSize: tokens.type.displaySmall, fontVariant: ['tabular-nums'] },
  menu: { width: tokens.size.touch, height: tokens.size.touch, alignItems: 'center', justifyContent: 'center' },
  plus: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.radius.chip, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.sm, paddingHorizontal: tokens.space.md, minHeight: tokens.size.touch },
  what: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: tokens.type.body },
  amount: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  waiting: { paddingHorizontal: tokens.space.md, paddingBottom: tokens.space.sm },
  kcal: { fontSize: tokens.type.body, fontVariant: ['tabular-nums'] },
  empty: { fontSize: tokens.type.body },
  same: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: tokens.space.sm, minHeight: tokens.size.touch },
  sameWords: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
  // The largest text sizes (K-1341): a row's texts wrap, a meal's name on a line of its own above its calories and buttons.
  wrap: { flexWrap: 'wrap' },
  ownLine: { flexBasis: '100%' },
  emptySlot: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, paddingLeft: tokens.space.md, paddingRight: tokens.space.sm, paddingVertical: tokens.space.sm },
});
