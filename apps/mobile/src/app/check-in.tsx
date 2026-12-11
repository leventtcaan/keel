import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { ProblemText } from '@/components/ProblemText';
import { FormScroll } from '@/components/FormScroll';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { ScreenTitle } from '@/components/ScreenTitle';
import { TextField } from '@/components/TextField';
import {
  answersOf,
  type CheckIn,
  choiceKey,
  loadCheckIn,
  type Picks,
  type Question,
  SCALE,
  type SendProblem,
  sendAnswers,
  shownQuestions,
  typedWaistCm,
} from '@/checkIn/checkIn';
import { t, tp } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { type Loaded, localDay } from '@/today/today';
import { openDetail } from '@/settings/detail';

const SAID: Record<SendProblem, string> = {
  NoConnection: 'checkIn.screen.sendFailed',
  Moved: 'checkIn.screen.moved',
  Consent: 'today.consent.body',
  ServerError: 'checkIn.screen.serverError',
};

/**
 * This week's check-in (K-501, U9, 04-faz3 §8.5): only the questions the server asks, in its order, each with why it is
 * asked; the answers go once, under one clientId made for this screen, and the engine makes the week's call — then back
 * to Today, which reads it. The answers live on this screen only: no queue, no store, no log (V4 — CYCLE_STOPPED's
 * answer is not kept at all, ADR-020 L-1); a send that fails leaves them here to send again. A 409 is the week having
 * moved or its call already made: the check-in is read again and its answers start over. The call made, its screen
 * takes the check-in's place (K-978, flow C2).
 *
 * The waist is the one thing asked here that the server does not ask (K-1272, ADR-098 #4): optional, a measurement that goes
 * through the queue like a weigh-in and is on the server before the answers, so the call reads it. Its number is the
 * engine's alone, never shown (U4). A waist the phone could not keep or send stops the send and says so (K-1351): the answers
 * stay here to go again.
 *
 * Read, the screen says what it found (K-1351): a sign while it reads; before the first week has ended there is no check-in yet,
 * said as that (the server's 404), not as a lost connection; a read that failed offers to read again. While the call cannot be
 * asked for yet, the line under the button counts the questions left.
 */
export default function CheckInScreen() {
  const { api, report, queue, syncHealth } = useAppServices();
  const units = useUnits();
  const { color } = useTheme();
  const [checkIn, setCheckIn] = useState<Loaded<CheckIn> | null>(null);
  const [picks, setPicks] = useState<Picks>({});
  const [waist, setWaist] = useState('');
  // One id for this screen's waist: a send tried again does not keep a second measurement (the queue keeps the first, ADR-024).
  const [waistId] = useState(newClientId);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<SendProblem | null>(null);
  const [clientId] = useState(newClientId);
  // A ref, not state: two taps in the same moment both see state from before either ran, a ref they share.
  const sending = useRef(false);
  // Left while the answers were on their way (the system's swipe back): their arrival closes nothing — Today reads the
  // call on its own focus.
  const here = useRef(true);
  useEffect(
    () => () => {
      here.current = false;
    },
    [],
  );

  // Read on arrival and again on asking (a retry, the week moved); an answer landing after the screen left is dropped.
  const [reads, setReads] = useState(0);
  const read = () => setReads((n) => n + 1);
  useEffect(() => {
    let live = true;
    // Opened from a reminder, This week may not have read Apple Health yet: the scale's last weeks (K-1450, ADR-053 Ek 1) are read and
    // sent first, so the first call reads them. A read that fails is reported and the check-in still opens.
    const synced =
      reads === 0
        ? syncHealth().catch((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }))
        : Promise.resolve();
    void synced.then(() => loadCheckIn(api)).then((found) => {
      if (!live) return;
      setCheckIn(found);
      setPicks({});
      // Read again after the week moved: if its call is made, that is all there is to say.
      if (found.state === 'ready' && found.value.answered) setProblem(null);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the services are the screen's for its life; only a new read reads again
  }, [api, reads]);

  async function send(current: CheckIn) {
    const answers = answersOf(current, picks, units);
    const cm = typedWaistCm(waist, units);
    if (answers === null || cm === 'invalid' || sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (cm !== null) {
        // Saved on the phone first, then sent now, before the answers: the call reads the waist as it is made.
        await queue.record({ kind: 'waist', body: { clientId: waistId, measuredOn: localDay(new Date()), cm } });
        await queue.drain();
      }
      const result = await sendAnswers(api, { clientId, weekOf: current.weekOf, answers });
      if ('call' in result) {
        if (here.current) router.replace('/call');
        return;
      }
      report({ name: result.problem });
      setProblem(result.problem);
      if (result.problem === 'Moved') read();
    } catch (error) {
      // The waist not kept on the phone or not sent: nothing went, the answers stay for another try.
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem('NoConnection');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const said = problem === null ? null : <ProblemText style={[styles.text, { color: color.text }]}>{t(SAID[problem])}</ProblemText>;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <FormScroll contentContainerStyle={styles.body}>
        <ScreenTitle>{t('checkIn.screen.title')}</ScreenTitle>
        <Body
          checkIn={checkIn}
          picks={picks}
          onPick={(kind, pick) => setPicks((now) => ({ ...now, [kind]: pick }))}
          waist={waist}
          onWaist={setWaist}
          onRetry={read}
        />
        {said}
      </FormScroll>
      <Footer
        checkIn={checkIn}
        ready={checkIn?.state === 'ready' && answersOf(checkIn.value, picks, units) !== null && typedWaistCm(waist, units) !== 'invalid'}
        left={checkIn?.state === 'ready' ? questionsLeft(checkIn.value, picks) : 0}
        busy={busy}
        onSend={send}
      />
    </SafeAreaView>
  );
}

type BodyProps = {
  checkIn: Loaded<CheckIn> | null;
  picks: Picks;
  onPick: (kind: Question['kind'], pick: string) => void;
  waist: string;
  onWaist: (text: string) => void;
  onRetry: () => void;
};

function Body({ checkIn, picks, onPick, waist, onWaist, onRetry }: BodyProps) {
  const { color } = useTheme();
  const units = useUnits();
  const line = (key: string) => <Text style={[styles.text, { color: color.textSecondary }]}>{t(key)}</Text>;
  if (checkIn === null) return <ActivityIndicator accessible accessibilityLabel={t('checkIn.screen.loading')} color={color.muted} style={styles.loading} />;
  switch (checkIn.state) {
    case 'consent':
      return (
        <View style={styles.note}>
          {line('today.consent.body')}
          <Button label={t('today.consent.open')} variant="secondary" size="sm" onPress={() => openDetail('consent')} />
        </View>
      );
    case 'none':
      // Before the first week has ended (the server's 404): nothing to ask yet, and nothing a retry would change.
      return line('checkIn.screen.notYet');
    case 'failed':
    case 'subscription':
      return (
        <View style={styles.note}>
          {line('checkIn.screen.failed')}
          <Button label={t('checkIn.screen.retry')} variant="secondary" size="sm" onPress={onRetry} />
        </View>
      );
    case 'ready':
      if (checkIn.value.answered) return line('checkIn.screen.answered');
      // No paragraph above the questions: each one says why it is asked, under itself (ADR-077 #2, 30 words).
      return (
        <>
          {checkIn.value.questions.length === 0 ? line('checkIn.screen.none') : null}
          {shownQuestions(checkIn.value, picks).map((question) => (
            <QuestionBlock key={question.kind} question={question} pick={picks[question.kind]} onPick={(pick) => onPick(question.kind, pick)} />
          ))}
          <View style={[styles.question, { borderTopColor: color.line }]}>
            <Text style={[styles.asked, { color: color.text }]}>{t('checkIn.screen.waist.question')}</Text>
            <Text style={[styles.small, { color: color.muted }]}>{t('checkIn.screen.waist.why')}</Text>
            <TextField
              label={t(units === 'IMPERIAL' ? 'checkIn.screen.waist.inches' : 'checkIn.screen.waist.centimetres')}
              value={waist}
              onChangeText={onWaist}
              keyboardType="decimal-pad"
              problem={typedWaistCm(waist, units) === 'invalid' ? t('waist.invalid') : null}
            />
          </View>
        </>
      );
  }
}

function QuestionBlock({ question, pick, onPick }: { question: Question; pick: string | undefined; onPick: (pick: string) => void }) {
  const { color } = useTheme();
  const units = useUnits();
  let answer;
  switch (question.format) {
    case 'CHOICE':
      answer = (question.choices ?? []).map((choice) => (
        <Chip key={choice} label={t(choiceKey(question.kind, choice))} selected={pick === choice} touch onPress={() => onPick(choice)} />
      ));
      break;
    case 'SCALE_1_10':
      answer = SCALE.map((n) => (
        <Chip
          key={n}
          label={String(n)}
          accessibilityLabel={t('checkIn.screen.scaleSpoken', { n })}
          selected={pick === String(n)}
          touch
          onPress={() => onPick(String(n))}
        />
      ));
      break;
    case 'CENTIMETRES':
      answer = (
        <TextField
          label={t(units === 'IMPERIAL' ? 'checkIn.screen.inches' : 'checkIn.screen.centimetres')}
          value={pick ?? ''}
          onChangeText={onPick}
          keyboardType="decimal-pad"
        />
      );
      break;
  }
  return (
    <View style={[styles.question, { borderTopColor: color.line }]}>
      <Text style={[styles.asked, { color: color.text }]}>{t(question.copyKey)}</Text>
      <Text style={[styles.small, { color: color.muted }]}>{t(question.reasonCopyKey)}</Text>
      <View style={styles.answers}>{answer}</View>
    </View>
  );
}

/** The questions shown that have no answer yet: what keeps the call from being asked for. */
function questionsLeft(current: CheckIn, picks: Picks): number {
  return shownQuestions(current, picks).filter((question) => (picks[question.kind] ?? '').trim() === '').length;
}

type FooterProps = { checkIn: Loaded<CheckIn> | null; ready: boolean; left: number; busy: boolean; onSend: (checkIn: CheckIn) => Promise<void> };

function Footer({ checkIn, ready, left, busy, onSend }: FooterProps) {
  const { color } = useTheme();
  if (checkIn?.state !== 'ready' || checkIn.value.answered) return null;
  const current = checkIn.value;
  // The line keeps its place once nothing is left, so the button under the finger does not move.
  const hintText = !ready && left > 0 ? tp('checkIn.screen.left', left) : t('checkIn.screen.ready');
  const hint = <Text style={[styles.hint, { color: color.textSecondary }]}>{hintText}</Text>;
  return (
    <View style={styles.footer}>
      <Button label={t('checkIn.screen.send')} onPress={() => void onSend(current)} disabled={!ready || busy} />
      {hint}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  note: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  asked: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  question: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.md, gap: tokens.space.sm },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  footer: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.lg, gap: tokens.space.sm },
  hint: { fontSize: tokens.type.bodySmall, textAlign: 'center' },
  loading: { paddingVertical: tokens.space.xl },
});
