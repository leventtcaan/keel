import { router } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { ScreenTitle } from '@/components/ScreenTitle';
import { t } from '@/copy';
import { ExampleCalls } from '@/onboarding/ExampleCalls';
import { SignInButton } from '@/session/SignInButton';
import { LegalLine } from '@/session/LegalLine';
import { countStep, track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * #welcome, and Sign in with Apple, the only way in (ADR-011). Under the button, "18+ · Terms · Privacy" (prototype): the age,
 * and the two documents as links to the addresses the paywall links to (subscription/links.ts); one the build does not
 * have is left out, never a dead link. The account comes first because the starting call is the
 * engine's, on the server (ADR-072 #2); nothing personal is asked here. What happens after is the root layout's: once
 * signed in, its guard swaps this screen for onboarding or the tabs (K-305, K-306).
 */
export default function SignInScreen() {
  const { color } = useTheme();

  // The welcome screen was seen: counted now, sent once the person is signed in (ADR-230 #2); and, with no account, as one
  // more welcome in the day's total, once per install (ADR-280 #3), so the people who never sign in are seen too.
  useEffect(() => {
    track('ONBOARDING_STEP', { step: 'WELCOME' });
    countStep('WELCOME_VIEWED');
  }, []);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.mark, { color: color.text }]}>{t('app.name')}</Text>
        {/* Between the name and the Apple button, in the middle of the room left (K-1558); a longer text or a small phone scrolls. */}
        <View testID="welcome-middle" style={styles.middle}>
          <ExampleCalls onOpen={() => router.push('/demo-call')} />
          <ScreenTitle>{t('welcome.headline')}</ScreenTitle>
          <Text style={[styles.lead, { color: color.textSecondary }]}>{t('welcome.lead')}</Text>
        </View>
      </ScrollView>
      <View style={styles.bottom}>
        <SignInButton />
        <LegalLine />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flexGrow: 1, paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.md, gap: tokens.space.md },
  middle: { flexGrow: 1, justifyContent: 'center', gap: tokens.space.md },
  mark: { ...tokens.face.display, fontSize: tokens.type.decisionTitle },
  lead: { fontSize: tokens.type.body },
  bottom: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg, gap: tokens.space.md },
});
