import { Redirect } from 'expo-router';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { TextField } from '@/components/TextField';
import { WordChoice } from '@/components/WordChoice';
import { t } from '@/copy';
import { formatPlain } from '@/copy/format';
import { heightCm, missingAbout, startingWaistCm } from '@/onboarding/draft';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame } from '@/onboarding/StepFrame';
import { Wheel } from '@/onboarding/Wheel';
import {
  heightForUnits,
  heightFromWheel,
  heightOnWheel,
  heightValues,
  weightOnWheel,
  weightValues,
  yearOnWheel,
  yearValues,
} from '@/onboarding/wheels';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { INCHES_PER_FOOT, type UnitSystem, weightNumber } from '@/units/units';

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
  const { color } = useTheme();
  const largeText = useWindowDimensions().fontScale >= tokens.stackFromScale;
  const metric = system === 'METRIC';
  const thisYear = new Date().getFullYear();

  // A weight already set is cleared: 84 picked as kg must not quietly become 84 lb. A height answered is the same height in
  // the other units, still answered.
  const choose = (next: UnitSystem) => {
    if (next !== system) update({ weight: '', waist: '', height: heightForUnits(draft.height, system) });
    void units.keepOnPhone(next);
  };

  const height = (value: number) =>
    metric
      ? String(value)
      : t('units.feetInches', { feet: Math.floor(value / INCHES_PER_FOOT), inches: value % INCHES_PER_FOOT });
  // With the health consent only (ADR-030 #25). Built outside the JSX below (the raw-text guard reads JSX children).
  const weight =
    draft.healthConsent === 'granted' ? (
      <Wheel
        label={t('onboarding.about.weight')}
        unit={t(metric ? 'units.kgUnit' : 'units.lbUnit')}
        values={weightValues(system)}
        value={weightOnWheel(draft.weight, system)}
        unset={draft.weight === ''}
        format={(value) => (metric ? weightNumber(value, 'METRIC') : formatPlain(value))}
        onChange={(value) => update({ weight: String(value) })}
      />
    ) : null;

  const heightWheel = (
    <Wheel
      label={t('onboarding.about.height')}
      unit={metric ? t('units.cmUnit') : undefined}
      values={heightValues(system)}
      value={heightOnWheel(draft.height, system)}
      unset={heightCm(draft.height, system) === null}
      format={height}
      onChange={(value) => update({ height: heightFromWheel(value, system, draft.height) })}
    />
  );
  const bornWheel = (
    <Wheel
      label={t('onboarding.about.born')}
      unit={t('onboarding.about.year')}
      values={yearValues(thisYear)}
      value={yearOnWheel(draft.birthYear, thisYear)}
      unset={!yearValues(thisYear).includes(Number(draft.birthYear))}
      format={String}
      onChange={(value) => update({ birthYear: String(value) })}
    />
  );
  // With large text two at most side by side, so no digit is cut; the empty half beside the last is where a finger moves the page.
  const ownRow = largeText && weight !== null;
  const bornRow = ownRow ? (
    <View testID="about-wheels" style={styles.wheels}>
      {bornWheel}
      <View style={styles.spare} />
    </View>
  ) : null;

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
  const needSex = missing === 'sex';
  return (
    <StepFrame step="about" title={t('onboarding.about.title')} why={t('onboarding.about.why')} hint={missing === null ? undefined : t(`onboarding.about.need.${missing}`)}>
      <WordChoice
        options={[
          { value: 'METRIC', label: t('onboarding.about.metric'), spoken: t('settings.units.metric') },
          { value: 'IMPERIAL', label: t('onboarding.about.imperial'), spoken: t('settings.units.imperial') },
        ]}
        value={system}
        onChange={choose}
      />
      <View testID="about-wheels" style={styles.wheels}>
        {heightWheel}
        {weight}
        {!ownRow && bornWheel}
      </View>
      {bornRow}
      <Text style={[styles.label, { color: color.muted }]}>{t('onboarding.about.sex')}</Text>
      <View style={styles.row}>
        <Chip label={t('onboarding.about.male')} selected={draft.sex === 'MALE'} needed={needSex} touch onPress={() => update({ sex: 'MALE' })} />
        <Chip label={t('onboarding.about.female')} selected={draft.sex === 'FEMALE'} needed={needSex} touch onPress={() => update({ sex: 'FEMALE' })} />
      </View>
      {waist}
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  wheels: { flexDirection: 'row', gap: tokens.space.sm },
  spare: { flex: 1 },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
});
