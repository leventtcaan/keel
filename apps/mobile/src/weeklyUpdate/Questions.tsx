import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { answersOf, type CheckIn, type Picks, questionsLeft, type SendProblem, sendAnswers, shownQuestions, typedWaistCm } from '@/checkIn/checkIn';
import { QuestionBlock } from '@/checkIn/QuestionBlock';
import { Button } from '@/components/Button';
import { FormScroll } from '@/components/FormScroll';
import { ProblemText } from '@/components/ProblemText';
import { ScreenTitle } from '@/components/ScreenTitle';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { t, tp } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { localDay } from '@/today/today';

const SAID: Record<SendProblem, string> = {
  NoConnection: 'checkIn.screen.sendFailed',
  Moved: 'weeklyUpdate.moved',
  Consent: 'today.consent.body',
  ServerError: 'checkIn.screen.serverError',
};

/**
 * What the engine still has to ask this week (U9), and the waist, which nobody has to give (ADR-098 #4). The answers live here only,
 * never in a queue or a log (V4); a waist goes first, so the engine reads it. `onMoved`: the server's week is another one, read again; the
 * new week's questions then start empty and say so (`moved`).
 */
export function Questions({ week, moved, onAnswered, onMoved }: { week: CheckIn; moved: boolean; onAnswered: () => void; onMoved: () => void }) {
  const { api, queue, report } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [picks, setPicks] = useState<Picks>({});
  const [waist, setWaist] = useState('');
  const [problem, setProblem] = useState<SendProblem | null>(moved ? 'Moved' : null);
  const [busy, setBusy] = useState(false);
  // One id each for the answers and the waist: a send tried again keeps neither twice (ADR-024).
  const [clientId] = useState(newClientId);
  const [waistId] = useState(newClientId);
  // A ref, not state: two taps in the same moment share it.
  const sending = useRef(false);

  const answers = answersOf(week, picks, units);
  const cm = typedWaistCm(waist, units);
  const left = questionsLeft(week, picks);

  async function send() {
    if (answers === null || cm === 'invalid' || sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (cm !== null) {
        await queue.record({ kind: 'waist', body: { clientId: waistId, measuredOn: localDay(new Date()), cm } });
        await queue.drain();
      }
      const result = await sendAnswers(api, { clientId, weekOf: week.weekOf, answers });
      if ('call' in result) return onAnswered();
      report({ name: result.problem });
      setProblem(result.problem);
      if (result.problem === 'Moved') onMoved();
    } catch (error) {
      // The waist was not kept or not sent: nothing went, the answers stay for another try.
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem('NoConnection');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  // Built outside the JSX children (the raw-text guard reads them).
  const none = week.questions.length > 0 ? null : <Text style={[styles.text, { color: color.textSecondary }]}>{t('weeklyUpdate.nothingToAsk')}</Text>;
  const said = problem === null ? null : <ProblemText style={[styles.text, { color: color.text }]}>{t(SAID[problem])}</ProblemText>;
  // The line keeps its place once nothing is left, so the button under the finger does not move (K-1351).
  const hint = <Text style={[styles.hint, { color: color.textSecondary }]}>{left === 0 ? t('checkIn.screen.ready') : tp('checkIn.screen.left', left)}</Text>;
  return (
    <>
      <FormScroll contentContainerStyle={styles.body}>
        <ScreenTitle>{t('weeklyUpdate.title')}</ScreenTitle>
        {none}
        {shownQuestions(week, picks).map((question) => (
          <QuestionBlock key={question.kind} question={question} pick={picks[question.kind]} onPick={(pick) => setPicks((now) => ({ ...now, [question.kind]: pick }))} />
        ))}
        <View style={[styles.waist, { borderTopColor: color.line }]}>
          <Text style={[styles.asked, { color: color.text }]}>{t('checkIn.screen.waist.question')}</Text>
          <Text style={[styles.small, { color: color.muted }]}>{t('checkIn.screen.waist.why')}</Text>
          <TextField
            label={t(units === 'IMPERIAL' ? 'checkIn.screen.waist.inches' : 'checkIn.screen.waist.centimetres')}
            value={waist}
            onChangeText={setWaist}
            keyboardType="decimal-pad"
            problem={cm === 'invalid' ? t('waist.invalid') : null}
          />
        </View>
        {said}
      </FormScroll>
      <View style={styles.dock}>
        <Button label={t('weeklyUpdate.see')} disabled={answers === null || cm === 'invalid' || busy} onPress={() => void send()} />
        {hint}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  asked: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  waist: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.md, gap: tokens.space.sm },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg, gap: tokens.space.sm },
  hint: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
});
