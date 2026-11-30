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
import { startingWaistCm } from '@/onboarding/draft';
import { useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { localDay } from '@/today/today';
import { formatWaist } from '@/units/units';

/**
 * The waist (K-1272, ADR-098 #4): where a call that waits for a body shape read sends the user ("Add your waist"). One length
 * in the user's unit, kept in cm at the server's precision, saved on the phone first and sent when it can be (K-304) like a
 * weigh-in; the next call reads it. Its number feeds the engine alone and is never shown or turned into a fat figure (U4).
 * The health data consent is already given: the call it comes from is only read with it.
 */
export default function WaistScreen() {
  const { queue, report } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const { color } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem, occurrence] = useProblem();
  // One id for this screen: a second tap while the first is on its way keeps one measurement (the queue keeps the first, ADR-024).
  const [clientId] = useState(newClientId);
  const saving = useRef(false);

  const save = async () => {
    if (saving.current) return;
    const cm = startingWaistCm(text, units);
    if (cm === null) {
      setProblem(t('waist.invalid'));
      return;
    }
    saving.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await queue.record({ kind: 'waist', body: { clientId, measuredOn: localDay(new Date()), cm } });
      router.back();
      saved({ detail: formatWaist(cm, units) });
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('waist.saveFailed'));
      saving.current = false;
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['bottom']}>
      <KeyboardFrame>
        <FormScroll contentContainerStyle={styles.body}>
          <ScreenTitle>{t('waist.title')}</ScreenTitle>
          <Text style={[styles.text, { color: color.textSecondary }]}>{t('waist.why')}</Text>
          <TextField
            label={t(units === 'IMPERIAL' ? 'waist.inches' : 'waist.centimetres')}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setProblem(null);
            }}
            keyboardType="decimal-pad"
          />
          {problem === null ? null : (
            <ProblemText style={[styles.text, { color: color.text }]} occurrence={occurrence}>
              {problem}
            </ProblemText>
          )}
        </FormScroll>
        <View style={styles.dock}>
          <Button label={t('waist.save')} onPress={() => void save()} disabled={busy} />
        </View>
      </KeyboardFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { padding: tokens.space.lg, gap: tokens.space.md },
  dock: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.sm },
  text: { fontSize: tokens.type.body },
});
