import type { ReactNode } from 'react';

import { ListGroup } from '@/components/ListGroup';
import { GuideRow } from '@/guide/GuideGroup';

import { AccountSection } from './AccountSection';
import { AppearanceSection } from './AppearanceSection';
import { CoachSettings } from './CoachSettings';
import { DataSourcesGroup } from './DataSources';
import { FeedbackGroup } from './FeedbackGroup';
import { HealthGroup } from './HealthGroup';
import { LanguageSection } from './LanguageSection';
import { LegalGroup } from './LegalGroup';
import { RateRow } from './RateGroup';
import { RemindersSection } from './RemindersSection';
import type { SectionId } from './sections';
import { SubscriptionSection } from './SubscriptionSection';
import { UnitsSection } from './UnitsSection';
import { WeekSection } from './WeekSection';
import { YouSection } from './YouSection';

/**
 * What each chapter of Settings holds (K-1257, ADR-094 Ek 9): the groups Settings had, each on the page of its chapter, none
 * dropped. The coach's chapter is the coach's settings themselves (ADR-092); the account's actions sit under the page's own title.
 * The health rows follow the health data consent (`granted`) as they did.
 */
export function SettingsSection({ section, granted }: { section: SectionId; granted: boolean | null }): ReactNode {
  switch (section) {
    case 'week':
      return <WeekSection />;
    case 'you':
      return <YouSection />;
    case 'reminders':
      return <RemindersSection />;
    case 'health':
      return <HealthGroup granted={granted} />;
    case 'coach':
      return <CoachSettings />;
    case 'subscription':
      return <SubscriptionSection />;
    case 'app':
      return (
        <>
          <AppearanceSection />
          <LanguageSection />
          <UnitsSection />
        </>
      );
    case 'about':
      return (
        <>
          {/* How it works and Rate the app: one group, not two lone rows a page's gap apart (K-1363). */}
          <ListGroup testID="group-about">
            <GuideRow />
            <RateRow />
          </ListGroup>
          <FeedbackGroup />
          <DataSourcesGroup />
          <LegalGroup />
        </>
      );
    case 'account':
      return <AccountSection />;
  }
}
