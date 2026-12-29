import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { AboutQuestions } from '@/onboarding/AboutQuestions';
import { missingAbout, startingWaistCm } from '@/onboarding/draft';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame } from '@/onboarding/StepFrame';
import { useAppServices, useUnits } from '@/services/ServicesProvider';

/**
 * #ob-about (ADR-072 #2): height, weight and year of birth on scroll wheels, sex in two options "for the energy math".
 * Every wheel opens on a suggestion drawn as not set, and counts only once it is moved or a row is tapped (ADR-150 #2): the
 * starting numbers come from the answers given, never from a default. The weight is asked only with the health consent
 * (ADR-030 #25). While Continue is grey, the line under it names the first thing still missing. The units are chosen
 * here too (K-310), with Settings' own control (a screen reader hears the units, "Metric (kg, cm)"): no profile yet, so the choice stays on the phone and goes out with the profile. With the same consent the
 * waist is asked, optional (K-1272, ADR-098 #4): a woman cutting fat gets her calorie step with it. Its number stays the engine's (U4).
 */
export default function AboutScreen() {
  const { draft } = useDraft();
  // Before the account the consent comes first, for a link too: nothing about the body is asked, or kept, without it (K-1588).
  if (draft.planFirst && draft.healthConsent !== 'granted') return <Redirect href="/onboarding/health-data" />;
  return <AboutStep />;
}

function AboutStep() {
  const { draft, update } = useDraft();
  const { units } = useAppServices();
  const system = useUnits();
  const metric = system === 'METRIC';
  const thisYear = new Date().getFullYear();

  // Optional: empty is fine, a typed one must be a length the server keeps (the step's own check, `stepComplete`).
  // Not asked before the account (K-1588): one question less on the way to the plan, and Settings takes it.
  const waist =
    draft.healthConsent === 'granted' && !draft.planFirst ? (
      <View>
        <TextField
          label={t(metric ? 'onboarding.about.waist.centimetres' : 'onboarding.about.waist.inches')}
          value={draft.waist}
          onChangeText={(text) => update({ waist: text })}
          hint={t('onboarding.about.waist.why')}
          problem={draft.waist.trim() !== '' && startingWaistCm(draft.waist, system) === null ? t('waist.invalid') : null}
          keyboardType="decimal-pad"
        />
      </View>
    ) : null;

  // Continue is grey for a reason the user cannot see: the first thing missing is said; a missing sex outlines its choices.
  const missing = missingAbout(draft, system, thisYear);
  return (
    <StepFrame step="about" title={t('onboarding.about.title')} why={t('onboarding.about.why')} hint={missing === null ? undefined : t(`onboarding.about.need.${missing}`)}>
      <AboutQuestions
        draft={draft}
        update={update}
        system={system}
        onSystem={(next) => void units.keepOnPhone(next)}
        asksWeight={draft.healthConsent === 'granted'}
        needSex={missing === 'sex'}
      />
      {waist}
    </StepFrame>
  );
}
