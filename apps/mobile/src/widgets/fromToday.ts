/**
 * Today's read as the widget's snapshot (K-1391): the same parts and the same rules Today's screen uses (the Train tab's day,
 * `todayCardOf`, the week's weigh-ins as the hero reads them), so the widget never says another thing than the app.
 */
import type { TodayData } from '@/today/today';
import { todayCardOf } from '@/today/todayWorkout';
import { todayFor } from '@/train/week';

import { type WidgetSnapshot, widgetSnapshot } from './snapshot';

export function todaySnapshot(data: TodayData): WidgetSnapshot {
  const read = data.cardProgram ?? null;
  const kept = read?.kept === true;
  const now = data.readAt ?? new Date();
  const day = todayFor(read?.program ?? null, kept, now);
  const card = todayCardOf({ program: read?.program ?? null, kept, records: data.records ?? [], now });
  const weighInWeek =
    (data.consistency.state === 'ready' ? data.consistency.value.weighInWeek : undefined) ??
    (data.firstWeeks?.state === 'ready' ? data.firstWeeks.value.weighInWeek : undefined) ??
    null;
  return widgetSnapshot({ day, card, decision: data.decision.state === 'locked' ? { state: 'locked' } : data.decision, weighInWeek, budget: data.budget });
}
