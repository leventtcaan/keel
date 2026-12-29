import type { SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { ConsentText } from '@/consent/ConsentText';
import { t } from '@/copy';
import { withoutHealth } from '@/onboarding/draft';
import { StepFrame, useChoose } from '@/onboarding/StepFrame';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * The health data consent ahead of anything about the body (ADR-007, GDPR Art. 9; K-1588): what it covers, the full text a tap away,
 * Continue or Not now. There is no account to record it on yet: the answer stays on the phone with the version of this text
 * (keptAnswers.ts), goes with the plan's request, and is the first thing written after sign-in (saveAnswers.ts). Declined, the
 * body questions are skipped, and anything answered before under a consent is dropped.
 */
export function ConsentFirst() {
  const choose = useChoose('consent');
  const { color } = useTheme();
  const [fullText, setFullText] = useState(false);
  // Built outside the JSX (the raw-text guard reads JSX children).
  const actions = (
    <>
      <Button label={t('onboarding.healthData.allow')} onPress={() => choose({ healthConsent: 'granted' })} />
      <Button label={t('onboarding.healthData.notNow')} variant="secondary" onPress={() => choose({ ...withoutHealth, healthConsent: 'declined' })} />
    </>
  );
  const point = (icon: SFSymbol, words: string) => (
    <View key={words} style={styles.point}>
      <View style={[styles.tile, { backgroundColor: color.surface }]}>
        <Icon name={icon} />
      </View>
      <Text style={[styles.pointText, { color: color.text }]}>{words}</Text>
    </View>
  );
  const text = fullText ? <ConsentText kind="HEALTH_DATA" small style={[styles.full, { backgroundColor: color.surface }]} /> : null;
  const without = <Text style={[styles.note, { color: color.textSecondary }]}>{t('onboarding.first.consent.without')}</Text>;
  return (
    <StepFrame step="consent" title={t('onboarding.consent.title')} why={t('onboarding.first.consent.why')} actions={actions}>
      <View style={styles.points}>
        {point('lock', t('onboarding.consent.kept'))}
        {point('nosign', t('onboarding.consent.sold'))}
        {point('trash', t('onboarding.consent.deleted'))}
      </View>
      {without}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: fullText }} onPress={() => setFullText((open) => !open)} style={styles.link}>
        <Text style={[styles.linkText, { color: color.accent }]}>{t(fullText ? 'onboarding.consent.hideText' : 'onboarding.consent.fullText')}</Text>
      </Pressable>
      {text}
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  points: { gap: tokens.space.md },
  point: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  tile: { width: tokens.size.optionIcon, height: tokens.size.optionIcon, borderRadius: tokens.radius.button, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  note: { fontSize: tokens.type.bodySmall },
  link: { minHeight: tokens.size.touch, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: tokens.type.body, fontWeight: tokens.weight.bold },
  full: { padding: tokens.space.md, borderRadius: tokens.radius.button },
});
