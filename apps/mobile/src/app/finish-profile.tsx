import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { KeyboardFrame } from '@/components/KeyboardFrame';
import { ProblemText } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { AboutQuestions } from '@/onboarding/AboutQuestions';
import { ActivityChoices } from '@/onboarding/ActivityChoices';
import { type Draft, emptyDraft, heightCm, missingAbout, startingWeightKg } from '@/onboarding/draft';
import { useSavedSignal } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useAction } from '@/settings/useAction';
import { useHealthConsent } from '@/settings/useHealthConsent';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { load } from '@/today/today';

type Basics = components['schemas']['ProfileBasics'];
/** What the page found: the answers the account has, and whether a weight is known; a whole profile already; or not read. */
type Found = { state: 'ask'; basics: Basics; asksWeight: boolean } | { state: 'whole' } | { state: 'unread' };

/** A save with no answer is the connection's; any other failure is not, and is not worded as one (K-1494). */
const SAVE_WORDS = { NoConnection: 'settings.profile.noConnection' };

/**
 * The questions onboarding leaves out without the health data consent, for an account that gave it later (K-1591): height, year of
 * birth, sex and the day's activity on one page, and the weight while no weigh-in is known. Saved as the whole profile, with the rest
 * as the server holds it. Only with the consent, and only while the profile lacks them: a link here otherwise lands on Settings.
 */
export default function FinishProfileScreen() {
  const { api } = useAppServices();
  const granted = useHealthConsent();
  const [found, setFound] = useState<Found | null>(null);
  const [reads, setReads] = useState(0);

  useEffect(() => {
    if (granted !== true) return;
    let live = true; // an answer after the page closed changes nothing
    const read = async (): Promise<Found> => {
      const whole = await load(() => api.GET('/v1/profile'));
      if (whole.state === 'ready') return { state: 'whole' };
      if (whole.state !== 'none') return { state: 'unread' };
      const [basics, weights] = await Promise.all([load(() => api.GET('/v1/profile/basics')), load(() => api.GET('/v1/weigh-ins/summary'))]);
      if (basics.state !== 'ready') return { state: 'unread' };
      return { state: 'ask', basics: basics.value, asksWeight: weights.state === 'ready' && weights.value.weighInCount === 0 };
    };
    void read().then((answer) => live && setFound(answer));
    return () => {
      live = false;
    };
  }, [api, granted, reads]);
  const again = useCallback(() => {
    setFound(null);
    setReads((n) => n + 1);
  }, []);

  const { color } = useTheme();
  if (granted === false || found?.state === 'whole') return <Redirect href="/settings" />;
  let content = <ActivityIndicator accessible accessibilityLabel={t('settings.profile.loading')} color={color.muted} style={styles.loading} />;
  if (found?.state === 'ask') content = <Questions basics={found.basics} asksWeight={found.asksWeight} />;
  else if (found?.state === 'unread') {
    content = (
      <View style={styles.body}>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('settings.profile.unread')}</Text>
        <Button label={t('settings.profile.readAgain')} variant="secondary" size="sm" onPress={again} />
      </View>
    );
  }
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      {content}
    </SafeAreaView>
  );
}

function Questions({ basics, asksWeight }: { basics: Basics; asksWeight: boolean }) {
  const { profile, queue, report } = useAppServices();
  const { color } = useTheme();
  const changed = useSavedSignal();
  const { busy, problem, run } = useAction();
  // The units turned here go out with the answers; left without saving, the account's own stay.
  const kept = useUnits();
  const [system, setSystem] = useState(kept);
  // The onboarding's own draft and its rules: "declined" is how it knows not to ask the weight.
  const [draft, setDraft] = useState<Draft>({ ...emptyDraft, healthConsent: asksWeight ? 'granted' : 'declined' });
  // One id for this page: sent twice, it is one weigh-in (ADR-024).
  const [clientId] = useState(newClientId);
  const update = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }));

  const missing = missingAbout(draft, system, new Date().getFullYear());
  const { sex, activityLevel } = draft;
  const height = heightCm(draft.height, system);
  const save = () =>
    void run(
      async () => {
        if (missing !== null || height === null || sex === null || activityLevel === null) return;
        await profile.save({ ...basics, units: system, sex, heightCm: height, birthYear: Number(draft.birthYear), activityLevel });
        const kg = asksWeight ? startingWeightKg(draft.weight, system) : null;
        if (kg !== null) {
          await queue.record({ kind: 'weighIn', body: { clientId, measuredAt: new Date().toISOString(), kg, source: 'MANUAL' } });
          await queue.drain().catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' })); // it waits on the phone
        }
        changed();
        router.back();
      },
      SAVE_WORDS,
      'settings.profile.failed',
    );

  const need = missing === null ? null : <Text style={[styles.hint, { color: color.textSecondary }]}>{t(`onboarding.about.need.${missing}`)}</Text>;
  const wrong = problem === null ? null : <ProblemText style={[styles.hint, { color: color.text }]}>{problem}</ProblemText>;
  return (
    <KeyboardFrame>
      <FormScroll contentContainerStyle={styles.body}>
        <ScreenTitle>{t('onboarding.about.title')}</ScreenTitle>
        <Text style={[styles.text, { color: color.textSecondary }]}>{t('onboarding.about.why')}</Text>
        <AboutQuestions draft={draft} update={update} system={system} onSystem={setSystem} asksWeight={asksWeight} needSex={missing === 'sex'} />
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
          {t('onboarding.activity.title')}
        </Text>
        <ActivityChoices selected={activityLevel} onChoose={(level) => update({ activityLevel: level })} />
      </FormScroll>
      <View style={styles.dock}>
        {wrong}
        <Button label={t('settings.profile.save')} disabled={busy || missing !== null || activityLevel === null} onPress={save} />
        {need}
      </View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  loading: { paddingVertical: tokens.space.xl },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.sm, gap: tokens.space.sm },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  hint: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
});
