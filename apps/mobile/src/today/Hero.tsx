import { formatDate } from '@/copy/format';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { type ReactNode, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { DecisionBlock } from '@/components/DecisionBlock';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { appliedSave, applyCall } from './call';
import { LockedCallView } from './LockedCallView';
import { labelKey } from './today';
import { WeighInCounter } from './WeighInCounter';
import { type Hero as HeroFace, daysBetween, weekdayOf } from './week';
import { callDayName, counterOf, heroHasWeighIn } from './weighInWeek';
import { readinessLine } from './readiness';
import { openDetail } from '@/settings/detail';

type Schemas = components['schemas'];

type Props = {
  hero: HeroFace;
  /** Today on the phone's calendar: the days to a date the server gave are counted from it. */
  today: string;
  /** The weigh-ins so far and the number the trend needs, while no counter of the week is read: the first week's hero says them. */
  weighIns?: { count: number; min: number } | null;
  /** Today has a weigh-in: the first week's hero asks for no second one (K-1557), as the week's counter does not. */
  weighedToday?: boolean;
  onChanged: () => void;
};

const nameOf = (error: unknown) => (error instanceof Error ? error.name : 'Unknown');
// No connection is the user's to fix; a call that is past (409) is said so; anything else is ours, worth another try.
const SAID: Record<string, string> = { NoConnection: 'today.call.applyFailed', ApplyRefused: 'today.call.applyRefused' };

/** "Next call Monday" and "3 days": the day the server named, by its weekday, and the days to it (never worked out here). */
function when(lead: 'thisWeek.hero.nextCall' | 'thisWeek.hero.firstCall', day: string, today: string): [string, string] {
  const days = daysBetween(today, day);
  const count = days <= 0 ? t('thisWeek.hero.today') : days === 1 ? t('thisWeek.hero.tomorrow') : t('thisWeek.hero.inDays', { count: days });
  // A week or more away the weekday alone can be today's ("First call Monday" on a Monday): the date says which (ADR-111 Ek 3 #4).
  const named =
    days >= DAYS_A_WEEK
      ? formatDate(new Date(`${day}T00:00:00Z`), { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
      : t(`onboarding.schedule.dayName.${weekdayOf(day)}`);
  return [t(lead, { day: named }), count];
}

const DAYS_A_WEEK = 7;

/**
 * The first week without the week's counter (ADR-111 Ek 3 #1-#2): the weigh-ins so far against what the trend needs, and the
 * screen's one Weigh in, so the count is not a bare "1 of 7" in the food card and the weigh-in has one door, as with a call. Today
 * weighed, the button is gone as it is from a call's counter: weighing again changes no count, and its door is the tile at the foot.
 */
function WeighInsSoFar({ weighIns, showWeighIn }: { weighIns: { count: number; min: number } | null; showWeighIn: boolean }) {
  const { color } = useTheme();
  const vars = weighIns === null ? null : { count: weighIns.count, min: weighIns.min };
  // Built outside the JSX children (the raw-text guard reads them).
  const so = vars === null ? null : (
    <View accessible accessibilityLabel={t('progress.weight.spoken', vars)} style={[styles.row, styles.foot]}>
      <Text style={[styles.meta, { color: color.decisionMuted }]}>{t('thisWeek.hero.weighIns')}</Text>
      <Text style={[styles.count, { color: color.decisionText }]}>{t('progress.weight.count', vars)}</Text>
    </View>
  );
  const weighIn = showWeighIn ? (
    <View style={styles.weighIn}>
      <Button label={t('thisWeek.counter.weighIn')} size="sm" onPress={() => router.push('/weigh-in')} />
    </View>
  ) : null;
  return (
    <>
      {so}
      {weighIn}
    </>
  );
}

/**
 * The one block at the top of This week (ADR-077 #1, prototype `#home` and `#home-mon`): the first week and the first
 * call's day; this week's call by its label and its one line, the next call's day; declined, "Not applied" and the one tap
 * that uses the call after all (K-963); Monday's "Open your call" while the check-in waits; without the consent, the calls
 * are off and the way to Settings (ADR-072 Ek 1). A paused week is the state's own card, not this block.
 */
export function Hero({ hero, today, weighIns = null, weighedToday = false, onChanged }: Props) {
  const { api, report } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const { color } = useTheme();
  const [busy, setBusy] = useState(false);
  // Not used, said for the read it happened on (as CallCard): the call read again is a new try.
  const [failed, setFailed] = useState<{ read: Schemas['Decision']; key: string } | null>(null);
  // A ref, not state: two taps in the same moment both see state from before either ran, a ref they share.
  const sending = useRef(false);

  async function takeCall(decision: Schemas['Decision']) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      await applyCall(api, decision.id);
      setFailed(null);
      saved(appliedSave(api, decision, units));
      onChanged();
    } catch (error) {
      const name = nameOf(error);
      report({ name });
      setFailed({ read: decision, key: SAID[name] ?? 'today.call.applyError' });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const line = (text: string) => <Text style={[styles.line, { color: color.decisionText }]}>{text}</Text>;
  const foot = (left: string | null, right: ReactNode) => (
    <View style={[styles.row, styles.foot]}>
      {left === null ? <View /> : <Text style={[styles.meta, { color: color.decisionMuted }]}>{left}</Text>}
      {right}
    </View>
  );
  const count = (text: string) => <Text style={[styles.count, { color: color.accentInk }]}>{text}</Text>;

  switch (hero.kind) {
    case 'monday': {
      const ready = hero.week === null ? t('thisWeek.hero.monday.readyNoWeek') : t('thisWeek.hero.monday.ready', { week: hero.week });
      const ask =
        hero.questions === 0 ? null : hero.questions === 1 ? t('thisWeek.hero.monday.one') : t('thisWeek.hero.monday.other', { count: hero.questions });
      // No label of its own: the block's one control is the ritual (prototype `.ritual`).
      return (
        <View testID="hero" style={[styles.block, { backgroundColor: color.decisionBackground }]}>
          <View style={styles.row}>
            <Text style={[styles.meta, { color: color.decisionMuted }]}>{t('thisWeek.hero.today')}</Text>
            {hero.week === null ? null : <Text style={[styles.meta, { color: color.decisionMuted }]}>{t('thisWeek.week', { week: hero.week })}</Text>}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('thisWeek.hero.monday.openLabel')}
            onPress={() => router.push('/check-in')}
            style={({ pressed }) => [styles.ritual, { backgroundColor: color.accentInk }, pressed && styles.dim]}>
            <Text style={[styles.ritualOpen, { color: color.onAccentInk }]}>{t('thisWeek.hero.monday.open')}</Text>
            <Text style={[styles.ritualCall, { color: color.onAccentInk }]}>{t('thisWeek.hero.monday.yourCall')}</Text>
          </Pressable>
          <Text style={[styles.line, styles.center, { color: color.decisionTextSecondary }]}>{ask === null ? ready : `${ready} ${ask}`}</Text>
        </View>
      );
    }
    case 'call': {
      const { decision, declined } = hero;
      const pending = decision.application.state === 'PENDING';
      // The arrow is the block's mark: the whole block opens the call (K-1013), the arrow is not a control of its own, so it
      // takes no touch target's height, so the arrow is not a 44 pt band over the title. Its label, "This week's call", is
      // back over the call (ADR-111 #1): the call is the screen's hero and the app is named after it.
      const chevron = (
        <View testID="decision-mark" style={styles.chevron}>
          <SymbolView name="chevron.right" size={tokens.type.body} tintColor={color.decisionText} weight="bold" />
        </View>
      );
      const [next, inDays] = when('thisWeek.hero.nextCall', decision.nextCallOn, today);
      // Only a call not applied yet is pressed for (primary); one the user kept off the plan is offered back quietly (U2).
      const use = <Button label={t('thisWeek.hero.useCall')} size="sm" variant={pending ? 'primary' : 'ghost'} disabled={busy} onPress={() => void takeCall(decision)} />;
      // A call not in the plan (kept off it, or not applied yet): the foot has the one thing to do, using it; the block
      // opens the call. A call in the plan: when the next one is.
      const off = declined || pending;
      // The line under the label, which a screen reader reads with it (the block is one control).
      const said = declined ? t('thisWeek.hero.notApplied') : t(`${decision.copyKey}.title`);
      const problem = failed?.read === decision ? <ProblemText style={[styles.meta, { color: color.decisionMuted }]}>{t(failed.key)}</ProblemText> : null;
      // The week's weigh-ins while no call has read the scale (ADR-089 Ek 1): under the control, with a button of its own.
      const weighIns = hero.weighInWeek === undefined ? null : <WeighInCounter week={hero.weighInWeek} today={today} />;
      // Where the next call stands, every day (K-1453, ADR-252): one line under the counter, never what the call would say.
      const standing = readinessLine(hero.readiness, hero.weighInWeek === undefined || counterOf(hero.weighInWeek, today).state === 'enough');
      const readyLine =
        standing === null ? null : (
          <Text testID="readiness" style={[styles.meta, { color: color.decisionMuted }]}>
            {standing}
          </Text>
        );
      return (
        <DecisionBlock
          testID="hero"
          hero
          aside={chevron}
          eyebrow={t('today.call.eyebrow')}
          title={t(labelKey(decision.copyKey))}
          // navigate, not push: a second tap before the screen is up goes to the same one, it stacks no second call.
          onPress={() => router.navigate('/call')}
          pressLabel={`${t(labelKey(decision.copyKey))}. ${said}`}
          pressHint={t('thisWeek.hero.openCall')}
          footer={
            off || weighIns !== null || readyLine !== null ? (
              <>
                {off ? foot(t(pending ? 'thisWeek.hero.pending' : 'thisWeek.hero.notAppliedShort'), use) : null}
                {off ? problem : null}
                {weighIns}
                {readyLine}
              </>
            ) : undefined
          }>
          {line(said)}
          {off ? null : foot(next, count(inDays))}
        </DecisionBlock>
      );
    }
    case 'locked': {
      // The next call's standing (K-1458, ADR-252). No counter on this block: weigh-ins short is said here, without naming which week.
      // Ready while this week's block is still short (the window flexes, K-1204) is short too: "everything is in" would contradict the
      // counter the open call showed (K-1496).
      const enough = hero.weighInWeek === undefined || counterOf(hero.weighInWeek, today).state === 'enough';
      const short = hero.readiness?.waitingOn === 'data_insufficient' || (hero.readiness?.ready === true && !enough);
      const standing =
        short && hero.readiness !== undefined ? t('thisWeek.readiness.weighIns', { day: callDayName(hero.readiness.callOn) }) : readinessLine(hero.readiness);
      const under =
        standing === null ? null : (
          <Text testID="readiness" style={[styles.meta, { color: color.decisionMuted }]}>
            {standing}
          </Text>
        );
      return <LockedCallView call={hero.call} testID="hero" under={under} />;
    }
    case 'firstWeek': {
      const call = hero.firstCallOn === null ? null : when('thisWeek.hero.firstCall', hero.firstCallOn, today);
      // With the counter (ADR-089) the line "Weigh in most mornings." is the counter's job. A short week gives no day for a
      // call that cannot read it: training goes on as planned instead.
      const week = hero.weighInWeek;
      const short = week !== undefined && counterOf(week, today).state === 'short';
      return (
        <DecisionBlock testID="hero" hero eyebrow={t('thisWeek.hero.start')} title={t('thisWeek.hero.firstWeek')}>
          {week === undefined ? line(t('thisWeek.hero.weighIn')) : <WeighInCounter week={week} today={today} />}
          {week === undefined ? <WeighInsSoFar weighIns={weighIns} showWeighIn={heroHasWeighIn(hero, today, weighedToday)} /> : null}
          {short ? foot(t('thisWeek.counter.shortFoot'), null) : call === null ? null : foot(call[0], count(call[1]))}
        </DecisionBlock>
      );
    }
    case 'callsOff': {
      const settings = (
        <Button
          label={t('thisWeek.hero.settings')}
          accessibilityLabel={t('thisWeek.hero.settingsLabel')}
          size="sm"
          variant="ghost"
          onPress={() => openDetail('consent')}
        />
      );
      return (
        <DecisionBlock testID="hero" eyebrow={t('thisWeek.hero.yourWeek')} title={t('thisWeek.hero.callsOff')}>
          {line(t('thisWeek.hero.train'))}
          {foot(null, settings)}
        </DecisionBlock>
      );
    }
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  block: { borderRadius: tokens.radius.card, padding: tokens.space.lg, gap: tokens.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.sm },
  // Set apart by space, not a ruled line (ADR-094 §3, 9c-3).
  foot: { paddingTop: tokens.space.sm, flexWrap: 'wrap' },
  meta: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  // The call's reason, the second voice of the hero (ADR-111 Ek 1 #5): larger than the meta under it, smaller than the call.
  line: { fontSize: tokens.type.groupTitle },
  center: { textAlign: 'center' },
  // The days to the next call: secondary, on the meta's line, not a second headline (ADR-111 Ek 1 #5).
  count: { ...tokens.face.displayBold, fontSize: tokens.type.body },
  chevron: { alignItems: 'flex-end', justifyContent: 'center' },
  weighIn: { alignSelf: 'flex-start' },
  ritual: {
    alignSelf: 'center',
    width: tokens.size.primaryButton * 2,
    height: tokens.size.primaryButton * 2,
    borderRadius: tokens.size.primaryButton,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: tokens.space.sm,
  },
  ritualOpen: { ...tokens.face.display, fontSize: tokens.type.heading },
  ritualCall: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold },
  dim: { opacity: tokens.opacity.dim },
});
