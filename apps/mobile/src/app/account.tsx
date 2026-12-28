import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useAppServices } from '@/services/ServicesProvider';
import { SignInButton } from '@/session/SignInButton';
import { LegalLine } from '@/session/LegalLine';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * "I have an account" (K-1588): the sign-in alone. An account that has its profile opens on the tabs, with nothing asked and nothing
 * written over it; one without goes on to the questions (app/_layout.tsx). Opened by a link before the 18+ answer: welcome.
 */
export default function AccountScreen() {
  const { keptAnswers } = useAppServices();
  const { color } = useTheme();
  const [adult] = useState(() => keptAnswers.current()?.adult === true);
  if (!adult) return <Redirect href="/welcome" />;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/welcome'));
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <View style={styles.words}>
        <ScreenTitle>{t('start.back.title')}</ScreenTitle>
        <Text style={[styles.lead, { color: color.muted }]}>{t('start.back.lead')}</Text>
      </View>
      <View style={styles.bottom}>
        <SignInButton />
        <Button label={t('onboarding.back')} variant="secondary" onPress={back} />
        <LegalLine />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  words: { flex: 1, justifyContent: 'center', paddingHorizontal: tokens.space.lg, gap: tokens.space.md },
  lead: { fontSize: tokens.type.body },
  bottom: { paddingHorizontal: tokens.space.lg, gap: tokens.space.md },
});
