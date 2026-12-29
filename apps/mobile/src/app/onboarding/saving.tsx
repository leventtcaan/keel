import { Redirect, router } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { useDraft } from '@/onboarding/OnboardingContext';
import { answered } from '@/onboarding/planFirst';
import { saveAnswers } from '@/onboarding/saveAnswers';
import { useAppServices, useSignedIn, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** The answers written to the account just signed in to (K-1588): opened with some missing, the questions; with no account, welcome. */
export default function SavingScreen() {
  const { draft } = useDraft();
  const units = useUnits();
  const signedIn = useSignedIn();
  if (!signedIn) return <Redirect href="/welcome" />;
  if (!draft.planFirst || !answered(draft, units, new Date().getFullYear())) return <Redirect href="/onboarding" />;
  return <Saving />;
}

/**
 * Saves as it opens (saveAnswers.ts); done, the tabs, or first the program they said they have. A failure is said and tried again
 * with the same answers, or left by signing out. No way back meanwhile: the account is made.
 */
function Saving() {
  const { draft, setProgress } = useDraft();
  const { api, profile, queue, consents, withdrawHealthData, reminders, report, signOut } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [problem, setProblem, occurrence] = useProblem();
  const [busy, setBusy] = useState(true);
  const running = useRef(false);

  const save = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const outcome = await saveAnswers({
        draft, api, units, profile, queue, consents, withdrawHealthData, report,
        now: new Date(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        keepFirstCall: (firstCall) => reminders.keepFirstCall(firstCall),
      });
      // The offer once, after the plan is safe (ADR-286 #2). Without the health data consent there is no weekly update to sell.
      if (outcome === 'ownProgram') router.replace('/onboarding/own-program');
      else if (!draft.offered && draft.healthConsent === 'granted') {
        setProgress((latest) => ({ ...latest, planSeen: true })); // the offer opens only from here, never from a link
        router.replace('/onboarding/offer');
      }
      else await profile.finish(); // the root layout opens the tabs
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Unknown';
      report({ name });
      setProblem(t(name === 'NoConnection' ? 'onboarding.saveFailed' : 'onboarding.serverError'));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [draft, api, units, profile, queue, consents, withdrawHealthData, report, reminders, setProblem, setProgress]);

  // Once, as it opens; after a failure the person tries again.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void save();
  }, [save]);

  const failed =
    problem === null ? null : (
      <>
        <ProblemText occurrence={occurrence} style={[styles.text, { color: color.text }]}>
          {problem}
        </ProblemText>
        <Button label={t('onboarding.tryAgain')} disabled={busy} onPress={() => void save()} />
        <Button label={t('onboarding.signOut')} variant="secondary" onPress={() => void signOut()} />
      </>
    );
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View style={styles.body}>
        <ScreenTitle>{t(problem === null ? 'onboarding.first.saving.title' : 'onboarding.first.saving.stuck')}</ScreenTitle>
        {failed}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
});
