import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { formatPlain } from '@/copy/format';
import { startingWaistCm, stepComplete } from '@/onboarding/draft';
import { useDraft } from '@/onboarding/OnboardingContext';
import { StepFrame } from '@/onboarding/StepFrame';
import { Wheel } from '@/onboarding/Wheel';
import {
  heightFromWheel,
  heightOnWheel,
  heightValues,
  suggestedAnswers,
  weightOnWheel,
  weightValues,
  yearValues,
} from '@/onboarding/wheels';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { INCHES_PER_FOOT, type UnitSystem, weightNumber } from '@/units/units';

/**
 * #ob-about (ADR-072 #2): height, weight and year of birth on scroll wheels, sex in two options "for the energy math".
 * Height and year start on a suggestion that counts as the answer; the weight is asked only with the health consent
 * (ADR-030 #25) and counts only once its wheel is moved, because it goes out as the first weigh-in. The units are chosen
 * here too (K-310): no profile yet, so the choice stays on the phone and goes out with the profile. With the same consent the
 * waist is asked, optional (K-1272, ADR-098 #4): a woman cutting fat gets her calorie step with it. Its number stays the engine's (U4).
 */
export default function AboutStep() {
  const { draft, update } = useDraft();
  const { units } = useAppServices();
  const system = useUnits();
  const { color } = useTheme();
  const metric = system === 'METRIC';
  const thisYear = new Date().getFullYear();

  // A weight already set is cleared: 84 picked as kg must not quietly become 84 lb. (Height keeps a field per unit.)
  const choose = (next: UnitSystem) => {
    if (next !== system) update({ weight: '', waist: '' });
    void units.keepOnPhone(next);
  };

  const years = yearValues(thisYear);
  const year = years.includes(Number(draft.birthYear)) ? Number(draft.birthYear) : Number(suggestedAnswers(thisYear).birthYear);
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

  // Optional: empty is fine, a typed one must be a length the server keeps (the step's own check, `stepComplete`).
  const waist =
    draft.healthConsent === 'granted' ? (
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

  // Continue is grey for a reason the user cannot see: when sex is the only thing missing, it is said and the choices are outlined.
  const onlySex = draft.sex === null && stepComplete('about', { ...draft, sex: 'MALE' }, system, thisYear);
  return (
    <StepFrame step="about" title={t('onboarding.about.title')} why={t('onboarding.about.why')} hint={onlySex ? t('onboarding.about.pickSex') : undefined}>
      <View style={styles.row}>
        <Chip label={t('onboarding.about.metric')} selected={metric} onPress={() => choose('METRIC')} />
        <Chip label={t('onboarding.about.imperial')} selected={!metric} onPress={() => choose('IMPERIAL')} />
      </View>
      <View style={styles.wheels}>
        <Wheel
          label={t('onboarding.about.height')}
          unit={metric ? t('units.cmUnit') : undefined}
          values={heightValues(system)}
          value={heightOnWheel(draft.height, system)}
          format={height}
          onChange={(value) => update({ height: heightFromWheel(value, system, draft.height) })}
        />
        {weight}
        <Wheel
          label={t('onboarding.about.born')}
          unit={t('onboarding.about.year')}
          values={years}
          value={year}
          format={String}
          onChange={(value) => update({ birthYear: String(value) })}
        />
      </View>
      <Text style={[styles.label, { color: color.muted }]}>{t('onboarding.about.sex')}</Text>
      <View style={styles.row}>
        <Chip label={t('onboarding.about.male')} selected={draft.sex === 'MALE'} needed={onlySex} onPress={() => update({ sex: 'MALE' })} />
        <Chip label={t('onboarding.about.female')} selected={draft.sex === 'FEMALE'} needed={onlySex} onPress={() => update({ sex: 'FEMALE' })} />
      </View>
      {waist}
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  wheels: { flexDirection: 'row', gap: tokens.space.sm },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
});
