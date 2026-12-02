/**
 * The main tabs, in order (ADR-098 #1: This week, Train, Food, Progress; the app opens on This week). `name` is the route file in
 * app/(tabs)/, `titleKey` the en.json key, `icon` the SF Symbol for the unselected and selected tab. There is no "+": every
 * action has its own door on a tab (ADR-098 #2).
 */
import type { SFSymbolIcon } from 'expo-router/unstable-native-tabs';

/** An SF Symbol name, as the native tabs type it (kept from expo-router, not a transitive package). */
type SFSymbol = Extract<NonNullable<SFSymbolIcon['sf']>, string>;

export type TabRoute = {
  name: 'index' | 'train' | 'food' | 'progress';
  titleKey: string;
  icon: { default: SFSymbol; selected: SFSymbol };
};

export const TABS: readonly TabRoute[] = [
  { name: 'index', titleKey: 'tabs.today', icon: { default: 'calendar', selected: 'calendar' } },
  { name: 'train', titleKey: 'tabs.train', icon: { default: 'dumbbell', selected: 'dumbbell.fill' } },
  { name: 'food', titleKey: 'tabs.food', icon: { default: 'fork.knife', selected: 'fork.knife' } },
  {
    name: 'progress',
    titleKey: 'tabs.progress',
    icon: { default: 'chart.line.uptrend.xyaxis', selected: 'chart.line.uptrend.xyaxis' },
  },
];

/**
 * Screens taken off the surface (ADR-069 #3) and deleted (K-1277, ADR-098): no file, no route, so a link to one opens This week.
 * The call ledger came back as its own screen (K-1452, ADR-251), so it is not among them; the walk map left (ADR-254 Ek 1). The names stay as the record the paywall's words and the AI check read (the meal photo among them: with the AI off, no dead end, K-909). The coach is back (ADR-092), opened from a call's starter questions. Order as in the root layout. `subscribe` (the K-706 gate) went with ADR-091 #1. `food` is a tab since ADR-098 (it was a page, ADR-086).
 */
export const RETIRED = ['meal-photo', 'recipes', 'recipe', 'why', 'scoff', 'projection', 'what-if', 'workout-summary', 'subscribe', 'walk-map'] as const;
