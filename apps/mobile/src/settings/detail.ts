import { router } from 'expo-router';

import { t } from '@/copy';

/**
 * The pages one level under Settings (ADR-070 Ek 2 #2: a long explanation, an editor or a consent text goes to a page of its
 * own, never under a row): the profile's six answers (K-1062, the sex ADR-150 #3), the walks (K-1216), the routine, the consents, the Apple Health write
 * switches, the weigh-in import, the rest the timer aims for (K-1214), the data sources and what the coach of an earlier version was given (the AI consent, what it remembers, the conversation; K-1591). One route, `settings-detail`, shows the part named in its `part` parameter; the title of each
 * is the label of the row that opens it.
 */
export const DETAIL_PARTS = {
  goal: 'settings.profile.goal',
  targets: 'dailyTargets.title',
  checkin: 'settings.profile.checkIn',
  height: 'settings.profile.height',
  activity: 'settings.profile.activity',
  walks: 'settings.walks.title',
  born: 'settings.profile.born',
  sex: 'settings.profile.sex',
  routine: 'settings.reminders.routine',
  consent: 'settings.health.consent',
  apple: 'settings.consents.APPLE_HEALTH',
  write: 'settings.healthWrite.title',
  rest: 'settings.rest.title',
  import: 'settings.import.title',
  sources: 'settings.sources.title',
  coach: 'settings.coach.row',
  photos: 'settings.photos.title',
} as const;

export type DetailPart = keyof typeof DETAIL_PARTS;

export const isDetailPart = (value: unknown): value is DetailPart => typeof value === 'string' && Object.hasOwn(DETAIL_PARTS, value);

export const detailTitle = (part: DetailPart): string => t(DETAIL_PARTS[part]);

/** `open`: a row of the page to open at once (K-1412: the calories target, from the number on the Food page and This week). */
export const openDetail = (part: DetailPart, extra?: { open: 'calories' }) =>
  router.push({ pathname: '/settings-detail', params: extra === undefined ? { part } : { part, ...extra } });
