import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ListGroup, ListRow } from '@/components/ListGroup';
import { ProblemText } from '@/components/ProblemText';
import { useCoachOffered } from '@/coach/useCoachOffered';
import { t } from '@/copy';
import { coachSold } from '@/food/aiLogging';
import { useAppServices } from '@/services/ServicesProvider';
import { heldPlanWords, useHeldPlan } from '@/subscription/held';
import { restorePurchases, wait } from '@/subscription/paywall';
import { hasStoreSubscription } from '@/subscription/status';
import { dayWords, trialNext } from '@/subscription/words';
import { load } from '@/today/today';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { Section } from './Section';
import { useAction } from './useAction';

type Subscription = components['schemas']['Subscription'];

/**
 * What a subscription opens, by name (ADR-101 #6, K-1291): ADR-096's map, only what works today. The coach only when the server's
 * model is on (K-1268, as the paywall); a meal from a photo is not listed (its screen is retired, K-1282). Calls also need the health
 * data consent (ADR-074), said under the list.
 */
// The walk map left the product (ADR-254 #1); the call ledger opens each call's outcome past the first (ADR-251, ADR-254 #3).
const OPENS = ['weeklyCall', 'ledger', 'charts', 'photos'] as const;

/** The list under the status: "keeps these open" while access lasts, "opens" without it; the same things either way. */
function Opens({ active }: { active: boolean }) {
  const coach = coachSold(useCoachOffered());
  const title = t(active ? 'settings.subscription.opens.titleActive' : 'settings.subscription.opens.titleNone');
  const keys = coach ? [...OPENS, 'coach' as const] : OPENS;
  return (
    <ListGroup title={title} footer={t('settings.subscription.opens.footer')} testID="group-subscription-opens">
      {keys.map((key) => (
        <ListRow key={key} label={t(`settings.subscription.opens.${key}`)} />
      ))}
    </ListGroup>
  );
}
type Read = { state: 'loading' } | { state: 'ready'; subscription: Subscription } | { state: 'failed' };

/** What the server keeps, in words: none, or the status with the day its access ends (or ended). */
export function stateWords(subscription: Subscription): string {
  if (subscription.status === undefined) return t('settings.subscription.none');
  const date = subscription.accessUntil === undefined ? '' : dayWords(subscription.accessUntil);
  return t(`settings.subscription.status.${subscription.status}`, { date });
}

/**
 * Settings › Subscription (K-702, prototype 5.2, ADR-057 D4; a grouped list, ADR-070 Ek 2 #2). The server's word on the
 * subscription (K-705), said plainly in the first row. Cancelling is two taps: "Cancel or change plan" opens Apple's own page
 * at once — no screen of ours between, no "are you sure", nothing said about what would be lost (U7; ADR-012: cancelling is
 * visible). It leaves the app, so it is a row with no chevron. No pause button: the App Store has no pause (ADR-057). Without
 * a subscription, the way to the plans. Restore always, where the store is in the build, as a text button under the list;
 * nothing is pressed under an account the server did not name. The free trial's reminder is in Settings › Reminders (K-1062).
 * Under it, what the subscription opens, named (ADR-101 #6); nothing is listed while the subscription cannot be read. "Redeem code"
 * opens Apple's offer code sheet (K-1543), subscribed or not, where the store is in the build; it leaves the app, so no chevron.
 */
export function SubscriptionSection() {
  const { api, purchases, report } = useAppServices();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [read, setRead] = useState<Read>({ state: 'loading' });
  const [restoreWaiting, setRestoreWaiting] = useState(false);

  const reading = useCallback(
    () => load(() => api.GET('/v1/subscription')).then((loaded): Read => (loaded.state === 'ready' ? { state: 'ready', subscription: loaded.value } : { state: 'failed' })),
    [api],
  );
  // Read whenever Settings comes into view: the paywall closes over it, so a purchase made there shows here (K-702 review).
  useFocusEffect(
    useCallback(() => {
      let live = true; // an answer after Settings went out of view changes nothing
      void reading().then((now) => {
        if (live) setRead(now);
      });
      return () => {
        live = false;
      };
    }, [reading]),
  );
  const refresh = async () => setRead(await reading());
  // The plan by name and price, from the store (ADR-272); read again with each read of the subscription.
  const held = useHeldPlan(purchases, read.state === 'ready' ? read.subscription : null, report);
  const retry = async () => {
    setRead({ state: 'loading' });
    await refresh();
  };

  const note = (words: string, tone: 'text' | 'muted' = 'muted') => <Text style={[styles.note, { color: color[tone] }]}>{words}</Text>;

  // Reading: a sign that it is. Not read: said, with a way to read again (K-1352), not only on the page's next visit.
  if (read.state === 'loading') {
    return (
      <Section>
        <ActivityIndicator accessible accessibilityLabel={t('settings.subscription.loading')} color={color.muted} style={styles.loading} />
      </Section>
    );
  }
  if (read.state === 'failed') {
    return (
      <Section>
        {note(t('settings.subscription.failed'), 'text')}
        <Button label={t('subscription.tryAgain')} variant="secondary" size="sm" onPress={() => void retry()} />
      </Section>
    );
  }
  const { subscription } = read;
  const manageable = hasStoreSubscription(subscription);

  const manage = () =>
    void run(
      async () => {
        await purchases.identify(subscription.appUserId);
        await purchases.manage();
        await refresh(); // back from Apple's page: a cancellation or a change made there shows here
      },
      {},
      'settings.subscription.manageFailed',
    );
  // An offer code (K-1543): Apple's own sheet at once, as the account the server names; read again after, so a code redeemed
  // there shows here (as from Apple's subscription page).
  const redeem = () =>
    void run(
      async () => {
        await purchases.identify(subscription.appUserId);
        await purchases.redeem?.();
        await refresh();
      },
      {},
      'settings.subscription.redeemFailed',
    );
  const restore = () =>
    void run(
      async () => {
        setRestoreWaiting(false);
        const outcome = await restorePurchases({ api, store: purchases, wait });
        if (outcome === 'active') await refresh();
        else setRestoreWaiting(true);
      },
      {},
      'subscription.restoreFailed',
    );

  // Built before the JSX: a literal inside a JSX child is read as text by the copy guard (copy-literals.test.ts).
  const manageRow =
    manageable && purchases.available ? (
      <ListRow icon="creditcard" label={t('settings.subscription.manage')} accessibilityHint={t('settings.subscription.manageNote')} disabled={busy} onPress={manage} />
    ) : null;
  const redeemRow =
    purchases.available && purchases.redeem !== undefined ? (
      <ListRow icon="ticket" label={t('settings.subscription.redeem')} accessibilityHint={t('settings.subscription.redeemNote')} disabled={busy} onPress={redeem} />
    ) : null;
  const plansRow = manageable ? null : <ListRow icon="sparkles" label={t('subscription.seePlans')} navigates onPress={() => router.push({ pathname: '/paywall', params: { from: 'settings' } })} />;
  // A trial: the day it renews unless cancelled, under its end (ADR-101 Ek 2). No price there: the plan it renews into can differ from the
  // one held (a change waits for the renewal), so the held plan's list price is its own line, never a promise of the next charge (ADR-272).
  const trialFooter = subscription.status === 'TRIAL' && subscription.accessUntil !== undefined ? trialNext(subscription.accessUntil, null) : undefined;
  const planRow = held === null ? null : <ListRow icon="calendar" label={heldPlanWords(held)} testID="subscription-plan" />;
  const restoreButton = purchases.available ? <Button label={t('subscription.restore')} variant="text" size="sm" disabled={busy} onPress={restore} /> : null;
  return (
    // The status and what acts on it, then what the subscription opens, a group apart (K-1363: its title sat 8 pt under the
    // status's line, as if it were that line's next sentence).
    <View style={styles.page}>
      <View style={styles.stack}>
        <ListGroup
          footer={manageable && !purchases.available ? t('settings.subscription.unavailable') : trialFooter}
          testID="group-subscription">
          <ListRow icon="star" label={stateWords(subscription)} />
          {planRow}
          {manageRow}
          {plansRow}
          {redeemRow}
        </ListGroup>
        {restoreButton}
        {restoreWaiting && note(t('subscription.restoreWaiting'), 'text')}
        {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
      </View>
      <Opens active={subscription.active} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: tokens.space.xl },
  stack: { gap: tokens.space.sm },
  loading: { paddingVertical: tokens.space.md },
  note: { fontSize: tokens.type.bodySmall },
});
