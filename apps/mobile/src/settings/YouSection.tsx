import { router } from 'expo-router';
import { useCallback } from 'react';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { load } from '@/today/today';
import { useReadOnFocus } from '@/today/useReadOnFocus';
import { formatHeight } from '@/units/units';

import { DecisionReads } from './DecisionReads';
import { openDetail } from './detail';
import { FinishProfileRow } from './FinishProfileRow';
import { activityName, goalName, sexName } from './profileWords';

/**
 * Settings › You (K-1257, ADR-094 Ek 9; the answers of K-1062's About you). At the top, what the weekly call reads of what
 * onboarding asked: the goal (the first plan's phase), the height, the day's activity, the year of birth and the sex (the resting
 * energy and the age; the sex since ADR-150 #3). Each row says the answer and opens a page of buttons (a choice, or a wheel) with one Save, never a form. The foods
 * you avoid were here until they went (ADR-130). Read whenever the page comes into view, so a change made on a page shows on
 * return. The check-in day is in Your week.
 */
export function YouSection({ granted }: { granted: boolean | null }) {
  const { api } = useAppServices();
  const system = useUnits();
  const read = useCallback(() => load(() => api.GET('/v1/profile')), [api]);
  const { data } = useReadOnFocus(read);
  const profile = data?.state === 'ready' ? data.value : undefined;
  // No whole profile (404): onboarding went on without the health data consent. With it given since, the questions are asked from one
  // row (K-1591); without it nothing about the body is asked, and there is nothing to show.
  const unasked = data?.state === 'none';
  const unread = data !== null && data !== undefined && data.state !== 'ready' ? <ListRow label={t('settings.profile.unread')} /> : null;
  const finish = granted === true ? <FinishProfileRow /> : null;
  const answers = unasked ? (
    finish
  ) : (
    <DecisionReads>
      <ListRow label={t('settings.profile.goal')} value={profile ? goalName(profile.goal) : ''} navigates onPress={() => openDetail('goal')} />
      <ListRow label={t('settings.profile.height')} value={profile ? formatHeight(profile.heightCm, system) : ''} navigates onPress={() => openDetail('height')} />
      <ListRow label={t('settings.profile.activity')} value={profile ? activityName(profile.activityLevel) : ''} navigates onPress={() => openDetail('activity')} />
      <ListRow label={t('settings.profile.born')} value={profile ? String(profile.birthYear) : ''} navigates onPress={() => openDetail('born')} />
      <ListRow label={t('settings.profile.sex')} value={profile ? sexName(profile.sex) : ''} navigates onPress={() => openDetail('sex')} />
      {unread}
    </DecisionReads>
  );
  return (
    <>
      {answers}
      {/* The daily targets the user may set their own of (ADR-110 #2): outside what the call reads, as protein and steps are not its inputs. */}
      {/* One group (K-1363): two loose rows took the page's gap between them, as if each were a group of its own. */}
      <ListGroup testID="group-you-more">
        <ListRow label={t('dailyTargets.title')} navigates onPress={() => openDetail('targets')} />
        {/* Every weigh-in, the first one too, put right or deleted (ADR-150 #4). */}
        <ListRow label={t('weighIns.title')} navigates onPress={() => router.push('/weigh-ins')} />
      </ListGroup>
    </>
  );
}
