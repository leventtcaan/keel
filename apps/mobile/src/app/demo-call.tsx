import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DecisionBlock } from '@/components/DecisionBlock';
import { ModalClose } from '@/components/ModalClose';
import { OptionCard } from '@/components/OptionCard';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { formatNumber } from '@/copy/format';
import { DEMO_CALLS, type DemoCall } from '@/demo/demoCalls';
import { useUnits } from '@/services/ServicesProvider';
import { countStep } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { formatWeight } from '@/units/units';

/**
 * An example call before sign-in (ADR-281): three example weeks, and for the one picked the call the engine makes on it, in the
 * real call's own words: its label, its title and body, and the rule that decided. The weeks and the call are a golden
 * journey's (demo/demoCalls.ts), never worked out here. "Close" goes back to the welcome screen, where Sign in with Apple is.
 * Opening it is counted once per install with no account (ADR-280 #3).
 */
/** A step as it is read: "+250", "−500" (the minus sign, not a hyphen), in the language's digits. */
const signed = (value: number): string => `${value < 0 ? '\u2212' : '+'}${formatNumber(Math.abs(value))}`;

export default function DemoCallScreen() {
  const { color } = useTheme();
  const units = useUnits();
  const [picked, setPicked] = useState<DemoCall>(DEMO_CALLS[0]);

  useEffect(() => {
    countStep('DEMO_CALL_VIEWED');
  }, []);

  const call = `decision.${picked.call}`;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
      <ModalClose title={t('demoCall.title')} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[styles.lead, { color: color.textSecondary }]}>{t('whatIf.example')}</Text>
        <View style={styles.cases} accessibilityRole="radiogroup" accessibilityLabel={t('demoCall.pick')}>
          <Text style={[styles.label, { color: color.muted }]}>{t('demoCall.pick')}</Text>
          {DEMO_CALLS.map((demo) => (
            <OptionCard key={demo.id} title={t(`demoCall.case.${demo.id}`)} selected={demo.id === picked.id} onPress={() => setPicked(demo)} />
          ))}
        </View>
        <View style={styles.weeks}>
          <Text style={[styles.label, { color: color.muted }]}>{t('demoCall.weeks')}</Text>
          <View style={styles.weekRow}>
            {picked.weeksKg.map((kg, i) => {
              const week = t('demoCall.week', { n: i + 1 });
              const weight = formatWeight(kg, units);
              return (
                <View key={i} style={styles.week} accessible accessibilityLabel={t('demoCall.weekSaid', { week, weight })}>
                  <Text style={[styles.weekName, { color: color.muted }]}>{week}</Text>
                  <Text style={[styles.weekValue, { color: color.text }]}>{weight}</Text>
                </View>
              );
            })}
          </View>
        </View>
        <DecisionBlock flush eyebrow={t(`${call}.label`)} title={t(`${call}.${picked.reason}.title`)}>
          <Text style={[styles.text, { color: color.text }]}>{t(`${call}.${picked.reason}.body`)}</Text>
          {picked.kcalStep !== undefined && (
            <Text style={[styles.step, { color: color.text }]}>{t('demoCall.kcalStep', { kcal: signed(picked.kcalStep) })}</Text>
          )}
        </DecisionBlock>
        <View style={styles.rule}>
          <Text style={[styles.label, { color: color.muted }]}>{t('demoCall.why')}</Text>
          <Text style={[styles.text, { color: color.text }]}>{t(`decision.rule.${picked.reason}`)}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { paddingHorizontal: tokens.space.lg, paddingBottom: tokens.space.xl, gap: tokens.space.lg },
  lead: { fontSize: tokens.type.bodySmall },
  cases: { gap: tokens.space.sm },
  label: { fontSize: tokens.type.label, fontWeight: tokens.weight.semibold },
  weeks: { gap: tokens.space.sm },
  // Three to a row: five or six weeks make two even rows, never one week alone on a second line.
  weekRow: { flexDirection: 'row', flexWrap: 'wrap', rowGap: tokens.space.md },
  week: { width: '33.33%', gap: tokens.space.xs },
  weekName: { fontSize: tokens.type.label },
  weekValue: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  text: { fontSize: tokens.type.body },
  step: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  rule: { gap: tokens.space.xs },
});
