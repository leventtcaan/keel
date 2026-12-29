import { Redirect } from 'expo-router';
import { Stack } from 'expo-router/stack';

import { OnboardingProvider } from '@/onboarding/OnboardingContext';
import { useAppServices, useOnboarding, useSignedIn } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';

// The onboarding steps (K-306), one screen each, in the order of the route (src/onboarding/flow.ts; the first, goal, is
// index); the draft they fill is shared through the provider. Going back is the system's own gesture and the frame's back
// button.
export const unstable_settings = { initialRouteName: 'index' };

export default function OnboardingLayout() {
  const { color } = useTheme();
  const { profile, keptAnswers } = useAppServices();
  const signedIn = useSignedIn();
  // Resumed after a restart with the plan still to be seen (K-967): the plan is prepared on the profile the server holds.
  const resumed = useOnboarding() === 'resume' ? profile.resumed() : null;
  const waiting = keptAnswers.current() !== null;
  // No question before the 18+ answer, which welcome asks (ADR-286 Ek 1 #3): a link lands there, and so does a sign-out from here.
  if (!signedIn && keptAnswers.current()?.adult !== true) return <Redirect href="/welcome" />;
  return (
    <OnboardingProvider resumed={resumed}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.background } }}>
        {/* Named first: the router puts the screens named here before the others, and the walk opens on the first of them. */}
        <Stack.Screen name="index" />
        {/* Off the walk (ADR-069 #3, ADR-072 #8; flow.ts RETIRED_STEPS): the code stays, nothing opens them, a link neither. */}
        <Stack.Protected guard={false}>
          <Stack.Screen name="photos" />
          <Stack.Screen name="expectations" />
          <Stack.Screen name="apple-health" />
        </Stack.Protected>
        {/* The older walk's end saves the profile as it opens: never with answers given before an account, which the plan and the
            saving take (K-1588). A link there lands on the first screen. */}
        <Stack.Protected guard={!waiting}>
          <Stack.Screen name="preparing" />
          <Stack.Screen name="plan" />
        </Stack.Protected>
        {/* What only an account can keep: a program brought in, and the answers written to it. */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="own-program" />
          <Stack.Screen name="program-import" />
          <Stack.Screen name="program-type" />
          <Stack.Screen name="program-document" />
          <Stack.Screen name="review" />
          <Stack.Screen name="weights" />
          <Stack.Screen name="saving" />
          <Stack.Screen name="offer" />
        </Stack.Protected>
      </Stack>
    </OnboardingProvider>
  );
}
