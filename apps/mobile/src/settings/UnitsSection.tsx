import { StyleSheet } from 'react-native';

import { Text } from '@/components/Text';
import { ProblemText } from '@/components/ProblemText';
import { WordChoice } from '@/components/WordChoice';
import { t } from '@/copy';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import type { UnitSystem } from '@/units/units';

import { Section } from './Section';
import { useAction } from './useAction';

const SYSTEMS: { value: UnitSystem; key: string; short: string }[] = [
  { value: 'METRIC', key: 'settings.units.metric', short: 'settings.units.metricShort' },
  { value: 'IMPERIAL', key: 'settings.units.imperial', short: 'settings.units.imperialShort' },
];

/** The unit system, stored on the profile (K-310): a choice that does not reach the server is not half-made. */
export function UnitsSection() {
  const { units } = useAppServices();
  const system = useUnits();
  const { color } = useTheme();
  const { problem, run } = useAction();
  const choose = (next: UnitSystem) => void run(() => units.set(next).then(() => undefined), {}, 'settings.units.failed');
  return (
    <Section title={t('settings.units.title')}>
      <WordChoice options={SYSTEMS.map((s) => ({ value: s.value, label: t(s.short), spoken: t(s.key) }))} value={system} onChange={choose} />
      {problem === null ? (
        <Text style={[styles.note, { color: color.muted }]}>{t('settings.units.note')}</Text>
      ) : (
        <ProblemText style={[styles.note, { color: color.text }]}>{problem}</ProblemText>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  // On the page's edge as the labels above it (K-1363: the paper has no card to sit 4 pt in from).
  note: { fontSize: tokens.type.label },
});
