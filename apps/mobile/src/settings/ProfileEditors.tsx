import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { WeekdayRow } from '@/components/WeekdayRow';
import { OptionCard } from '@/components/OptionCard';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import { Wheel } from '@/onboarding/Wheel';
import { heightCm } from '@/onboarding/draft';
import { heightFromWheel, heightOnWheel, heightValues, yearValues } from '@/onboarding/wheels';
import { type AnyProfile, readAnyProfile } from '@/profile/anyProfile';
import { useSavedSignal } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { ChangeRows } from '@/today/ChangeRows';
import { load } from '@/today/today';
import { CM_PER_IN, INCHES_PER_FOOT, type UnitSystem } from '@/units/units';

import { type DirectionPreview, changeDirection, directionNotes, directionRows, previewDirection, turns } from './goalDirection';
import { type Profile, useProfileEdit, useScheduleEdit } from './profileEdit';
import { ACTIVITY_VALUES, GOAL_VALUES, SEX_VALUES, activityName, goalName, sexName } from './profileWords';
import { useAction } from './useAction';

type Schemas = components['schemas'];

/** A save with no answer is the connection's; any other failure is not, and is not worded as one (K-1494). */
const SAVE_WORDS = { NoConnection: 'settings.profile.noConnection' };

/**
 * The pages behind Settings › About you (K-1062): the goal, the check-in day, the height, the day's activity, the year of
 * birth and the sex (ADR-150 #3: onboarding asks it for the energy math, so it can be put right here). Each is buttons: the choice (or a wheel) is made, then one Save writes it (profileEdit.ts: the profile read now, this
 * answer changed, the rest as it is) and the page closes on the row that shows it. Save stays off until something is different.
 */
function useAnswerPage<P extends AnyProfile, C>(get: (api: ApiClient) => Promise<{ data?: P; response: Response }>, edit: (change: C) => Promise<void>) {
  const { api } = useAppServices();
  const { busy, problem, run } = useAction();
  const [profile, setProfile] = useState<P | null>(null);
  const [unread, setUnread] = useState(false);
  // Counts up on "Try again": the profile is read once more.
  const [reads, setReads] = useState(0);

  useEffect(() => {
    let live = true; // an answer after the page closed changes nothing
    void load(() => get(api)).then((read) => {
      if (!live) return;
      if (read.state === 'ready') setProfile(read.value);
      else setUnread(true);
    });
    return () => {
      live = false;
    };
  }, [api, get, reads]);
  const readAgain = () => {
    setUnread(false);
    setReads((n) => n + 1);
  };

  const save = (change: C) =>
    void run(
      async () => {
        await edit(change);
        router.back();
      },
      SAVE_WORDS,
      'settings.profile.failed',
    );
  return { profile, unread, busy, problem, save, readAgain };
}

/** The pages of the whole profile's own answers. */
const readWhole = (api: ApiClient) => api.GET('/v1/profile');
const useProfilePage = () => useAnswerPage<Profile, (current: Profile) => Profile>(readWhole, useProfileEdit());

/**
 * The page's frame: while the profile is read, a sign that it is; not read, said with a way to read it again (K-1353); then
 * the choice, Save, and what went wrong under it.
 */
function Page({ page, changed, onSave, children }: { page: Omit<ReturnType<typeof useProfilePage>, 'profile' | 'save'> & { profile: AnyProfile | null }; changed: boolean; onSave: () => void; children: ReactNode }) {
  const { color } = useTheme();
  if (page.unread) {
    return (
      <View style={styles.stack}>
        <Text style={[styles.note, { color: color.muted }]}>{t('settings.profile.unread')}</Text>
        <Button label={t('settings.profile.readAgain')} variant="secondary" size="sm" onPress={page.readAgain} />
      </View>
    );
  }
  if (page.profile === null) return <ActivityIndicator accessible accessibilityLabel={t('settings.profile.loading')} color={color.muted} style={styles.loading} />;
  return (
    <View style={styles.stack}>
      {children}
      <Button label={t('settings.profile.save')} disabled={page.busy || !changed} onPress={onSave} />
      {page.problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{page.problem}</ProblemText>}
    </View>
  );
}

/**
 * The goal (K-1340, ADR-140): it turns the plan now. Save asks the server what the new goal would change; where the plan turns,
 * the page shows it old to new with what it means, and only "Switch" writes it (the goal and the plan in one go). Where nothing
 * turns (no plan yet, or the plan already on that phase) Save writes the goal at once. The plan's phase now is said above the
 * choices: the engine may have turned it since the goal was set.
 */
export function GoalEditor() {
  const page = useProfilePage();
  const { api } = useAppServices();
  const changed = useSavedSignal();
  const { color } = useTheme();
  const { busy, problem, run } = useAction();
  const [chosen, setChosen] = useState<Schemas['Profile']['goal'] | null>(null);
  const [review, setReview] = useState<DirectionPreview | null>(null);
  const [inForce, setInForce] = useState<Schemas['Phase'] | null>(null);
  const current = page.profile?.goal;
  const picked = chosen ?? current;

  useEffect(() => {
    if (current === undefined) return;
    let live = true;
    // The plan's phase now; a read that fails only leaves the line out.
    void previewDirection(api, current)
      .then((now) => live && setInForce(now.inForce ?? null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [api, current]);

  const write = async (goal: Schemas['Goal']) => {
    await changeDirection(api, goal);
    changed();
    router.back();
  };
  const save = () =>
    picked !== undefined &&
    void run(
      async () => {
        const preview = await previewDirection(api, picked);
        if (turns(preview)) setReview(preview);
        else await write(picked);
      },
      SAVE_WORDS,
      'settings.profile.failed',
    );
  const confirm = () => picked !== undefined && void run(() => write(picked), SAVE_WORDS, 'settings.profile.failed');

  if (review?.phase !== undefined) {
    const { before, after } = review.phase;
    return (
      <View style={styles.stack} testID="goal-change">
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('settings.goalChange.title')}
        </Text>
        <ChangeRows rows={directionRows(review)} />
        {directionNotes(review).map((note) => (
          <Text key={note} style={[styles.note, { color: color.textSecondary }]}>
            {note}
          </Text>
        ))}
        <Button label={t('settings.goalChange.confirm', { phase: t(`settings.goalChange.phaseWord.${after}`) })} disabled={busy} onPress={confirm} />
        <Button
          label={t('settings.goalChange.keep', { phase: t(`settings.goalChange.phaseWord.${before}`) })}
          variant="secondary"
          disabled={busy}
          onPress={() => setReview(null)}
        />
        {problem !== null && <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>}
      </View>
    );
  }
  const frame = { ...page, busy: page.busy || busy, problem: problem ?? page.problem };
  return (
    <Page page={frame} changed={picked !== current} onSave={save}>
      {inForce !== null && (
        <Text style={[styles.note, { color: color.muted }]}>{t('settings.goalChange.planNow', { phase: t(`callScreen.changes.phase.${inForce}`) })}</Text>
      )}
      {GOAL_VALUES.map((goal) => (
        <OptionCard
          key={goal}
          title={goalName(goal)}
          body={goal === 'DECIDE_FOR_ME' ? t('onboarding.goal.decide_for_me.body') : undefined}
          selected={picked === goal}
          onPress={() => setChosen(goal)}
        />
      ))}
    </Page>
  );
}

/** The one page here an account without the health answers has too: the day is in the basics (K-1591). */
export function CheckInEditor() {
  const page = useAnswerPage(readAnyProfile, useScheduleEdit());
  const { color } = useTheme();
  const [chosen, setChosen] = useState<Schemas['Weekday'] | null>(null);
  const current = page.profile?.schedule.checkInDay;
  const picked = chosen ?? current;
  return (
    <Page
      page={page}
      changed={picked !== current}
      onSave={() => picked !== undefined && page.save((schedule) => ({ ...schedule, checkInDay: picked }))}>
      <Text style={[styles.note, { color: color.muted }]}>{t('settings.profile.checkInNote')}</Text>
      <WeekdayRow selected={picked === undefined ? [] : [picked]} onPress={setChosen} />
      {/* What the chosen day means, in one line (ADR-111 Ek 1 #4). */}
      {picked === undefined ? null : (
        <Text style={[styles.note, { color: color.text }]}>{t('settings.profile.checkInMeans', { day: t(`programEditor.weekdayName.${picked}`) })}</Text>
      )}
    </Page>
  );
}

/** What the activity changes (ADR-140, ADR-094 Ek 9): the maintenance estimate a new direction starts from, not a running plan's calories. */
function ActivityNote() {
  const { color } = useTheme();
  return <Text style={[styles.note, { color: color.muted }]}>{t('settings.profile.activityNote')}</Text>;
}

export function ActivityEditor() {
  const page = useProfilePage();
  const [chosen, setChosen] = useState<Schemas['ActivityLevel'] | null>(null);
  const current = page.profile?.activityLevel;
  const picked = chosen ?? current;
  return (
    <Page
      page={page}
      changed={chosen !== null && chosen !== current}
      onSave={() => picked !== undefined && page.save((p) => ({ ...p, activityLevel: picked }))}>
      <ActivityNote />
      {ACTIVITY_VALUES.map((level) => (
        <OptionCard key={level} title={activityName(level)} selected={picked === level} onPress={() => setChosen(level)} />
      ))}
    </Page>
  );
}

/** The wheel's height fields for a height the profile keeps in whole centimetres: the centimetres, or the nearest whole inches. */
export function heightFields(cm: number, system: UnitSystem) {
  const none = { cm: '', feet: '', inches: '' };
  if (system === 'METRIC') return { ...none, cm: String(cm) };
  return heightFromWheel(Math.round(cm / CM_PER_IN), 'IMPERIAL', none);
}

export function HeightEditor() {
  const page = useProfilePage();
  const system = useUnits();
  const [fields, setFields] = useState<ReturnType<typeof heightFields> | null>(null);
  const metric = system === 'METRIC';
  const shown = fields ?? (page.profile === null ? null : heightFields(page.profile.heightCm, system));
  const picked = shown === null ? null : heightCm(shown, system);
  const format = (value: number) =>
    metric ? String(value) : t('units.feetInches', { feet: Math.floor(value / INCHES_PER_FOOT), inches: value % INCHES_PER_FOOT });
  return (
    <Page page={page} changed={fields !== null && picked !== null && picked !== page.profile?.heightCm} onSave={() => picked !== null && page.save((p) => ({ ...p, heightCm: picked }))}>
      {shown !== null && (
        <View style={styles.wheels}>
          <Wheel
            label={t('settings.profile.height')}
            unit={metric ? t('units.cmUnit') : undefined}
            values={heightValues(system)}
            value={heightOnWheel(shown, system)}
            format={format}
            onChange={(value) => setFields(heightFromWheel(value, system, shown))}
            quiet
          />
        </View>
      )}
    </Page>
  );
}

export function BornEditor() {
  const page = useProfilePage();
  const [chosen, setChosen] = useState<number | null>(null);
  const years = yearValues(new Date().getFullYear());
  const current = page.profile?.birthYear;
  const picked = chosen ?? (current !== undefined && years.includes(current) ? current : years[years.length - 1]);
  return (
    <Page page={page} changed={chosen !== null && chosen !== current} onSave={() => page.save((p) => ({ ...p, birthYear: picked }))}>
      <View style={styles.wheels}>
        <Wheel label={t('settings.profile.born')} unit={t('onboarding.about.year')} values={years} value={picked} format={String} onChange={setChosen} quiet />
      </View>
    </Page>
  );
}

/**
 * The sex (ADR-150 #3): the energy math's, as onboarding asked it. Saved with the rest of the profile as it is; the weekly call
 * reads the profile each week, so the next one counts with it (no preview: the phase and the goal do not change).
 */
export function SexEditor() {
  const page = useProfilePage();
  const { color } = useTheme();
  const [chosen, setChosen] = useState<Schemas['Sex'] | null>(null);
  const current = page.profile?.sex;
  const picked = chosen ?? current;
  return (
    <Page page={page} changed={chosen !== null && chosen !== current} onSave={() => picked !== undefined && page.save((p) => ({ ...p, sex: picked }))}>
      <Text style={[styles.note, { color: color.muted }]}>{t('settings.profile.sexNote')}</Text>
      {SEX_VALUES.map((sex) => (
        <OptionCard key={sex} title={sexName(sex)} selected={picked === sex} onPress={() => setChosen(sex)} />
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  stack: { gap: tokens.space.md },
  loading: { paddingVertical: tokens.space.xl },
  wheels: { flexDirection: 'row' },
  note: { fontSize: tokens.type.bodySmall },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
});
