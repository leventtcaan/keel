import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { announce } from '@/components/ProblemText';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { callQuestion, track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

type Answer = components['schemas']['CallFeedbackAnswer'];

const CHOICES: { answer: Answer; key: string }[] = [
  { answer: 'HELPED', key: 'callScreen.help.helped' },
  { answer: 'NOT_SURE', key: 'callScreen.help.notSure' },
  { answer: 'DID_NOT_HELP', key: 'callScreen.help.didNotHelp' },
];

/**
 * The call's one question (ADR-230 #6, U7): at the end of the call screen, once the person has acted on the call or read it, one
 * quiet line and three small answers. Put once for a call, answered or not (the call is remembered on the phone), never again, no
 * reminder, no count of answers; whatever the answer, the same "Thanks, noted." Not while Settings' sharing switch is off, and
 * never on the workout's finish screen, where the App Store's rating prompt lives (ADR-095). `changed` is whether the call moves
 * the plan, the one thing the answer is told with.
 */
export function CallHelp({ callId, changed }: { callId: string; changed: boolean }) {
  const { color } = useTheme();
  const [state, setState] = useState<'checking' | 'asking' | 'thanks' | 'hidden'>('checking');

  useEffect(() => {
    const question = callQuestion();
    if (question === null) return; // nothing is counted here: it stays unasked
    let live = true;
    void question
      .due(callId)
      .then(async (due) => {
        if (due) await question.shown(callId);
        if (live) setState(due ? 'asking' : 'hidden');
      })
      .catch(() => live && setState('hidden'));
    return () => {
      live = false;
    };
  }, [callId]);

  if (state === 'checking' || state === 'hidden') return null;
  if (state === 'thanks') {
    return (
      <Text testID="call-help-thanks" style={[styles.small, { color: color.textSecondary }]}>
        {t('callScreen.help.thanks')}
      </Text>
    );
  }
  const answer = (given: Answer) => {
    track('CALL_FEEDBACK', { answer: given, changed });
    setState('thanks');
    announce(t('callScreen.help.thanks'));
  };
  return (
    <View testID="call-help" style={styles.box}>
      <Text style={[styles.small, { color: color.textSecondary }]}>{t('callScreen.help.question')}</Text>
      <View style={styles.choices}>
        {CHOICES.map((choice) => (
          <Button key={choice.answer} label={t(choice.key)} variant="secondary" size="sm" onPress={() => answer(choice.answer)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space.sm, paddingTop: tokens.space.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  small: { fontSize: tokens.type.bodySmall },
});
