import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'expo-symbols';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load } from '@/today/today';

import { BarcodeScanner } from './BarcodeScanner';
import { FoodList, type FoodRowData } from './FoodList';
import { foodRow } from './foodRows';
import { OwnFoodForm } from './OwnFoodForm';
import { foodParams } from './params';
import { SearchField } from './SearchField';
import { narrowed, searchKey, searchMemory } from './searchMemory';

type Schemas = components['schemas'];
type Found =
  | { state: 'idle' }
  | { state: 'tooShort' }
  // Asked, not answered yet: the list of the old words stays, dimmed, until the answer replaces it (K-1208; ADR-085 #2 cleared it per key).
  | { state: 'searching'; previous?: Schemas['Food'][] }
  // No answer at all (the request threw) vs an answer that was an error (ADR-085 #3): the connection is blamed only for the first.
  | { state: 'failed' }
  | { state: 'serverError' }
  | { state: 'found'; foods: Schemas['Food'][] }
  // A barcode not in the database, or not looked up: the product can be added by hand (never a dead end, K-1063).
  | { state: 'notInDatabase'; gtin: string }
  // A number the server refuses as a barcode (a wrong check digit, 400): the digits, not the connection.
  | { state: 'badNumber' }
  | { state: 'barcodeFailed' };

type Props = {
  /** The list holds as many items as the server takes: nothing more is offered, from a barcode either. */
  full: boolean;
  /** What is said then, already translated; the meal's own words by default. */
  fullNote?: string;
  /** A food picked: added to the meal on its natural portion, open as the portion step. */
  onFood: (food: Schemas['Food']) => void;
  /** A food logged as it stands, in one tap (the plus on a result); absent: results have no plus. */
  onLogNow?: (food: Schemas['Food']) => void;
  /** A quick add asked for (calories and macros typed, no food). Absent: no such button. */
  onQuickAdd?: () => void;
  /** A recipe to be made (K-1587). Absent: no such word (a recipe holds no recipe). */
  onCreateRecipe?: () => void;
  /** What to show while the search box is empty: favorites, the usual, recent, a past meal (FoodHome). */
  idle?: ReactNode;
  /** Shown under the empty search box: the meal's tray. While something is searched or scanned the results take its place (K-1587). */
  belowSearch?: ReactNode;
  /** The form for a food of the user's own opened or closed: the screen's own way out steps aside while it is typed in. */
  onForm?: (open: boolean) => void;
  /** Foods starred, by id, and the way to star one; absent: no heart on a result. */
  favorites?: ReadonlySet<string>;
  onFavorite?: (foodId: string, on: boolean) => void;
  /** Foods logged a moment ago, by id: their plus is a check for a moment. */
  added?: ReadonlySet<string>;
  /** The keyboard comes up with the screen (nothing else to offer yet). */
  autoFocus?: boolean;
  /** Opens on the barcode reader (the plus menu's Scan barcode); closed, the search is there as always. */
  scanFirst?: boolean;
};

/**
 * Finding a food (K-407, K-1063; Evre 7 A): by name in the database (ADR-008), or by a barcode read by the camera or typed — and, where
 * it can be one, the user's own recipe by name (K-423). It searches as the user types (ADR-085): a short wait after the
 * last key, the old list dimmed until the answer replaces it (K-1208), the keyboard's Search key without the wait. Each answer belongs to the search that
 * asked: a late one (slow network) never replaces a newer list, and none comes back once something was picked. A result is a
 * FoodList row: name, brand and portion, the macros as three marks, its calories as one number (ADR-090 #5), a heart and a plus that
 * logs it as it stands. A barcode that is found goes straight to the portion step; one that is not offers "Add it" (the product from its
 * label, the barcode filled in) and "Search instead" — never a dead end. Barcode and Quick add are two blocks under
 * the box until something is typed, Create food and New recipe words under the list. Shared by the meal and the recipe entry (the same item flow, K-423). The picker keeps the answers it had (K-1410, ADR-210 #6): words
 * searched again come back at once, and more letters narrow the list on the screen at once to the foods that still hold every word.
 */
export function FoodPicker({ full, fullNote, onFood, onLogNow, onQuickAdd, onCreateRecipe, idle, belowSearch, favorites, onFavorite, added, autoFocus, scanFirst = false, onForm }: Props) {
  const { api } = useAppServices();
  const { color } = useTheme();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found>({ state: 'idle' });
  const [scanning, setScanning] = useState(scanFirst);
  // The form for a food of the user's own, open from "Create food" or "Add it" (with the barcode that was not found).
  const [creating, setForm] = useState<{ gtin?: string; name?: string } | null>(null);
  const setCreating = (form: { gtin?: string; name?: string } | null) => {
    setForm(form);
    onForm?.(form !== null);
  };
  const searchSeq = useRef(0);
  const memory = useRef(searchMemory(foodParams.searchRemembered));
  // The words the list on the screen answers: only more letters of them narrow it (other words keep it whole, K-1208).
  const answeredFor = useRef<string | null>(null);
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopWaiting = () => {
    if (waiting.current !== null) clearTimeout(waiting.current);
    waiting.current = null;
  };
  // Nothing is searched once the picker is gone.
  useEffect(
    () => () => {
      stopWaiting();
      searchSeq.current++;
    },
    [],
  );

  const clear = () => {
    stopWaiting();
    searchSeq.current++;
    setFound({ state: 'idle' });
    setQuery('');
  };

  /** Asks the server for `q` (trimmed, long enough); its answer counts only while no newer search or key has come. */
  const ask = async (q: string) => {
    waiting.current = null;
    const mine = ++searchSeq.current;
    const startedAt = Date.now();
    const answer = await load(() => api.POST('/v1/foods/search', { body: { q, limit: foodParams.searchResults } }));
    if (mine !== searchSeq.current) return;
    // How the search went and how long the phone waited, never what was searched for (ADR-230 #3).
    track('FOOD_SEARCHED', {
      outcome: answer.state === 'ready' ? (answer.value.length === 0 ? 'EMPTY' : 'SUCCESS') : answer.state === 'failed' && answer.problem === 'NoConnection' ? 'OFFLINE' : 'FAILED',
      durationMs: Math.min(Date.now() - startedAt, 600_000),
    });
    if (answer.state === 'ready') {
      memory.current.keep(q, answer.value);
      answeredFor.current = q;
    }
    setFound(
      answer.state === 'ready'
        ? { state: 'found', foods: answer.value }
        : answer.state === 'failed' && answer.problem === 'NoConnection'
          ? { state: 'failed' }
          : { state: 'serverError' },
    );
  };

  /** The foods of the list on the screen, kept while newer words are searched (none: nothing to keep). */
  const shown = (): Schemas['Food'][] | undefined => (found.state === 'found' ? found.foods : found.state === 'searching' ? found.previous : undefined);
  /**
   * Searching `q`: the list on the screen stays; when `q` is more letters of the words it answers, narrowed to the foods that still hold
   * every word, where any do (K-1410).
   */
  const searching = (q: string): Found => {
    const previous = shown();
    if (previous === undefined) return { state: 'searching' };
    const before = answeredFor.current === null ? null : searchKey(answeredFor.current);
    const more = before !== null && searchKey(q).startsWith(before) && searchKey(q) !== before;
    const left = more ? narrowed(previous, q) : [];
    return { state: 'searching', previous: left.length > 0 ? left : previous };
  };

  /**
   * What was shown belongs to the old words, but it stays, dimmed, until the answer replaces it: no flicker on every key (K-1208). Empty
   * or too few letters take it away. Too few letters is a hint; enough is a wait, then a search.
   */
  const type = (text: string) => {
    setQuery(text);
    stopWaiting();
    searchSeq.current++;
    const q = text.trim();
    if (q === '') setFound({ state: 'idle' });
    else if (q.length < foodParams.searchMinChars) setFound({ state: 'tooShort' });
    else {
      const known = memory.current.get(q);
      if (known !== undefined) {
        answeredFor.current = q;
        return setFound({ state: 'found', foods: known });
      }
      setFound(searching(q));
      waiting.current = setTimeout(() => void ask(q), foodParams.searchDelayMs);
    }
  };

  /** The keyboard's Search key: the words as they are, without the wait. */
  const searchNow = () => {
    const q = query.trim();
    if (q.length < foodParams.searchMinChars) return type(query);
    stopWaiting();
    setFound(searching(q));
    void ask(q);
  };

  const pickFood = (food: Schemas['Food']) => {
    clear();
    onFood(food);
  };
  const logFood = (food: Schemas['Food']) => {
    clear();
    onLogNow?.(food);
  };

  /** A code from the reader, looked up as scanned (a UPC-E is expanded by the server, K-208). */
  const lookUpBarcode = async (gtin: string) => {
    setScanning(false);
    stopWaiting();
    const mine = ++searchSeq.current;
    let answer: Found | Schemas['Food'];
    let offline = false;
    try {
      const { data, response } = await api.POST('/v1/foods/barcode-lookup', { body: { gtin } });
      answer = data ?? (response.status === 404 ? { state: 'notInDatabase', gtin } : { state: response.status === 400 ? 'badNumber' : 'barcodeFailed' });
    } catch {
      answer = { state: 'barcodeFailed' };
      offline = true;
    }
    if (mine !== searchSeq.current) return;
    track('BARCODE_SCANNED', { outcome: 'id' in answer ? 'SUCCESS' : offline ? 'OFFLINE' : answer.state === 'notInDatabase' ? 'EMPTY' : 'FAILED' });
    // Found: straight to the portion step, the product on its label serving.
    if ('id' in answer) pickFood(answer);
    else setFound(answer);
  };

  const results = full ? [] : (shown() ?? []);
  const note = full
    ? (fullNote ?? t('meal.full', { max: foodParams.itemsMax }))
    : found.state === 'tooShort'
      ? t('meal.search.tooShort', { min: foodParams.searchMinChars })
      : found.state === 'searching'
        ? t('meal.search.searching')
        : found.state === 'failed'
          ? t('meal.search.failed')
          : found.state === 'serverError'
            ? t('meal.search.serverError')
            : found.state === 'notInDatabase'
              ? t('meal.barcode.notFound')
              : found.state === 'badNumber'
                ? t('meal.barcode.badNumber')
                : found.state === 'barcodeFailed'
                  ? t('meal.barcode.failed')
                  : null;
  const noMatch = found.state === 'found' && found.foods.length === 0 && !full;

  // Built outside the JSX children (the raw-text guard reads them).
  const rows: FoodRowData[] = results.map((food) => {
    const row = foodRow(food);
    return {
      key: food.id,
      testID: `result-${food.id}`,
      name: food.name,
      sub: row.sub,
      kcal: row.kcal,
      macros: row.macros,
      ...(food.own === true ? { badge: t('meal.row.own') } : {}),
      onOpen: () => pickFood(food),
      ...(onLogNow === undefined ? {} : { onLog: () => logFood(food) }),
      openLabel: t('meal.search.add', { name: food.name }),
      logLabel: t('meal.search.logNow', { name: food.name }),
      ...(favorites === undefined || onFavorite === undefined
        ? {}
        : { favorite: { on: favorites.has(food.id), onToggle: () => onFavorite(food.id, !favorites.has(food.id)) } }),
      ...(added?.has(food.id) === true ? { added: true } : {}),
    };
  });
  const resultList = <FoodList testID="results" rows={rows} {...(found.state === 'searching' ? { dimmed: foodParams.searchStaleOpacity } : {})} />;
  // A barcode that was not found: the two ways on, in place of a dead end (K-1063).
  const missed =
    found.state === 'notInDatabase' && !full ? (
      <Card testID="barcode-miss">
        <Text style={[styles.text, { color: color.text }]}>{t('meal.barcode.missTitle')}</Text>
        <View style={styles.buttons}>
          <Button label={t('meal.barcode.addIt')} onPress={() => setCreating({ gtin: found.gtin })} />
          <Button label={t('meal.barcode.searchInstead')} variant="secondary" onPress={clear} />
        </View>
      </Card>
    ) : null;
  // Quick add beside a retry, when the search or the scan did not work: the tiles above are not there then.
  const quickLink = onQuickAdd === undefined ? null : <Button label={t('meal.quickAdd.open')} variant="text" size="sm" onPress={onQuickAdd} />;
  const recipeLink = onCreateRecipe === undefined ? null : <Button label={t('recipes.new')} variant="text" size="sm" onPress={onCreateRecipe} />;
  const links =
    full || found.state !== 'idle' ? null : (
      <View style={styles.links} testID="food-links">
        <Button label={t('meal.own.short')} accessibilityLabel={t('meal.own.open')} variant="text" size="sm" onPress={() => setCreating({})} />
        {recipeLink}
      </View>
    );
  // The ways in beside typing, under the box until something is typed: the results need the room over the keyboard (ADR-286, K-1587).
  const quickTile = onQuickAdd === undefined ? null : <Tile icon="number" label={t('meal.quickAdd.open')} onPress={onQuickAdd} />;
  const tiles =
    full || found.state !== 'idle' ? null : (
      <View style={styles.tiles} testID="food-tiles">
        <Tile icon="barcode.viewfinder" label={t('meal.barcode.scanShort')} spoken={t('meal.barcode.scan')} iconID="scan-icon" onPress={() => setScanning(true)} />
        {quickTile}
      </View>
    );
  const empty = noMatch ? (
    <View style={styles.empty} testID="no-match">
      <Icon name="magnifyingglass" tone="muted" />
      <Text style={[styles.text, { color: color.textSecondary }]}>{t('meal.search.none')}</Text>
      <Button
        label={t('meal.search.createNamed', { name: query.trim() })}
        accessibilityLabel={t('meal.search.createNamedSpoken', { name: query.trim() })}
        variant="secondary"
        onPress={() => setCreating({ name: query.trim() })}
      />
    </View>
  ) : null;
  // A search that did not work (no connection, the server's error): one press tries the same words again, and Quick add stays, since it
  // is kept on the phone and needs no search (walk-through of 30 Nov: the screen was a line of text and nothing to press).
  const unreached = !full && (found.state === 'failed' || found.state === 'serverError');
  // A barcode not looked up (no connection): the scan again, one press, and Quick add beside it, as for a search.
  const unscanned = !full && found.state === 'barcodeFailed';
  // Built outside the JSX children (the raw-text guard reads them).
  const again = unreached ? (
    <Button label={t('meal.search.retry')} variant="secondary" size="sm" onPress={searchNow} />
  ) : (
    <Button label={t('meal.barcode.scanAgain')} variant="secondary" size="sm" onPress={() => setScanning(true)} />
  );
  const retry =
    unreached || unscanned ? (
      <View style={styles.links} testID="search-retry">
        {again}
        {quickLink}
      </View>
    ) : null;
  const idleView = found.state === 'idle' && !full ? idle : null;
  const trayView = found.state === 'idle' ? belowSearch : null;
  const scanner = scanning ? <BarcodeScanner onCode={(gtin) => void lookUpBarcode(gtin)} onClose={() => setScanning(false)} /> : null;
  if (creating !== null) {
    return (
      <OwnFoodForm
        {...(creating.gtin === undefined ? {} : { gtin: creating.gtin })}
        initialName={creating.gtin === undefined ? (creating.name ?? query.trim()) : ''}
        onCancel={() => setCreating(null)}
        onCreated={(food) => {
          setCreating(null);
          pickFood(food);
        }}
      />
    );
  }
  return (
    <View style={styles.search}>
      <SearchField
        label={t('meal.search.label')}
        placeholder={t('meal.search.placeholder')}
        value={query}
        onChangeText={type}
        onSearch={searchNow}
        hint={missed === null ? (note ?? undefined) : undefined}
        maxLength={foodParams.searchMaxChars}
        {...(autoFocus === true ? { autoFocus: true } : {})}
      />
      {tiles}
      {trayView}
      {missed}
      {resultList}
      {empty}
      {retry}
      {idleView}
      {links}
      {scanner}
    </View>
  );
}

/** One way in: its icon over its word, in a block of its own (ADR-288). */
function Tile({ icon, label, spoken = label, iconID, onPress }: { icon: SFSymbol; label: string; spoken?: string; iconID?: string; onPress: () => void }) {
  const { color } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress} style={({ pressed }) => [styles.tile, { backgroundColor: color.surface }, pressed && styles.dim]}>
      <Icon name={icon} testID={iconID} />
      <Text style={[styles.tileWord, { color: color.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: tokens.space.sm },
  tile: { flex: 1, minHeight: tokens.size.setRow, alignItems: 'center', justifyContent: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.sm, borderRadius: tokens.radius.card },
  tileWord: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold, textAlign: 'center' },
  dim: { opacity: tokens.opacity.dim },
  search: { gap: tokens.space.md },
  group: { gap: tokens.space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: tokens.space.lg },
  empty: { alignItems: 'center', gap: tokens.space.sm, paddingVertical: tokens.space.lg },
  text: { fontSize: tokens.type.body },
});
