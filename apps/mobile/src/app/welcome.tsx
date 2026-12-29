import { type Href, router } from 'expo-router';
import { useEffect } from 'react';
import { Alert, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { SampleDay } from '@/onboarding/first/SampleDay';
import { newDraft } from '@/onboarding/newDraft';
import { useAppServices } from '@/services/ServicesProvider';
import { LegalLine } from '@/session/LegalLine';
import { countStep, track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The first screen of the app, signed out (K-1588, ADR-286): what it is in one look, and two ways on. "Get started" opens the
 * questions, which come before the account; "I have an account" the sign-in. Either way the person first says they are 18 or older
 * (ADR-286 Ek 1 #3), asked by the system's own alert and kept with the answers, so it is asked once.
 */
export default function WelcomeScreen() {
  const { keptAnswers } = useAppServices();
  const { color } = useTheme();
  const largeText = useWindowDimensions().fontScale >= tokens.stackFromScale;
  const [refused, setRefused, occurrence] = useProblem();

  // Seen: counted now, sent once the person is signed in (ADR-230 #2); and with no account, once per install (ADR-280 #3).
  useEffect(() => {
    track('ONBOARDING_STEP', { step: 'WELCOME' });
    countStep('WELCOME_VIEWED');
  }, []);

  const on = (to: Href) => {
    setRefused(null);
    const kept = keptAnswers.current();
    if (kept?.adult === true) {
      router.push(to);
      return;
    }
    Alert.alert(t('start.adult.title'), t('start.adult.body'), [
      { text: t('start.adult.no'), style: 'cancel', onPress: () => setRefused(t('start.adult.refused')) },
      {
        text: t('start.adult.yes'),
        onPress: () => {
          void keptAnswers.keep({ ...(kept ?? newDraft()), planFirst: true, adult: true });
          router.push(to);
        },
      },
    ]);
  };

  const note =
    refused === null ? null : (
      <ProblemText occurrence={occurrence} style={[styles.lead, { color: color.text }]}>
        {refused}
      </ProblemText>
    );
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ScrollView testID="welcome-scroll" contentContainerStyle={styles.body}>
        {/* The picture takes the room the words leave and is cut by them; it never pushes them down. With
            large text the words may take all of it. */}
        <View style={[styles.picture, largeText && styles.pictureSpare, { borderBottomColor: color.line }]}>
          <View style={styles.phone}>
            <SampleDay />
          </View>
        </View>
        <View style={styles.words}>
          <ScreenTitle>{t('start.title')}</ScreenTitle>
          <Text style={[styles.lead, { color: color.muted }]}>{t('start.lead')}</Text>
        </View>
      </ScrollView>
      {/* The two ways on stay in sight at every text size; the words above scroll. */}
      <View style={styles.ways}>
        {note}
        <Button label={t('start.go')} onPress={() => on('/onboarding')} />
        <Button label={t('start.account')} variant="secondary" onPress={() => on('/account')} />
        <LegalLine />
      </View>
    </SafeAreaView>
  );
}

/** The least of the picture that still shows the set table, on a small phone or with a large text. */
const LEAST_PICTURE = 260;
const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flexGrow: 1 },
  picture: { flexGrow: 1, minHeight: LEAST_PICTURE, overflow: 'hidden', borderBottomWidth: tokens.border.hairline },
  pictureSpare: { minHeight: 0 },
  phone: { position: 'absolute', top: tokens.space.md, left: tokens.space.xl, right: tokens.space.xl },
  words: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.lg, gap: tokens.space.md },
  ways: { paddingHorizontal: tokens.space.lg, paddingTop: tokens.space.md, gap: tokens.space.md },
  lead: { fontSize: tokens.type.body },
});
