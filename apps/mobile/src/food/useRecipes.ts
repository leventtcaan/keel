import { useCallback, useEffect, useRef, useState } from 'react';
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
  recipes: Schemas['Recipe'][];
  /** The whole list was read: only then is a recipe that is not in it known to be gone. */
  read: boolean;
  reload: () => void;
  add: (recipe: Schemas['Recipe']) => void;
  askToDelete: (recipe: Schemas['Recipe'], onDeleted?: () => void) => void;
} {
  const { api, report } = useAppServices();
  const [recipes, setRecipes] = useState<Schemas['Recipe'][]>([]);
  const [read, setRead] = useState(false);
  const live = useRef(true);
  const reload = useCallback(() => {
    void load(() => api.GET('/v1/recipes'))
      .then((answer) => {
        if (!live.current || answer.state !== 'ready') return;
        // One made while the answer was on its way stays.
        setRecipes((shown) => [...shown.filter((mine) => !answer.value.some((one) => one.id === mine.id)), ...answer.value]);
        setRead(true);
      })
      .catch(() => undefined);
  }, [api]);
  useEffect(() => {
    live.current = true;
    reload();
    return () => {
      live.current = false;
    };
  }, [reload]);

  const remove = async (recipe: Schemas['Recipe'], onDeleted?: () => void) => {
    try {
      const { response } = await api.DELETE('/v1/recipes/{id}', { params: { path: { id: recipe.id } } });
      // Already gone (deleted on another phone) is what was asked for.
      if (response.ok || response.status === 404) {
        setRecipes((before) => before.filter((one) => one.id !== recipe.id));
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
    read,
    reload,
    add: (recipe) => setRecipes((before) => [recipe, ...before.filter((one) => one.id !== recipe.id)]),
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
