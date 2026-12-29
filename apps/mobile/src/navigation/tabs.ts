/**
 * The main tabs, in order (ADR-286: Today, Workout, Food, Progress; the app opens on Today). `name` is the route file in
 * app/(tabs)/, `titleKey` the en.json key, `icon` the SF Symbol for the unselected and selected tab. The "+" beside them
 * (ADD) is no tab: it opens the add sheet (ADR-286, in place of ADR-098 #2).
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
 * The "+" beside the tabs (ADR-286, ADR-288): the system's own separate circle on iOS 26 (the search role), the last item of the bar before
 * it. It is never selected; `name` is a route file only because the bar asks for one.
 */
export const ADD = { name: 'add', titleKey: 'tabs.add', icon: 'plus' } as const;

/**
 * Screens taken off the surface (ADR-069 #3) and deleted (K-1277, ADR-098): no file, no route, so a link to one opens This week.
 * The call ledger came back as its own screen (K-1452, ADR-251), so it is not among them; the walk map left (ADR-254 Ek 1). The names stay as the record the paywall's words and the AI check read (the meal photo among them: with the AI off, no dead end, K-909). The coach is gone (ADR-286 #4), and the share screen: its cards stand on a workout's end (ADR-288). Order as in the root layout. `subscribe` (the K-706 gate) went with ADR-091 #1. `food` is a tab since ADR-098 (it was a page, ADR-086).
 */
export const RETIRED = ['meal-photo', 'recipes', 'recipe', 'why', 'scoff', 'projection', 'what-if', 'workout-summary', 'subscribe', 'walk-map', 'coach', 'share'] as const;
