import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { KeyboardFrame } from '@/components/KeyboardFrame';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useSaved } from '@/saved/saved';
import { useAppServices } from '@/services/ServicesProvider';
import { deviceModel } from '@/telemetry/deviceBuild';
import { telemetryParams } from '@/telemetry/params';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/**
 * Send feedback (Settings › About, ADR-230 #5): one box, and under it, before anything is sent, everything that goes with it: the
 * app's version, iOS's, the device's model. The person is told to leave out what they would rather keep private. Sent only on the
 * Send button; where it cannot be sent the words stay in the box and the person tries again (nothing is queued behind their
 * back, so nothing leaves later than they thought). There is no reply channel: no e-mail is asked for.
 */
export default function FeedbackScreen() {
  const { api, telemetry, report } = useAppServices();
  const saved = useSaved();
  const { color } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem, occurrence] = useProblem();
  // A ref, not state: two taps in the same moment both see state from before either ran, a ref they share.
  const sending = useRef(false);
  const build = telemetry.build();
  const model = deviceModel();
  const words = text.trim();

  const send = async () => {
    if (sending.current || words === '') return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (build === null) throw Object.assign(new Error('feedback: build unknown'), { name: 'BuildUnknown' });
      const { response } = await api.POST('/v1/feedback', { body: { ...build, text: words, deviceModel: model } });
      if (!response.ok) throw Object.assign(new Error(`feedback not sent: HTTP ${response.status}`), { name: 'FeedbackRefused' });
      track('FEEDBACK_SENT');
      router.back();
      saved({ lead: t('feedback.thanks') });
    } catch (error) {
      const name = error instanceof Error ? error.name : 'Unknown';
      report({ name });
      // No answer at all is the person's connection; anything else is ours. Either way what they wrote is still in the box.
      setProblem(t(error instanceof TypeError || name === 'NoConnection' ? 'feedback.offline' : 'feedback.failed'));
      sending.current = false;
      setBusy(false);
    }
  };

  const sentWith = [
    ...(build === null ? [] : [t('feedback.app', { version: build.appVersion }), t('feedback.os', { version: build.osVersion })]),
    t('feedback.device', { model }),
  ];
  const nearLimit = text.length >= telemetryParams.feedbackCountFromChars;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <KeyboardFrame>
        <FormScroll contentContainerStyle={styles.body}>
          <ScreenTitle>{t('feedback.title')}</ScreenTitle>
          <TextField
            label={t('feedback.label')}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setProblem(null);
            }}
            maxLength={telemetryParams.feedbackMaxChars}
            multiline
            {...(nearLimit ? { hint: t('feedback.limit', { count: text.length, max: telemetryParams.feedbackMaxChars }) } : {})}
          />
          {problem === null ? null : (
            <ProblemText style={[styles.text, { color: color.text }]} occurrence={occurrence}>
              {problem}
            </ProblemText>
          )}
          <View testID="feedback-sent-with" style={styles.sentWith}>
            <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
              {t('feedback.sentTitle')}
            </Text>
            {sentWith.map((line) => (
              <Text key={line} style={[styles.small, { color: color.textSecondary }]}>
                {line}
              </Text>
            ))}
          </View>
          <Text style={[styles.small, { color: color.textSecondary }]}>{t('feedback.private')}</Text>
        </FormScroll>
        <View style={styles.dock}>
          <Button label={t('feedback.send')} onPress={() => void send()} disabled={busy || words === ''} />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.sm },
  sentWith: { gap: tokens.space.xs },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading, paddingBottom: tokens.space.xs },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
});
