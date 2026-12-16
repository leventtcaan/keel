/**
 * "How did you hear about Next Call?" (ADR-280 #1): one optional question once the plan is ready, above See my plan. Fixed
 * choices, one tap each, a second tap on another changes the answer; nothing to type ("Other" opens no box, V3), no skip
 * button (going on is skipping). Not shown while Share usage and error reports is off (ADR-230 #7), nor where nothing is
 * counted (tests, before the services). The answer is counted with the account and kept on the phone (telemetry.source); an
 * answer kept from before (the app closed on this screen and opened again) shows chosen, without the thanks and not counted again.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { CHANNELS, type Channel } from '@/telemetry/telemetry';
import { sourceQuestion } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

export function SourceQuestion({ report }: { report: (problem: { name: string }) => void }) {
  const { color } = useTheme();
  const [question] = useState(sourceQuestion);
  // Read once: the switch cannot change on this screen, and the question must not vanish under a finger.
  const [due] = useState(() => question?.due() ?? false);
  const [chosen, setChosen] = useState<Channel | null>(null);
  // Thanks only for a tap made here, not for an answer read back.
  const [tapped, setTapped] = useState(false);
  useEffect(() => {
    if (question === null || !due) return;
    let live = true;
    question
      .current()
      .then((kept) => live && setChosen((now) => now ?? kept))
      .catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
    return () => {
      live = false;
    };
  }, [question, due, report]);
  if (question === null || !due) return null;

  const choose = (channel: Channel) => {
    setChosen(channel);
    setTapped(true);
    question.answer(channel).catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }));
  };
  return (
    <View style={styles.box} accessibilityRole="radiogroup" accessibilityLabel={t('onboarding.source.question')}>
      <Text style={[styles.question, { color: color.textSecondary }]}>{t('onboarding.source.question')}</Text>
      <View style={styles.choices}>
        {CHANNELS.map((channel) => (
          <Chip key={channel} label={t(`onboarding.source.channel.${channel}`)} selected={chosen === channel} touch onPress={() => choose(channel)} />
        ))}
      </View>
      {tapped && <Text style={[styles.thanks, { color: color.muted }]}>{t('onboarding.source.thanks')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space.sm },
  question: { fontSize: tokens.type.bodySmall },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.xs },
  thanks: { fontSize: tokens.type.label },
});
