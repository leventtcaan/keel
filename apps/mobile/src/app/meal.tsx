import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ModalClose } from '@/components/ModalClose';
import { ConsentStep } from '@/consent/ConsentStep';
import { grantConsent } from '@/consent/consents';
import { t } from '@/copy';
import { LogMeal } from '@/food/LogMeal';
import { peekMeal } from '@/food/handoff';
import { MealItems } from '@/food/MealItems';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';

type Step = 'checking' | 'consent' | 'entry';

/**
 * Logging food (K-407, K-1063; Evre 7 A, ADR-090 Ek 6). The health data consent first (ADR-030 #25; nothing typed is kept without it), then
 * one of two screens: `LogMeal` for a new meal — the meal, the search, the tray, what the user eats, the portion step — or `MealItems` for a
 * meal's items to change and keep: a logged meal corrected where it stands (`?edit=<id>&day=<day>&item=<n>`, which opens that item's portion
 * sheet and nothing else) or a meal the coach read, to confirm. `?day=<day>` logs into that day (a past one too: the meal is given the slot's
 * usual hour); `?slot=` starts on a meal; `?scan=1` opens
 * the barcode reader at once (the plus menu), after the consent as everything else.
 */
export default function MealScreen() {
  const { api, consents, report } = useAppServices();
  const { color } = useTheme();
  const { edit, day, slot, item, scan } = useLocalSearchParams<{ edit?: string; day?: string; slot?: string; item?: string; scan?: string }>();
  const [step, setStep] = useState<Step>('checking');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A meal the coach read comes in to be confirmed, as a correction does: the items screen.
  const [handed] = useState(() => edit === undefined && peekMeal() !== null);

  useEffect(() => {
    // Not known (a failing keychain) is not given: the consent step, never an endless wait.
    void consents
      .granted('HEALTH_DATA')
      .catch(() => false)
      .then((granted) => setStep(granted ? 'entry' : 'consent'));
  }, [consents]);

  const allow = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await grantConsent(api, 'HEALTH_DATA');
      await consents.remember('HEALTH_DATA', 'GRANTED');
      setStep('entry');
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      setProblem(t('meal.consent.failed'));
    } finally {
      setBusy(false);
    }
  };

  const consent =
    step === 'consent' ? (
      <ConsentStep
        title={t('consent.health_data.title')}
        why={t('meal.consent.why')}
        allow={t('meal.consent.allow')}
        notNow={t('meal.consent.notNow')}
        onAllow={() => void allow()}
        onNotNow={() => router.back()}
        busy={busy}
        problem={problem}
      />
    ) : null;
  const logging = step === 'entry' && edit === undefined && !handed;
  // The bar's title, where the meal is not the title itself: a correction, or the consent step before a meal is begun.
  const titled = !logging && !(step === 'entry' && edit === undefined && handed);
  const entry =
    step !== 'entry' ? null : !logging ? (
      <MealItems {...(edit === undefined ? {} : { edit })} {...(day === undefined ? {} : { day })} {...(item === undefined ? {} : { item })} />
    ) : (
      <LogMeal {...(day === undefined ? {} : { day })} {...(slot === undefined ? {} : { slotParam: slot })} scan={scan === '1'} />
    );

  // A new meal's title is the meal itself (MealPicker), with Close and what is left of the day beside it: LogMeal draws that row. A handed
  // meal's title is the meal too (K-1491): the bar holds only Close then.
  const bar = logging ? null : <ModalClose {...(titled ? { title: t(edit === undefined ? 'meal.title' : 'meal.editTitle') } : {})} accessibilityLabel={t('meal.closeLabel')} />;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      {bar}
      {consent}
      {entry}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
});
