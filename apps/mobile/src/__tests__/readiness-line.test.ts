/** Where the next call stands mid-week (K-1453, ADR-252): one line, the engine's own "not yet", never the call. */
import { t } from '@/copy';
import { readinessLine } from '@/today/readiness';
import { weekdayDate } from '@/today/today';
import { callDayName } from '@/today/weighInWeek';

const MONDAY = '2026-12-07';
const day = callDayName(MONDAY);

test('ready: everything the call reads is in', () => {
  expect(readinessLine({ callOn: MONDAY, ready: true })).toBe(t('thisWeek.readiness.ready', { day }));
});

test('observing, the window, the waist and the profile have their own words, with the day the engine names', () => {
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'observing', from: '2026-12-10' })).toBe(
    t('thisWeek.readiness.observing', { day, date: weekdayDate('2026-12-10') }),
  );
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'window_not_full', from: '2026-12-14' })).toBe(
    t('thisWeek.readiness.window', { day, date: weekdayDate('2026-12-14') }),
  );
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'fat_estimate_needed', from: MONDAY })).toBe(t('thisWeek.readiness.waist', { day, date: weekdayDate(MONDAY) }));
});

test('any other not-yet is said by its own title', () => {
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'calorie_change_too_soon', from: MONDAY })).toBe(
    t('thisWeek.readiness.waiting', { day, what: t('decision.no_decision_yet.calorie_change_too_soon.title') }),
  );
});

test('ready but the counter still asks for mornings: no "everything is in" against it', () => {
  expect(readinessLine({ callOn: MONDAY, ready: true }, false)).toBeNull();
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'observing', from: MONDAY }, false)).not.toBeNull();
});

test('weigh-ins short this week is the counter to say; an earlier short week with this one full is said here', () => {
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'data_insufficient', from: '2026-12-14' }, false)).toBeNull();
  expect(readinessLine({ callOn: MONDAY, ready: false, waitingOn: 'data_insufficient', from: '2026-12-14' }, true)).toBe(
    t('thisWeek.readiness.weeks', { day, date: weekdayDate('2026-12-14') }),
  );
});

test('no readiness is no line', () => {
  expect(readinessLine(undefined)).toBeNull();
});
