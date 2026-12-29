import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { KeyboardFrame } from '@/components/KeyboardFrame';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { Stepper } from '@/components/Stepper';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { askFirst } from '@/settings/askFirst';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type DraftItem, type KnownFoods, itemOf, requestsOf, withChange } from './draft';
import { FoodList } from './FoodList';
import { FoodPicker } from './FoodPicker';
import { foldedAmount, numbersOf } from './ItemRows';
import { foodParams } from './params';
import { PortionSheet } from './PortionSheet';
import { shareOf } from './recipe';
import { SectionHeader } from './SectionHeader';
import { kcalText, macroText, macrosOf } from './single';
import { useEstimate } from './useEstimate';

type Schemas = components['schemas'];

type Props = {
  /** The meal being logged: the recipe goes into it next. */
  slot: Schemas['MealSlot'];
  onSaved: (recipe: Schemas['Recipe']) => void;
  onCancel: () => void;
};

/**
 * A recipe of the user's own (K-1587, ADR-286; ADR-034): its name, how many portions it makes, and its ingredients, each found and measured
 * the way a food of a meal is. What one portion comes to stands over the one button and follows every change. Only the ingredients are sent;
 * the numbers are the server's (U1). It stands in place of the meal log until it is saved or left, and the meal waits behind it.
 */
export function RecipeForm({ slot, onSaved, onCancel }: Props) {
  const { api, report } = useAppServices();
  const { color } = useTheme();
  const navigation = useNavigation();
  const [name, setName] = useState('');
  const [portions, setPortions] = useState(1);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [known, setKnown] = useState<KnownFoods>(() => new Map());
  // The ingredient in the portion step: a new one (no index) or one of the list. Nothing changes in the list until its button is pressed.
  const [open, setOpen] = useState<{ index: number | null; item: DraftItem } | null>(null);
  const [problem, setProblem, occurrence] = useProblem();
  const [busy, setBusy] = useState(false);
  const saving = useRef(false); // two taps at once must not make two recipes
  // The save under way: its clientId, and every version sent with it (the server may hold any of them).
  const attempt = useRef<{ clientId: string; sent: Set<string> } | null>(null);

  // A swipe down would throw the ingredients away with no question.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [navigation]);

  const requests = requestsOf(items, known);
  const { estimate } = useEstimate(requests);
  const openRequests = open === null ? null : requestsOf([open.item], known);
  const step = useEstimate(openRequests);

  const save = async () => {
    if (saving.current) return;
    if (name.trim() === '') return setProblem(t('recipe.missing.name'));
    if (requests === null) return setProblem(t('recipe.missing.items'));
    saving.current = true;
    setBusy(true);
    Keyboard.dismiss();
    setProblem(null);
    const recipe = { name: name.trim(), portions, items: requests };
    const words = JSON.stringify(recipe);
    const post = () => {
      attempt.current ??= { clientId: newClientId(), sent: new Set() };
      attempt.current.sent.add(words);
      return api.POST('/v1/recipes', { body: { clientId: attempt.current.clientId, ...recipe } });
    };
    try {
      let answer = await post();
      // A save whose answer was lost had gone through with other words: that one goes, and what is on the screen is kept.
      if (answer.data !== undefined && answer.response.status === 200 && (attempt.current?.sent.size ?? 0) > 1) {
        const { response } = await api.DELETE('/v1/recipes/{id}', { params: { path: { id: answer.data.id } } });
        if (!response.ok && response.status !== 404) return setProblem(t('recipe.needsConnection'));
        attempt.current = null;
        answer = await post();
      }
      if (answer.data !== undefined) return onSaved(answer.data);
      setProblem(t(answer.response.status >= 500 ? 'recipe.needsConnection' : 'recipe.refused'));
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('recipe.needsConnection'));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const leave = () => {
    if (name.trim() === '' && items.length === 0) return onCancel();
    askFirst({ title: t('recipe.discard.title'), body: t('recipe.discard.body'), confirmLabel: t('recipe.discard.confirm'), keepLabel: t('recipe.discard.keep'), onConfirm: onCancel });
  };

  const submit = () => {
    if (open === null) return;
    const { index, item } = open;
    setItems((before) => (index === null ? [...before, item] : before.map((one, i) => (i === index ? item : one))));
    setProblem(null);
    setOpen(null);
  };

  const list =
    items.length === 0 ? null : (
      <FoodList
        testID="recipe-items"
        rows={items.map((item, index) => {
          const numbers = numbersOf(item, estimate?.items[index], undefined, false);
          return {
            key: `${item.foodId}-${index}`,
            testID: `ingredient-${index}`,
            name: item.name,
            sub: foldedAmount(item),
            ...(numbers === null ? {} : { kcal: numbers.kcal }),
            onOpen: () => setOpen({ index, item }),
            openLabel: t('meal.item.open', { name: item.name }),
          };
        })}
      />
    );
  const each = items.length === 0 || estimate === null ? null : macrosOf(shareOf(estimate, portions));
  const eachLine =
    each === null ? null : (
      <View testID="recipe-each" style={styles.each}>
        <Text style={[styles.word, { color: color.muted }]}>{t('recipe.each')}</Text>
        <Text style={[styles.kcal, { color: color.text }]}>{kcalText(each.kcal)}</Text>
        <Text style={[styles.word, { color: color.textSecondary }]}>{macroText(each)}</Text>
      </View>
    );
  const problemLine =
    problem === null ? null : (
      <ProblemText occurrence={occurrence} style={[styles.word, { color: color.text }]}>
        {problem}
      </ProblemText>
    );
  const sheet =
    open === null ? null : (
      <PortionSheet
        item={open.item}
        index={open.index ?? items.length}
        known={known}
        {...(step.estimate?.items[0] === undefined ? {} : { estimate: step.estimate.items[0] })}
        waiting={step.waiting}
        slot={slot}
        mode="done"
        {...(open.index === null
          ? { submitLabel: t('recipe.addIngredient') }
          : {
              onRemove: () => {
                setItems((before) => before.filter((_, i) => i !== open.index));
                setOpen(null);
              },
            })}
        busy={false}
        blocked={openRequests === null}
        onChange={(part) => setOpen((before) => (before === null ? null : { ...before, item: withChange(before.item, part) }))}
        onSubmit={submit}
        onClose={() => setOpen(null)}
      />
    );
  return (
    <>
      <KeyboardFrame>
        <View style={styles.fill} testID="recipe-form">
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
              {t('recipe.title')}
            </Text>
            <Button label={t('meal.own.cancel')} variant="text" onPress={leave} disabled={busy} />
          </View>
          {/* While it is being saved nothing changes under it: what is typed then would not be in what was sent. */}
          <View style={styles.fill} pointerEvents={busy ? 'none' : 'auto'} testID="recipe-body">
            <FormScroll contentContainerStyle={styles.body}>
              <TextField label={t('recipe.name')} value={name} onChangeText={setName} maxLength={foodParams.recipeNameMaxChars} autoFocus />
              <View style={styles.field} testID="recipe-portions">
                <Text style={[styles.label, { color: color.muted }]}>{t('recipe.portions')}</Text>
                <Stepper label={t('recipe.portions')} value={portions} onChange={setPortions} step={1} min={1} max={foodParams.recipePortionsMax} />
              </View>
              <View style={styles.group}>
                <SectionHeader title={t('recipe.ingredients')} />
                {list}
                <FoodPicker
                  full={items.length >= foodParams.itemsMax}
                  fullNote={t('recipe.full', { max: foodParams.itemsMax })}
                  onFood={(food) => {
                    setKnown((before) => new Map(before).set(food.id, food));
                    setOpen({ index: null, item: itemOf(food) });
                  }}
                />
              </View>
            </FormScroll>
          </View>
          <View style={styles.dock}>
            {problemLine}
            {eachLine}
            <Button label={t('recipe.save')} onPress={() => void save()} disabled={busy} busy={busy} />
          </View>
        </View>
      </KeyboardFrame>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.sm },
  title: { ...tokens.face.display, flexShrink: 1, fontSize: tokens.type.heading },
  body: { paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.sm, gap: tokens.space.lg },
  group: { gap: tokens.space.sm },
  field: { gap: tokens.space.xs },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  each: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: tokens.space.sm },
  word: { fontSize: tokens.type.bodySmall, fontVariant: ['tabular-nums'] },
  kcal: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold, fontVariant: ['tabular-nums'] },
  dock: { gap: tokens.space.sm, paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.sm, paddingBottom: tokens.space.sm },
});
