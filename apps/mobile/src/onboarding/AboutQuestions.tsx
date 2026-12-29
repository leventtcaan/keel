import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { WordChoice } from '@/components/WordChoice';
import { t } from '@/copy';
import { formatPlain } from '@/copy/format';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { INCHES_PER_FOOT, type UnitSystem, weightNumber } from '@/units/units';

import { type Draft, heightCm } from './draft';
import { Wheel } from './Wheel';
import {
  heightForUnits,
  heightFromWheel,
  heightOnWheel,
  heightValues,
  weightOnWheel,
  weightValues,
  yearOnWheel,
  yearValues,
} from './wheels';

type Props = {
  draft: Draft;
  update: (patch: Partial<Draft>) => void;
  system: UnitSystem;
  onSystem: (next: UnitSystem) => void;
  /** With the health data consent only (ADR-030 #25), and only while no weight is known. */
  asksWeight: boolean;
  /** The sex is the one thing still missing: its choices are outlined. */
  needSex: boolean;
};

/**
 * Height, weight, year of birth and sex, with the units they are said in: onboarding's about you, and the same questions for an
 * account whose health data consent came later (app/finish-profile.tsx).
 */
export function AboutQuestions({ draft, update, system, onSystem, asksWeight, needSex }: Props) {
  const { color } = useTheme();
  const largeText = useWindowDimensions().fontScale >= tokens.stackFromScale;
  const metric = system === 'METRIC';
  const thisYear = new Date().getFullYear();

  // A weight already set is cleared: 84 picked as kg must not quietly become 84 lb. A height answered is the same height in
  // the other units, still answered.
  const choose = (next: UnitSystem) => {
    if (next !== system) update({ weight: '', waist: '', height: heightForUnits(draft.height, system) });
    onSystem(next);
  };

  const height = (value: number) =>
    metric
      ? String(value)
      : t('units.feetInches', { feet: Math.floor(value / INCHES_PER_FOOT), inches: value % INCHES_PER_FOOT });
  // Built outside the JSX below (the raw-text guard reads JSX children).
  const weight =
    asksWeight ? (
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

  return (
    <>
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
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  wheels: { flexDirection: 'row', gap: tokens.space.sm },
  spare: { flex: 1 },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
});
