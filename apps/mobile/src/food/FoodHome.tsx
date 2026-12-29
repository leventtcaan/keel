import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { amountPhrase } from './amountText';
import { PORTION, recipeItemId } from './draft';
import { dayLabel } from './dayLabel';
import { FoodList, type FoodRowData } from './FoodList';
import { foodRow, suggestionRow } from './foodRows';
import { foodParams } from './params';
import { ONE_PORTION, isUnavailable } from './recipe';
import { SectionHeader } from './SectionHeader';
import { kcalText, macrosOf } from './single';
import type { SlotLog } from './tray';
import { useStacked } from './useStacked';

type Schemas = components['schemas'];

type Props = {
  slot: Schemas['MealSlot'];
  favorites: Schemas['Food'][];
  favoriteIds: ReadonlySet<string>;
  /** The user's recipes, the one just made first. */
  recipes: Schemas['Recipe'][];
  /** The foods usually had at this meal (the server filters by meal), most often first. */
  usual: Schemas['Suggestion'][];
  /** The foods eaten lately at this meal, freshest first. */
  recent: Schemas['Suggestion'][];
  /** The past meals of this slot to log again, as one row each; empty when the meal already has something today. */
  again: SlotLog[];
  /** Today, to say "yesterday". */
  today: string;
  /** Foods logged a moment ago, by id. */
  added: ReadonlySet<string>;
  onOpenSuggestion: (suggestion: Schemas['Suggestion']) => void;
  onLogSuggestion: (suggestion: Schemas['Suggestion']) => void;
  onOpenFood: (food: Schemas['Food']) => void;
  onLogFood: (food: Schemas['Food']) => void;
  onLogAgain: (log: SlotLog) => void;
  /** A recipe's portion step; one that can no longer be worked out: the question whether to delete it. */
  onOpenRecipe: (recipe: Schemas['Recipe']) => void;
  onLogRecipe: (recipe: Schemas['Recipe']) => void;
  onFavorite: (foodId: string, on: boolean) => void;
};

/**
 * What can be logged without typing (Evre 7 A, ADR-090 Ek 6): one list with sections, in the order a person reaches for them. A whole past
 * meal first, as one row ("Same as yesterday's breakfast"); the hearted foods; the user's recipes; the foods usually had at this meal; the recent ones — each
 * food once, in the highest section it belongs to. Every row has the same look: a plus logs the portion shown right away, the row opens the
 * portion step, the heart keeps the food. A user with nothing yet is told how to start (the first day): search or scan, one line.
 */
export function FoodHome({ slot, favorites, favoriteIds, recipes, usual, recent, again, today, added, onOpenSuggestion, onLogSuggestion, onOpenFood, onLogFood, onLogAgain, onOpenRecipe, onLogRecipe, onFavorite }: Props) {
  const { color } = useTheme();
  const [allFavorites, setAllFavorites] = useState(false);
  const [allRecipes, setAllRecipes] = useState(false);
  const [moreRecent, setMoreRecent] = useState(false);
  const slotName = t(`food.slot.${slot}`).toLowerCase();

  const recipesShown = allRecipes ? recipes : recipes.slice(0, foodParams.browseFavoritesMax);
  const taken = new Set([...favorites.map((food) => food.id), ...recipesShown.map(recipeItemId)]);
  const usualShown = usual.filter((one) => !taken.has(one.foodId)).slice(0, foodParams.browseUsualMax);
  usualShown.forEach((one) => taken.add(one.foodId));
  const recentAll = recent.filter((one) => !taken.has(one.foodId));
  const recentShown = recentAll.slice(0, moreRecent ? foodParams.quickRecentMax : foodParams.browseRecentMax);

  const hearted = (foodId: string, unit: string) => (unit === PORTION ? {} : { favorite: { on: favoriteIds.has(foodId), onToggle: () => onFavorite(foodId, !favoriteIds.has(foodId)) } });
  const suggestionRows = (list: Schemas['Suggestion'][], prefix: string): FoodRowData[] =>
    list.map((one) => {
      const row = suggestionRow(one);
      return {
        key: `${prefix}-${one.foodId}`,
        testID: `${prefix}-${one.foodId}`,
        name: one.name,
        sub: row.sub,
        kcal: row.kcal,
        macros: row.macros,
        onOpen: () => onOpenSuggestion(one),
        onLog: () => onLogSuggestion(one),
        openLabel: t('meal.search.add', { name: one.name }),
        logLabel: t('food.suggestions.log', { name: one.name }),
        ...hearted(one.foodId, one.amount.unit),
        ...(added.has(one.foodId) ? { added: true } : {}),
      };
    });
  const shownFavorites = allFavorites ? favorites : favorites.slice(0, foodParams.browseFavoritesMax);
  const favoriteRows: FoodRowData[] = shownFavorites.map((food) => {
    const row = foodRow(food);
    return {
      key: `fav-${food.id}`,
      testID: `fav-${food.id}`,
      name: food.name,
      sub: row.sub,
      kcal: row.kcal,
      macros: row.macros,
      onOpen: () => onOpenFood(food),
      onLog: () => onLogFood(food),
      openLabel: t('meal.search.add', { name: food.name }),
      logLabel: t('meal.search.logNow', { name: food.name }),
      favorite: { on: favoriteIds.has(food.id), onToggle: () => onFavorite(food.id, !favoriteIds.has(food.id)) },
      ...(added.has(food.id) ? { added: true } : {}),
    };
  });

  const recipeRows: FoodRowData[] = recipesShown.map((recipe) => {
    const { perPortion } = recipe;
    const id = { key: recipe.id, testID: `recipe-${recipe.id}`, name: recipe.name, onOpen: () => onOpenRecipe(recipe) };
    if (perPortion === undefined || isUnavailable(recipe)) return { ...id, sub: t('recipes.unavailable'), openLabel: t('recipes.deleteSpoken', { name: recipe.name }) };
    const { kcal, ...macros } = macrosOf(perPortion);
    return {
      ...id,
      sub: amountPhrase(ONE_PORTION),
      kcal,
      macros,
      onLog: () => onLogRecipe(recipe),
      openLabel: t('meal.recipes.add', { name: recipe.name }),
      logLabel: t('meal.search.logNow', { name: recipe.name }),
      ...(added.has(recipeItemId(recipe)) ? { added: true } : {}),
    };
  });

  const nothing = favorites.length === 0 && recipes.length === 0 && usualShown.length === 0 && recentAll.length === 0 && again.length === 0;
  if (nothing) return <EmptyState icon="magnifyingglass" text={t('meal.home.empty')} testID="browse-empty" />;

  // Built outside the JSX children (the raw-text guard reads them).
  const againBlock =
    again.length === 0 ? null : (
      <View testID="again" style={styles.group}>
        {again.map((log) => (
          <AgainRow key={`${log.day}-${log.slot}`} log={log} today={today} slot={slot} slotName={slotName} onLog={() => onLogAgain(log)} />
        ))}
      </View>
    );
  const showAll =
    favorites.length > foodParams.browseFavoritesMax && !allFavorites
      ? { action: { label: t('meal.home.showAll', { count: favorites.length }), onPress: () => setAllFavorites(true) } }
      : {};
  // A heart tapped here never moves a row (K-1524): the food joins the group the next time the page opens, and the group says so.
  const emptyFavorites = t(favoriteIds.size > 0 ? 'meal.home.favoritesKept' : 'meal.home.favoritesEmpty');
  const favoritesBody =
    favoriteRows.length > 0 ? (
      <FoodList rows={favoriteRows} testID="browse-favorites" />
    ) : (
      <View style={[styles.hint, { backgroundColor: color.surface }]} testID="favorites-empty">
        <Icon name={favoriteIds.size > 0 ? 'heart.fill' : 'heart'} size="small" tone="muted" />
        <Text style={[styles.hintText, { color: color.muted }]}>{emptyFavorites}</Text>
      </View>
    );
  const allRecipesAction = recipes.length > recipesShown.length ? { action: { label: t('meal.home.showAll', { count: recipes.length }), onPress: () => setAllRecipes(true) } } : {};
  const recipesBlock =
    recipeRows.length === 0 ? null : (
      <View style={styles.group}>
        <SectionHeader title={t('meal.recipes.heading')} {...allRecipesAction} />
        <FoodList rows={recipeRows} testID="browse-recipes" />
      </View>
    );
  const usualBlock = usualShown.length === 0 ? null : <FoodList title={t(`meal.forSlot.${slot}.usual`)} rows={suggestionRows(usualShown, 'usual')} testID="browse-usual" />;
  const moreRecentAction = recentAll.length > recentShown.length ? { action: { label: t('meal.home.showMore'), onPress: () => setMoreRecent(true) } } : {};
  const recentBlock =
    recentShown.length === 0 ? null : (
      <View style={styles.group}>
        <SectionHeader title={t('meal.home.recent')} {...moreRecentAction} />
        <FoodList rows={suggestionRows(recentShown, 'recent')} testID="browse-recent" />
      </View>
    );

  return (
    <View style={styles.part} testID="browse">
      {againBlock}
      <View testID="favorites" style={styles.group}>
        <SectionHeader title={t('meal.home.favorites')} {...showAll} />
        {favoritesBody}
      </View>
      {recipesBlock}
      {usualBlock}
      {recentBlock}
    </View>
  );
}

/** A whole past meal of this slot as one row: its foods, its calories as one number, a plus; the row itself logs it. */
function AgainRow({ log, today, slot, slotName, onLog }: { log: SlotLog; today: string; slot: Schemas['MealSlot']; slotName: string; onLog: () => void }) {
  const { color } = useTheme();
  const stacked = useStacked();
  const yesterday = dayLabel(log.day, today) === t('food.day.yesterday');
  // Each meal's own words: Turkish endings change with the meal's name (ADR-094 Ek 4 #2).
  const title = yesterday ? t(`meal.forSlot.${slot}.yesterday`) : t(`meal.forSlot.${slot}.other`, { day: dayLabel(log.day, today) });
  const items = log.items.map((item) => item.name).join(' · ');
  return (
    <Pressable
      testID={`again-${log.day}`}
      key={stacked ? 'stacked' : 'row'}
      accessibilityRole="button"
      accessibilityLabel={t('meal.again.spoken', { slot: slotName, items: log.items.map((item) => item.name).join('; ') })}
      onPress={onLog}
      style={({ pressed }) => [styles.again, stacked && styles.wrap, { backgroundColor: color.surface }, pressed && styles.dim]}>
      <View style={[styles.againTexts, stacked && styles.ownLine]}>
        <Text style={[styles.againTitle, { color: color.text }]}>
          {title}
        </Text>
        <Text style={[styles.againItems, { color: color.muted }]}>
          {items}
        </Text>
      </View>
      <Text style={[styles.againKcal, { color: color.text }]}>{kcalText(log.kcal)}</Text>
      <View testID={`again-${log.day}-log`} style={[styles.plus, { backgroundColor: color.raise }]}>
        <Icon name="plus" size="small" tone="accent" />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  part: { gap: tokens.space.lg },
  group: { gap: tokens.space.xs },
  hint: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, borderRadius: tokens.radius.card, padding: tokens.space.md },
  hintText: { flex: 1, fontSize: tokens.type.bodySmall },
  again: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, borderRadius: tokens.radius.card, padding: tokens.space.md, minHeight: tokens.size.row },
  plus: { width: tokens.size.touch, height: tokens.size.touch, borderRadius: tokens.radius.chip, alignItems: 'center', justifyContent: 'center' },
  againTexts: { flex: 1, minWidth: 0, gap: tokens.space.xs },
  againTitle: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  againItems: { fontSize: tokens.type.bodySmall },
  againKcal: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold, fontVariant: ['tabular-nums'] },
  dim: { opacity: tokens.opacity.dim },
  // The largest text sizes (K-1341): the meal's foods on a line of their own, its calories and plus under them.
  wrap: { flexWrap: 'wrap' },
  ownLine: { flexBasis: '100%' },
});
