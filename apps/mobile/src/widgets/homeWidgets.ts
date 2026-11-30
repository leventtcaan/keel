/**
 * The "This week" widget's port (K-1391, ADR-191): Today hands it what it has just read, it writes the widget's timeline into the App
 * Group the widget extension reads (no server, no background fetch). Two entries: now, and the next midnight, when yesterday's training
 * and food give way to "Open for today's plan" (`nextDay`). The same words twice are written once.
 *
 * Like `haptics.ts` and `liveSession.ts`, a port that cannot hurt the screen that calls it: the layout file (which imports the native
 * packages at its top) is read on first use, inside a try, so a build without the module still starts (K-1026), and anything the
 * phone refuses is not the user's problem.
 */
import { t } from '@/copy';
import { palettes } from '@/theme/tokens';
import type { LiveColors } from '@/train/liveSession';

import { hasNativeWidgets } from './nativeWidgets';
import { WIDGET_LINKS, type WidgetSnapshot, emptySnapshot, nextDay } from './snapshot';
import type { TodayWidgetProps } from './todayWidget';

type Widget = typeof import('./todayWidget').todayWidget;

let loaded: Widget | null | undefined;
let written: string | null = null;

function native(): Widget | null {
  if (loaded === undefined) {
    try {
      if (!hasNativeWidgets()) throw new Error('ExpoWidgets is not in this binary');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = (require('./todayWidget') as typeof import('./todayWidget')).todayWidget;
    } catch {
      loaded = null;
    }
  }
  return loaded;
}

const colors = (side: 'light' | 'dark'): LiveColors => {
  const p = palettes[side];
  return { ground: p.background, ink: p.text, muted: p.muted, action: p.accent, progress: p.progress };
};

/** What the layout is given for one snapshot: its lines, the food, and the frame's words and colours. */
export function propsOf(snapshot: WidgetSnapshot): TodayWidgetProps {
  return {
    lines: snapshot.lines,
    food: snapshot.food,
    heading: { train: t('widget.heading.train'), food: t('widget.heading.food'), call: t('widget.heading.call'), weighIns: t('widget.heading.weighIns') },
    links: { today: WIDGET_LINKS.today, call: WIDGET_LINKS.call, weighIn: WIDGET_LINKS.weighIn },
    light: colors('light'),
    dark: colors('dark'),
  };
}

/** The phone's next midnight after `now`, and that day as the API writes a day. */
function midnightAfter(now: Date): { at: Date; day: string } {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { at, day: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` };
}

/** The timeline for a snapshot read at `now`: it, then the next day's from midnight. */
export function timelineOf(snapshot: WidgetSnapshot, now: Date): { date: Date; props: TodayWidgetProps }[] {
  const midnight = midnightAfter(now);
  return [
    { date: now, props: propsOf(snapshot) },
    { date: midnight.at, props: propsOf(nextDay(snapshot, midnight.day)) },
  ];
}

export const homeWidgets = {
  /** Today as just read: written to the widget, unless it already says exactly this. */
  show(snapshot: WidgetSnapshot, now: Date = new Date()): void {
    try {
      const widget = native();
      if (widget === null) return;
      const key = JSON.stringify(snapshot);
      if (key === written) return;
      widget.updateTimeline(timelineOf(snapshot, now));
      written = key;
    } catch {
      written = null; // Nothing written; the next read tries again.
    }
  },
  /** Signed out: the widget says where to start, nothing of the week before. */
  clear(now: Date = new Date()): void {
    const pad = (n: number) => String(n).padStart(2, '0');
    homeWidgets.show(emptySnapshot(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`), now);
  },
};
