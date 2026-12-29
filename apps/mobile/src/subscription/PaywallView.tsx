import { router } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { Panel } from '@/components/Panel';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { coachSold, readCoachOffered } from '@/food/aiLogging';
import { useAppServices } from '@/services/ServicesProvider';
import { stateWords } from '@/settings/SubscriptionSection';
import { hasStoreSubscription } from '@/subscription/status';
import { AccountButton, AccountSheet } from '@/subscription/AccountSheet';
import { BrandMark } from '@/subscription/BrandMark';
import { ExampleCard } from '@/subscription/ExampleCard';
import { type ReadyCall, ReadyCallHero, WeightExample, callOpened, loadReadyCall } from '@/subscription/PaywallHero';
import { YourPlanCard } from '@/subscription/YourPlanCard';
import { configuredLegalLinks } from '@/subscription/links';
import { OfferClose, OfferEnds, OfferFree, OfferLater, OfferPro, offerOn } from '@/subscription/OfferParts';
import { type Opened, confirmActive, openPaywall, restorePurchases, subscribe, wait } from '@/subscription/paywall';
import { subscriptionParams } from '@/subscription/params';
import { PlanOption, TimelineCard, type ValueRow, Values } from '@/subscription/PaywallParts';
import type { PlanPreview } from '@/subscription/planPreview';
import { savingPercent } from '@/subscription/saving';
import type { Plan } from '@/subscription/store';
import { TrialReminderOffer } from '@/subscription/TrialReminderOffer';
import { heldPlanWords, useHeldPlan } from '@/subscription/held';
import { paywallTimeline, paywallWords, planWords, subscribedLine, trialEnds, trialLine, trialNext } from '@/subscription/words';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load, localDay, weekdayDate } from '@/today/today';

/** A line above the button: what came of the last thing tried. */
type Note = 'pending' | 'purchaseFailed' | 'restoreWaiting' | 'restoreFailed';
type Step =
  | { at: 'loading' }
  | { at: 'closed'; why: Exclude<Opened['state'], 'plans' | 'subscribed'> }
  | { at: 'plans'; plans: Plan[]; chosen: string; busy: 'buying' | 'restoring' | null; note: Note | null }
  /** Seen by the server; with the plan when it was bought on this screen (its price is the store's, ADR-101 Ek 2). */
  | { at: 'active'; subscription?: components['schemas']['Subscription']; plan?: Plan }
  /** Bought; the server has not seen it yet (ADR-057 D2). */
  | { at: 'waiting'; looking: boolean };

/** Whether opening again found the subscription as it was: the same status and the same end. */
function sameAs(step: Step, before: components['schemas']['Subscription']): boolean {
  return step.at === 'active' && step.subscription?.status === before.status && step.subscription?.accessUntil === before.accessUntil;
}

/** The screen's step for what opening found. */
function stepOf(opened: Opened): Step {
  if (opened.state === 'plans') return { at: 'plans', plans: opened.plans, chosen: opened.plans[0].id, busy: null, note: null };
  return opened.state === 'subscribed' ? { at: 'active', subscription: opened.subscription } : { at: 'closed', why: opened.state };
}

type Props = {
  /**
   * The gate after onboarding (K-706, ADR-058 › 107): no way to close it, and the account behind a button instead (App Review
   * 5.1.1(v)); once the server sees the subscription, "Continue" calls `onActive` and the gate asks again (the tabs open) — on a
   * tap, never by itself, so the moment is said first.
   */
  required?: boolean;
  onActive?: () => void;
  /** The plan just shown at the end of onboarding (#ob-plan): what its program has (the values), and whether it has calls (K-967). */
  preview?: PlanPreview | null;
  /** The week of the person's locked call, when its "See plans" opened the paywall (ADR-094 Ek 8 #2): the hero is theirs. */
  lockedWeek?: string | null;
  /** The one offer after the plan (K-1588, ADR-286 #2): a way out from the first moment, what stays free, and no plans, no offer. */
  offer?: { onShown: () => void; onClose: () => void } | null;
};

/**
 * The paywall (K-702, K-1033, K-1253; ADR-057, ADR-072 #7 and Ek 3, ADR-094 Ek 8): the page is the paper, no band and no card.
 * The hero first — the plan just shown, or the person's own call waiting locked with their weight, or an example told in
 * weight, marked as one; then what happens when, under the screen's heading (today, the first call, the reminder, the charge)
 * for the chosen plan, the trial as long as the store's offer; then the store's plans side by side, annual chosen first, each
 * with the store's price (K2) and, when it is real, the saving; the benefits; the chosen plan's terms in full, the trial only
 * for someone who can have it (Apple 3.1.2). The button, the price in a line and Restore, Terms, Privacy stay at the bottom.
 * Bought, the server is asked until it sees it (D2): subscribed, or "it can take a minute" with a way to look again — never a
 * second purchase. Opened only when the user asks (D5): from a feature that needs it, or Settings. When the store cannot show
 * the plans, Restore (where the store is in the build) and Terms and Privacy are still at the bottom (App Review 3.1.1, K-1352).
 * At iOS's larger text sizes the two plans stand one under the other, so the store's price is never cut.
 */
export function Paywall({ required = false, onActive, preview = null, lockedWeek = null, offer = null }: Props) {
  const { api, purchases, report, reviewPrompt } = useAppServices();
  const { color } = useTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const [step, setStep] = useState<Step>({ at: 'loading' });
  // Apple's page for the subscription would not open (ADR-272 #5): said under the link, as Settings says it.
  const [manageFailed, setManageFailed] = useState(false);
  const held = useHeldPlan(purchases, step.at === 'active' ? (step.subscription ?? null) : null, report);
  const [account, setAccount] = useState(false);
  // How tall the sticky bottom is: the page ends with that much room, so the last plan and the terms are never behind it.
  const [dockHeight, setDockHeight] = useState(0);
  const [links] = useState(configuredLegalLinks);
  // One purchase or restore at a time: a second tap while Apple's sheet is up does nothing (a ref both taps share).
  const running = useRef(false);
  // A restore tried while the plans could not be shown: whether it is on its way, and what came of it.
  const [closedRestore, setClosedRestore] = useState<{ busy: boolean; note: Note | null }>({ busy: false, note: null });
  const stacked = useWindowDimensions().fontScale >= tokens.stackFromScale;

  // Opened from the person's locked call (ADR-094 Ek 8 #2): their call once the server confirms it waits for that week, with
  // their weight. While it is asked there is no hero (no example that turns into their call); not confirmed is the example.
  // The answer is kept with the week it is for, so a week that changed is asked again, never shown with the old answer.
  const [answer, setAnswer] = useState<{ week: string; found: ReadyCall | null } | null>(null);
  useEffect(() => {
    if (lockedWeek === null) return;
    let live = true;
    void loadReadyCall(api, lockedWeek, localDay(new Date()))
      .catch(() => null)
      .then((found) => {
        if (live) setAnswer({ week: lockedWeek, found });
      });
    return () => {
      live = false;
    };
  }, [api, lockedWeek]);
  const ready: ReadyCall | null | 'asking' = lockedWeek === null ? null : answer?.week === lockedWeek ? answer.found : 'asking';
  const readyCall = ready === null || ready === 'asking' ? null : ready;

  // Subscribed with the person's call behind it (ADR-091 Ek 7 #4): the call is read once more, and said open only when the
  // server returns it unlocked; kept with the call it is for.
  const [opened, setOpened] = useState<string | null>(null);
  const active = step.at === 'active';
  const openingCall = active ? (readyCall?.id ?? null) : null;
  useEffect(() => {
    if (openingCall === null) return;
    let live = true;
    void callOpened(api, openingCall)
      .catch(() => false)
      .then((open) => {
        if (live && open) setOpened(openingCall);
      });
    return () => {
      live = false;
    };
  }, [api, openingCall]);

  // The coach is named only while the server's model is on (K-1268): off until it answers, never as a promise.
  const [coachOffered, setCoachOffered] = useState(false);
  useEffect(() => {
    let live = true;
    void readCoachOffered(api)
      .catch(() => false)
      .then((offered) => {
        if (live) setCoachOffered(offered);
      });
    return () => {
      live = false;
    };
  }, [api]);

  // A day the plans were on screen asks for no rating (K-1254, ADR-095): money and a rating prompt never meet.
  useEffect(() => {
    void reviewPrompt.notePaywall().catch(() => undefined);
  }, [reviewPrompt]);

  const opening = useCallback(() => openPaywall({ api, store: purchases, report, links }).then(stepOf), [api, purchases, report, links]);
  useEffect(() => {
    let live = true; // an answer after the screen closed changes nothing
    void opening().then((opened) => {
      if (!live) return;
      if (offer === null) return setStep(opened);
      // Nothing to offer (no plans, no connection, subscribed already): not a page that says so, straight on.
      if (opened.at !== 'plans') {
        // Nobody sees this page, so what stopped it is said to the developer; being subscribed is no fault.
        if (opened.at === 'closed') report({ name: `OfferSkipped_${opened.why}` });
        return offer.onClose();
      }
      offer.onShown();
      setStep(opened);
    });
    return () => {
      live = false;
    };
    // The offer's answers are asked once, as it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening]);
  const open = async () => {
    setStep({ at: 'loading' });
    setStep(await opening());
  };
  // Seen by the server: read once more for what it now keeps (a trial and its end, ADR-101 Ek 2); not read, the line it always had.
  const activate = async (plan?: Plan) => {
    const read = await load(() => api.GET('/v1/subscription'));
    setStep({ at: 'active', ...(read.state === 'ready' ? { subscription: read.value } : {}), ...(plan === undefined ? {} : { plan }) });
  };

  const busy = (on: 'buying' | 'restoring' | null, note: Note | null = null) =>
    setStep((now) => (now.at === 'plans' ? { ...now, busy: on, note } : now));

  const buy = async (planId: string) => {
    if (running.current) return;
    running.current = true;
    busy('buying');
    // Counted by its period alone (ADR-230 #3): never a price, never what the store said.
    const period = step.at === 'plans' ? step.plans.find((plan) => plan.id === planId)?.period : undefined;
    const plan = period === undefined ? {} : { plan: period === 'annual' ? ('YEARLY' as const) : ('MONTHLY' as const) };
    track('PURCHASE_STARTED', plan);
    try {
      const outcome = await subscribe({ api, store: purchases, wait }, planId);
      if (outcome !== 'pending') track('PURCHASE_FINISHED', { ...plan, outcome: outcome === 'cancelled' ? 'CANCELLED' : 'SUCCESS' });
      if (outcome === 'active') await activate(step.at === 'plans' ? step.plans.find((plan) => plan.id === planId) : undefined);
      else if (outcome === 'waiting') setStep({ at: 'waiting', looking: false });
      else busy(null, outcome === 'pending' ? 'pending' : null);
    } catch (error) {
      report({ name: nameOf(error) });
      track('PURCHASE_FINISHED', { ...plan, outcome: nameOf(error) === 'NoConnection' ? 'OFFLINE' : 'FAILED' });
      busy(null, 'purchaseFailed');
    } finally {
      running.current = false;
    }
  };

  const restore = async () => {
    if (running.current) return;
    running.current = true;
    busy('restoring');
    try {
      if ((await restorePurchases({ api, store: purchases, wait })) === 'active') {
        track('PURCHASE_RESTORED');
        await activate();
      } else busy(null, 'restoreWaiting');
    } catch (error) {
      report({ name: nameOf(error) });
      busy(null, 'restoreFailed');
    } finally {
      running.current = false;
    }
  };

  // The same restore when the plans could not be shown: what was bought before is still the person's (App Review 3.1.1).
  const restoreClosed = async () => {
    if (running.current) return;
    running.current = true;
    setClosedRestore({ busy: true, note: null });
    try {
      if ((await restorePurchases({ api, store: purchases, wait })) === 'active') {
        track('PURCHASE_RESTORED');
        await activate();
      } else setClosedRestore({ busy: false, note: 'restoreWaiting' });
    } catch (error) {
      report({ name: nameOf(error) });
      setClosedRestore({ busy: false, note: 'restoreFailed' });
    } finally {
      running.current = false;
    }
  };
  const legal = links.map((link) => (
    <QuietLink key={link.key} label={t(link.key)} onPress={() => void Linking.openURL(link.url).catch((error: unknown) => report({ name: nameOf(error) }))} />
  ));
  const dockStyle = [styles.dock, { backgroundColor: color.background, borderTopColor: color.line, paddingBottom: Math.max(insets?.bottom ?? 0, tokens.space.sm) }];

  const lookAgain = async () => {
    setStep({ at: 'waiting', looking: true });
    if (await confirmActive(api, wait)) await activate();
    else setStep({ at: 'waiting', looking: false });
  };

  const text = (words: string, tone: 'text' | 'textSecondary' | 'muted' = 'text') => (
    <Text style={[styles.text, { color: color[tone] }]}>{words}</Text>
  );
  // The gate has no way out but the plans and, behind a button, the account: ADR-058 › 107, App Review 5.1.1(v).
  const corner = offer !== null ? (
    <OfferClose onPress={offer.onClose} />
  ) : required ? (
    <AccountButton onPress={() => setAccount(true)} />
  ) : (
    <Button label={t('subscription.close')} variant="text" size="sm" onPress={() => router.back()} />
  );

  let hero: React.ReactNode = null;
  let body: React.ReactNode;
  let dock: React.ReactNode = null;
  if (step.at === 'loading') {
    body = text(t('subscription.loading'), 'muted');
  } else if (step.at === 'closed') {
    // Not in the build (or not set up in it) cannot change by trying again; no connection and a store that failed can.
    const retryable = step.why === 'offline' || step.why === 'failed';
    const tryAgain = <Button label={t('subscription.tryAgain')} variant="secondary" onPress={() => void open()} />;
    body = (
      <Panel>
        {text(t(`subscription.${step.why}`))}
        {retryable && tryAgain}
      </Panel>
    );
    // A store in the build can still restore; the terms and the privacy policy are always a tap away.
    const restoreLink = purchases.available ? <QuietLink label={t('subscription.restore')} disabled={closedRestore.busy} onPress={() => void restoreClosed()} /> : null;
    dock = (
      <View testID="paywall-dock" onLayout={(event) => setDockHeight(event.nativeEvent.layout.height)} style={dockStyle}>
        {closedRestore.note !== null && text(t(`subscription.${closedRestore.note}`))}
        {closedRestore.busy && text(t('subscription.restoring'), 'muted')}
        <View style={styles.links}>
          {restoreLink}
          {legal}
        </View>
      </View>
    );
  } else if (step.at === 'active') {
    const onward = required || offer !== null ? <Button label={t('subscription.continue')} onPress={() => (offer === null ? onActive?.() : offer.onClose())} /> : null;
    const callIsOpen = readyCall !== null && opened === readyCall.id;
    // A free trial, with its end: said as one (ADR-101 Ek 2), not as a subscription.
    const trial = step.subscription?.status === 'TRIAL' && step.subscription.accessUntil !== undefined ? step.subscription.accessUntil : null;
    // Subscribed, the sheet still has a way to act (ADR-260 #5): cancel or change the plan on the App Store, as Settings › Subscription.
    const kept = step.subscription;
    // Back from Apple's page the subscription is read again (a cancellation or a change made there shows here, as in Settings);
    // a page that would not open is said (ADR-272 #5).
    const manage = async (subscription: components['schemas']['Subscription']) => {
      setManageFailed(false);
      try {
        await purchases.identify(subscription.appUserId);
        await purchases.manage();
      } catch (error) {
        report({ name: nameOf(error) });
        setManageFailed(true);
        return;
      }
      // The store's notice can reach the server a while after the change (ADR-057 D2): looked at a few times, the interval apart, until
      // what the server keeps differs from what was on the sheet; then, or after the last look, the sheet shows what it keeps.
      let now = await opening();
      for (let look = 1; look < subscriptionParams.confirmAttempts && sameAs(now, subscription); look++) {
        await wait(subscriptionParams.confirmIntervalMs);
        now = await opening();
      }
      setStep(now);
    };
    const manageLink =
      kept !== undefined && hasStoreSubscription(kept) && purchases.available ? (
        <QuietLink label={t('settings.subscription.manage')} onPress={() => void manage(kept)} />
      ) : null;
    const manageNote = manageFailed ? text(t('settings.subscription.manageFailed')) : null;
    // The plan by name and price, from the store (ADR-272): the one bought here, else the one the store says this Apple ID holds.
    const plan = step.plan ?? held;
    // The trial's next charge: only the plan bought on this screen says it (ADR-101 Ek 2); a held plan may not be what renews (ADR-272).
    const trialPlan = step.plan ?? null;
    const planLine = plan === null || trial !== null ? null : text(heldPlanWords(plan), 'textSecondary');
    body = (
      <View style={styles.part}>
        <ScreenTitle>{t(trial === null ? 'subscription.activeTitle' : 'subscription.trialTitle')}</ScreenTitle>
        {/* The state's facts in one card: what is open, the plan, the day it renews or ends (what the server says, as Settings says it). */}
        <Panel>
          {text(offer !== null ? offerOn() : trial === null ? subscribedLine(coachOffered) : trialLine(coachOffered, trial))}
          {callIsOpen && text(t('subscription.callOpen', { date: weekdayDate(readyCall.weekOf) }))}
          {trial !== null
            ? text(trialNext(trial, trialPlan), 'textSecondary')
            : step.subscription?.status !== undefined && text(stateWords(step.subscription), 'textSecondary')}
          {planLine}
        </Panel>
        {callIsOpen && <Button label={t('subscription.seeCall')} onPress={() => router.back()} />}
        <TrialReminderOffer />
        {manageLink}
        {manageNote}
        {onward}
      </View>
    );
  } else if (step.at === 'waiting') {
    const look = <Button label={t('subscription.lookAgain')} variant="secondary" onPress={() => void lookAgain()} />;
    body = (
      <View style={styles.part}>
        {text(t('subscription.waiting'))}
        {step.looking ? text(t('subscription.confirming'), 'muted') : look}
      </View>
    );
  } else {
    const today = localDay(new Date());
    const chosen = step.plans.find((plan) => plan.id === step.chosen) ?? step.plans[0];
    const words = paywallWords(chosen, today);
    const saving = savingPercent(step.plans);
    const buying = step.busy === 'buying';
    // What the store is doing while the button waits: a purchase, or a restore (O45).
    const progress = buying ? text(t('subscription.buying'), 'muted') : step.busy === 'restoring' ? text(t('subscription.restoring'), 'muted') : null;
    // The person's locked call, once the server confirms it, comes before the plan just shown (ADR-091 Ek 7 #1).
    const plan = readyCall === null ? preview : null;
    const timeline = paywallTimeline(chosen, { today, firstCall: plan?.firstCall ?? null, callOpens: readyCall !== null });
    // Without the health data consent there are no calls (ADR-074): the example is a set's target, and another value takes the call's place.
    const calls = plan === null || plan.firstCall !== null;
    // The hero (ADR-094 Ek 8 #2, ADR-091 Ek 7 #1): the person's own call waiting locked, once the server confirms it, with their
    // weight (nothing while it is asked); else, on the day onboarding ended and with calls, the plan they just saw, tagged Yours
    // (K-1058); else an example told in weight. Without calls, the set's example.
    if (offer !== null) {
      hero = (
        <>
          <OfferFree />
          <OfferPro />
        </>
      );
    }
    else if (readyCall !== null) hero = <ReadyCallHero ready={readyCall} />;
    else if (ready === 'asking') hero = null;
    else if (plan !== null && plan.firstCall !== null) hero = <YourPlanCard preview={{ ...plan, firstCall: plan.firstCall }} />;
    else hero = calls ? <WeightExample /> : <ExampleCard />;
    // Concrete lines (ADR-094 Ek 8 #5). With calls: the call every week after the first, on the profile's own day (met later,
    // with no plan just shown, without a day), and the coach once the server's model is on (aiLogging.ts › coachSold, K-1268; never as a promise) or the cardio and
    // food that adjust. Without calls (no health data consent): the program, the weights, and the cardio only when the program
    // sets some. Logging, programs and weights are free, so they are not sold here (ADR-091 #1).
    let values: ValueRow[];
    if (plan !== null && plan.firstCall === null) {
      const program: ValueRow = { words: t(plan.own ? 'subscription.values.own' : 'subscription.values.built') };
      const other: ValueRow = { words: t(plan.hasCardio ? 'subscription.values.cardio' : 'subscription.values.swap') };
      // The long trends are the subscription's without calls too (ADR-254 #3): the strength past 3 months (a year of weight is free).
      values = [program, { words: t('subscription.values.after') }, other, { words: t('subscription.values.trends') }];
    } else {
      const call = plan === null ? t('subscription.values.weeklyCall') : t('subscription.values.call', { day: t(`onboarding.schedule.dayName.${plan.checkInDay}`) });
      // Each week's call, the call ledger and the long trends (ADR-254 #3); the coach only once the server's model is on.
      values = [{ words: call }, { words: t('subscription.values.ledger') }, { words: t('subscription.values.trends') }];
      if (coachSold(coachOffered)) values.push({ words: t('subscription.values.coach') });
    }
    const later = offer === null ? null : <OfferLater disabled={step.busy !== null} onPress={offer.onClose} />;
    const dates = <TimelineCard rows={timeline} title={words.title} lead={words.lead} accent={words.accent} />;
    // With large text they end the page: kept at the bottom, they and the buttons took most of a small phone (K-1589).
    const quietLinks = (
      <View style={styles.links}>
        <QuietLink label={t('subscription.restore')} disabled={step.busy !== null} onPress={() => void restore()} />
        {legal}
      </View>
    );
    const choose = (id: string) => setStep((now) => (now.at === 'plans' && now.busy === null ? { ...now, chosen: id, note: null } : now));
    body = (
      <View style={styles.part}>
        {/* What happens when, under the screen's heading, before the prices (ADR-094 Ek 8 #3; arastirma M2 › K3). The offer has the
            free and the paid list there, so its dates come after the prices, which stay whole in the first view. */}
        {offer === null && dates}
        <View testID="paywall-plans" accessibilityRole="radiogroup" style={[styles.plans, stacked && styles.plansStacked]}>
          {step.plans.map((plan) => (
            <PlanOption key={plan.id} line={planWords(plan, saving)} price={plan.price} selected={plan.id === chosen.id} disabled={step.busy !== null} onPress={() => choose(plan.id)} />
          ))}
        </View>
        {offer === null ? <Values rows={values} /> : <OfferEnds ends={trialEnds(chosen, today)} />}
        {offer !== null && dates}
        {/* The full terms (Apple 3.1.2): the line at the bottom says them in short. */}
        <View style={styles.terms}>{words.terms.map((line) => <Text key={line} style={[styles.fine, { color: color.muted }]}>{line}</Text>)}</View>
        {stacked && quietLinks}
      </View>
    );
    dock = (
      <View testID="paywall-dock" onLayout={(event) => setDockHeight(event.nativeEvent.layout.height)} style={dockStyle}>
        {step.note !== null && text(t(`subscription.${step.note}`))}
        {progress ?? <Button label={words.action} disabled={step.busy !== null} onPress={() => void buy(chosen.id)} />}
        {/* The billed amount is as prominent as the trial claim (Apple 3.1.2): bold, in the text colour, not the muted one. */}
        <Text accessibilityLabel={words.dock.label} style={[styles.line, { color: color.muted }]}>
          {words.dock.strong !== null && <Text style={[styles.bold, { color: color.text }]}>{words.dock.strong}</Text>}
          {words.dock.strong !== null && ' '}
          {words.dock.lead !== null && `${words.dock.lead} `}
          <Text style={[styles.bold, { color: color.text }]}>{words.dock.price}</Text>
          {words.dock.tail}
        </Text>
        {later}
        {!stacked && quietLinks}
      </View>
    );
  }

  const statusBand = required || offer !== null ? <View testID="status-bar-band" style={{ height: insets?.top ?? 0, backgroundColor: color.background }} /> : null;
  return (
    <View testID="paywall" style={[styles.safe, { backgroundColor: color.background }]}>
      {/* The status bar's own place, outside the scroll (ADR-087 #2), only where the page fills the screen (the gate): scrolled,
          the page stops under the clock instead of passing under it. A sheet starts below the clock already, so it has none
          (ADR-094 Ek 8 #1). The paper's colour: no band, no card (ADR-094 §1). */}
      {statusBand}
      <ScrollView testID="paywall-scroll" contentContainerStyle={[styles.scroll, dockHeight > 0 && { paddingBottom: dockHeight }]}>
        <View style={styles.top}>
          <View style={[styles.head, offer !== null && styles.headOffer]}>
            {offer !== null && corner}
            <View style={styles.brand}>
              {offer === null && <BrandMark />}
              <Text style={[styles.brandName, { color: color.text }]}>{t('app.name')}</Text>
            </View>
            {offer === null && corner}
          </View>
          {hero}
        </View>
        <View style={styles.body}>{body}</View>
      </ScrollView>
      {dock}
      {required && <AccountSheet visible={account} onClose={() => setAccount(false)} />}
    </View>
  );
}

/** Restore, Terms, Privacy: links in petrol (ADR-094 §3), each a full touch target of its own (44 pt, K-1352). */
function QuietLink({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.linkTarget}>
      <Text style={[styles.link, { color: color.accent }, disabled && styles.dim]}>{label}</Text>
    </Pressable>
  );
}

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1 },
  top: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.sm, gap: tokens.space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: tokens.size.touch },
  headOffer: { justifyContent: 'flex-start', gap: tokens.space.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  brandName: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  part: { gap: tokens.space.md },
  plans: { flexDirection: 'row', gap: tokens.space.md },
  plansStacked: { flexDirection: 'column' },
  terms: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
  bold: { fontWeight: tokens.weight.bold },
  fine: { fontSize: tokens.type.label },
  dock: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, gap: tokens.space.sm, borderTopWidth: tokens.border.hairline },
  line: { fontSize: tokens.type.label, textAlign: 'center' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: tokens.space.sm },
  linkTarget: { minHeight: tokens.size.touch, minWidth: tokens.size.touch, justifyContent: 'center', alignItems: 'center', paddingHorizontal: tokens.space.sm },
  link: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
