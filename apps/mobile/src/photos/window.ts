/**
 * When the next progress photo is due (K-614, ADR-220, H1 §2.5). The first photo is the starting point: offered from the first
 * day, never put off (ADR-220 #1; H1 asks for a reference shot at the start). After it, every `weeks` weeks — a window, not a
 * fixed day: it opens that many weeks after the last photo and stays open until the next one is taken, so nothing is ever
 * "missed" (U7). `weeks` is the person's choice (photo_interval_choices_weeks), photo_interval_weeks unless they chose.
 */
import { onboardingParams } from '@/onboarding/params';

import { photoParams } from './params';

export type PhotoWindow =
  /** No photo yet: the starting photo is offered now. */
  | { kind: 'start' }
  | { kind: 'next'; opensOn: string }
  | { kind: 'open'; since: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const plusDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** A kept choice as one of the gaps the source allows; anything else (none, an old value) is the default. */
export function photoWeeksOf(chosen: number | null | undefined): number {
  return chosen != null && photoParams.intervalChoices.includes(chosen) ? chosen : onboardingParams.photoIntervalWeeks;
}

/** The day the window after a photo taken on `lastTakenOn` opens. */
export const photoOpensOn = (lastTakenOn: string, weeks: number): string => plusDays(lastTakenOn, 7 * weeks);

export function photoWindow(lastTakenOn: string | null, today: string, weeks: number): PhotoWindow {
  if (lastTakenOn === null) return { kind: 'start' };
  const opensOn = photoOpensOn(lastTakenOn, weeks);
  return today >= opensOn ? { kind: 'open', since: opensOn } : { kind: 'next', opensOn };
}
