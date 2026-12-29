import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ProblemText } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { PlanBlocks } from '@/onboarding/first/PlanBlocks';
import { useDraft } from '@/onboarding/OnboardingContext';
import { answered } from '@/onboarding/planFirst';
import { type PlanAnswer, previewRequest, readPreview } from '@/onboarding/planPreview';
import { useAppServices, useOnboarding, useSignedIn, useUnits } from '@/services/ServicesProvider';
import { SignInButton } from '@/session/SignInButton';
import { LegalLine } from '@/session/LegalLine';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** The plan, before the account (K-1588, ADR-287): opened before every answer is given (a link), the questions. */
export default function ReadyScreen() {
  const { draft } = useDraft();
  const units = useUnits();
  if (!draft.planFirst || !answered(draft, units, new Date().getFullYear())) return <Redirect href="/onboarding" />;
  return <Ready />;
}

/**
 * What the server worked out from the answers, and nothing it did not: the first workout, the day's food, or, with neither asked
 * for, what comes next in words. The way to an account stays open whatever became of the plan: the answers are kept and it is
 * worked out again from them.
 */
function Ready() {
  const { draft } = useDraft();
  const { api } = useAppServices();
  const units = useUnits();
  const signedIn = useSignedIn();
  const { color } = useTheme();
  const [request] = useState(() => previewRequest(draft, units, Intl.DateTimeFormat().resolvedOptions().timeZone));
  const [answer, setAnswer] = useState<PlanAnswer | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => track('ONBOARDING_STEP', { step: 'PLAN' }), []);
  useEffect(() => {
    if (request === null) return;
    let live = true; // an answer after the screen closed, or after a new try, changes nothing
    void readPreview(api, request).then((next) => {
      if (live) setAnswer(next);
    });
    return () => {
      live = false;
    };
  }, [api, request, tries]);
  const again = () => {
    setAnswer(null);
    setTries((n) => n + 1);
  };

  // Signed in from here, and the account is known to have no profile: its answers are saved. One that has its own never gets this far
  // (the root layout opens the tabs), and one not known yet waits on the checking screen.
  const onboarding = useOnboarding();
  const [openedOut] = useState(!signedIn);
  const go = openedOut && signedIn && (onboarding === 'needed' || onboarding === 'resume');
  useEffect(() => {
    if (go) router.replace('/onboarding/saving');
  }, [go]);

  const plan = answer?.kind === 'ready' ? answer.plan : null;
  const line = (words: string) => <Text style={[styles.text, { color: color.muted }]}>{words}</Text>;
  let body = plan === null ? null : <PlanBlocks plan={plan} />;
  if (request !== null && answer === null) body = line(t('onboarding.first.ready.loading'));
  if (answer !== null && answer.kind !== 'ready') {
    body = (
      <>
        <ProblemText occurrence={answer} style={[styles.text, { color: color.text }]}>
          {t(`onboarding.first.ready.${answer.kind}`)}
        </ProblemText>
        <Button label={t('onboarding.tryAgain')} variant="secondary" onPress={again} />
      </>
    );
  }
  const brings = draft.programChoice === 'BRING_MY_OWN';
  const next = brings ? line(t(draft.justLog ? 'onboarding.first.ready.log' : 'onboarding.first.ready.own')) : null;
  const save = signedIn ? <Button label={t('onboarding.first.ready.save')} onPress={() => router.push('/onboarding/saving')} /> : <SignInButton saves />;
  const keep = signedIn ? null : line(t('onboarding.first.ready.keep'));
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <ScreenTitle>{t(plan?.firstWorkout === undefined && plan?.startingTarget === undefined ? 'onboarding.first.ready.plain' : 'onboarding.first.ready.title')}</ScreenTitle>
        {body}
        {next}
      </ScrollView>
      <View style={styles.bottom}>
        {keep}
        {save}
        <Button label={t('onboarding.first.ready.change')} variant="secondary" onPress={() => router.dismissTo('/onboarding?change=1')} />
        <LegalLine />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flexGrow: 1, padding: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  bottom: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.sm, gap: tokens.space.sm },
});
