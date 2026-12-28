import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import type { components } from '@/api/schema';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { askFirst } from '@/settings/askFirst';
import { load } from '@/today/today';

type Schemas = components['schemas'];

/**
 * The user's recipes for the meal log (K-1587), read once when it opens: a read that fails is none offered, never an error, since the search
 * does the logging. One just made is put first; one deleted leaves at once, after a question, and only if the server took it.
 */
export function useRecipes(): {
  /** Null until read. */
  recipes: Schemas['Recipe'][] | null;
  add: (recipe: Schemas['Recipe']) => void;
  askToDelete: (recipe: Schemas['Recipe'], onDeleted?: () => void) => void;
} {
  const { api, report } = useAppServices();
  const [recipes, setRecipes] = useState<Schemas['Recipe'][] | null>(null);
  useEffect(() => {
    let live = true;
    void load(() => api.GET('/v1/recipes'))
      // One made before the answer came stays.
      .then((answer) => live && answer.state === 'ready' && setRecipes((made) => [...(made ?? []), ...answer.value.filter((one) => made?.some((mine) => mine.id === one.id) !== true)]))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api]);

  const remove = async (recipe: Schemas['Recipe'], onDeleted?: () => void) => {
    try {
      const { response } = await api.DELETE('/v1/recipes/{id}', { params: { path: { id: recipe.id } } });
      // Already gone (deleted on another phone) is what was asked for.
      if (response.ok || response.status === 404) {
        setRecipes((before) => (before ?? []).filter((one) => one.id !== recipe.id));
        onDeleted?.();
        return;
      }
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
    }
    Alert.alert(t('recipes.deleteFailed'));
  };

  return {
    recipes,
    add: (recipe) => setRecipes((before) => [recipe, ...(before ?? []).filter((one) => one.id !== recipe.id)]),
    askToDelete: (recipe, onDeleted) =>
      askFirst({
        title: t('recipes.confirmTitle', { name: recipe.name }),
        body: t('recipes.confirmBody'),
        confirmLabel: t('recipes.confirm'),
        keepLabel: t('recipes.keep'),
        onConfirm: () => void remove(recipe, onDeleted),
      }),
  };
}
