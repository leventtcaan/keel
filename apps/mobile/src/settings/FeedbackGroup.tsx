import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';
import { sharingSwitch } from '@/telemetry/track';

/**
 * Settings › About: "Send feedback" (a page of its own, ADR-230 #5) and the one switch for what the app counts (ADR-230 #7):
 * usage and errors, on our own server, on by default, off empties what waits to be sent. It does not touch the feedback box nor
 * the call's question: those are the person's own act, and the question is not asked while this is off.
 */
export function FeedbackGroup() {
  const telemetry = sharingSwitch();
  const sharing = useSyncExternalStore(telemetry.subscribe, telemetry.current);
  return (
    <ListGroup testID="group-feedback">
      <ListRow icon="bubble.left" label={t('settings.feedback.row')} navigates onPress={() => router.push('/feedback')} />
      <ListRow
        icon="chart.bar"
        label={t('settings.telemetry.label')}
        detail={t('settings.telemetry.hint')}
        switch={{
          value: sharing,
          onValueChange: (on) => void telemetry.set(on).catch(() => undefined),
        }}
      />
    </ListGroup>
  );
}
