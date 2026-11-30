import { StyleSheet, View } from 'react-native';

import { ListGroup, ListRow } from '@/components/ListGroup';
import { t } from '@/copy';
import { dayWords } from '@/subscription/words';
import { useTrialReminder } from '@/subscription/TrialReminderOffer';
import { tokens } from '@/theme/tokens';

type TrialReminder = ReturnType<typeof useTrialReminder>;

/** The row itself, from the offer's state (read once by whichever of the two below draws it). */
function Row({ offered, at, note, busy, ask }: TrialReminder) {
  if (!offered) return null;
  if (at !== null) return <ListRow icon="hourglass" label={t('settings.reminders.trial')} value={dayWords(at)} />;
  return (
    <ListRow
      icon="hourglass"
      label={t('settings.reminders.trialAsk')}
      detail={note === null ? undefined : t(`subscription.reminder.${note}`)}
      disabled={busy}
      navigates
      testID="trial-reminder-row"
      onPress={() => void ask()}
    />
  );
}

/**
 * The free trial's reminder as a row of Settings › Reminders (K-1062; it was under Subscription, so the reminders were in two
 * places). During a trial, "Remind me before the trial ends" (the page names the trial: no "it" with nothing before it, K-1363):
 * iOS is asked on the tap, and once set the row says the day it comes. Not a trial, or too late for one: no row. The state is
 * the paywall offer's own (`useTrialReminder`).
 */
export function TrialReminderRow() {
  return <Row {...useTrialReminder()} />;
}

/**
 * The trial's reminder in a group of its own under the reminders' switch (K-1363): the switch's line ("Turn on for training
 * days…") is about the switch, so it sits under it, not under the trial's row. Nothing at all when there is no row to show.
 */
export function TrialReminderGroup() {
  const state = useTrialReminder();
  if (!state.offered) return null;
  // Its distance from the switch's group comes with it: no trial, no space left at the page's end.
  return (
    <View style={styles.apart}>
      <ListGroup testID="group-trial-reminder">
        <Row {...state} />
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({ apart: { marginTop: tokens.space.lg } });
