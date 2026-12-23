import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { t } from '@/copy';

/** The screens the root layout opens as a sheet (`presentation`); over-sheet.test.tsx holds this list to the layout's. */
export const SHEETS: ReadonlySet<string> = new Set([
  'today-change',
  'add-day',
  'check-in-day',
  'cardio-log',
  'swap',
  'weigh-in',
  'meal',
  'photo-capture',
  'paywall',
  'coach',
]);

/** Whether the screen `key` was opened over a sheet: a sheet is anywhere under it in the stack. */
export function isOverSheet(state: { routes: { key: string; name: string }[] }, key: string): boolean {
  const at = state.routes.findIndex((route) => route.key === key);
  return state.routes.slice(0, Math.max(0, at)).some((route) => SHEETS.has(route.name));
}

/**
 * The way out of a pushed screen opened over a sheet (K-1557: the call and the ledger from the coach). iOS draws such a screen as a
 * sheet of its own, whose header has no system back button, so it has the sheets' "Close" at its top right (ModalClose's word and
 * place); it closes that one screen, back to the one under it. Elsewhere nothing is added: the system back button is there.
 */
export function overSheetHeader(state: { routes: { key: string; name: string }[] }, key: string) {
  if (!isOverSheet(state, key)) return {};
  return { headerRight: () => <Button label={t('modal.close')} variant="text" size="sm" onPress={() => router.back()} /> };
}
