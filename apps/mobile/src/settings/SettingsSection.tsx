import type { ReactNode } from 'react';


import { AccountSection } from './AccountSection';
import { AdChoicesRow } from './AdChoicesRow';
import { AppearanceSection } from './AppearanceSection';
import { DataSourcesGroup } from './DataSources';
import { FeedbackGroup } from './FeedbackGroup';
import { HealthGroup } from './HealthGroup';
import { LanguageSection } from './LanguageSection';
import { LegalGroup } from './LegalGroup';
import { RateGroup } from './RateGroup';
import { RemindersSection } from './RemindersSection';
import type { SectionId } from './sections';
import { SubscriptionSection } from './SubscriptionSection';
import { UnitsSection } from './UnitsSection';
import { WeekSection } from './WeekSection';
import { YouSection } from './YouSection';

/**
 * What each chapter of Settings holds (K-1257, ADR-094 Ek 9): the groups Settings had, each on the page of its chapter, none
 * dropped. The account's actions sit under the page's own title.
 * The health rows follow the health data consent (`granted`) as they did.
 */
export function SettingsSection({ section, granted }: { section: SectionId; granted: boolean | null }): ReactNode {
  switch (section) {
    case 'week':
      return <WeekSection />;
    case 'you':
      return <YouSection granted={granted} />;
    case 'reminders':
      return <RemindersSection />;
    case 'health':
      return <HealthGroup granted={granted} />;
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
          <RateGroup />
          <FeedbackGroup />
          <DataSourcesGroup />
          <LegalGroup />
          <AdChoicesRow />
        </>
      );
    case 'account':
      return <AccountSection />;
  }
}
