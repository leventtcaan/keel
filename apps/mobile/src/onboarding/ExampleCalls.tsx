/**
 * The welcome's example calls (prototype #welcome): the kind of call the app makes each Monday, one at a time in the
 * decision block, in the shape of This week's own call (its ground and ring, K-1558). They turn once, each shown for
 * welcome_example_ms, and rest on the first: no endless motion. With Reduce Motion on, the first stays. Never "2 days, not 3": the engine does not propose fewer than three days
 * (ADR-071 #8). With `onOpen` the block is a button with the arrow of a block that opens: the example calls made on example
 * weeks (ADR-281), with no new word on the welcome screen (its budget is 25).
 */
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DecisionBlock } from '@/components/DecisionBlock';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';

import { onboardingParams } from './params';

export const EXAMPLE_CALLS = [
  'welcome.examples.hold',
  'welcome.examples.rep',
  'welcome.examples.lighter',
  'welcome.examples.eat',
] as const;

export function ExampleCalls({ onOpen }: { onOpen?: () => void } = {}) {
  const { color } = useTheme();
  const reduce = useReduceMotion();
  // How many turns have been taken; after a full round, the first shows again and they rest.
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    if (reduce || turns >= EXAMPLE_CALLS.length) return;
    const next = setTimeout(() => setTurns((taken) => taken + 1), onboardingParams.welcomeExampleMs);
    return () => clearTimeout(next);
  }, [reduce, turns]);
  const shown = reduce ? EXAMPLE_CALLS[0] : EXAMPLE_CALLS[turns % EXAMPLE_CALLS.length];
  if (onOpen === undefined) return <DecisionBlock hero eyebrow={t('welcome.examplesLabel')} title={t(shown)} />;
  const arrow = (
    <View testID="examples-open" style={styles.arrow}>
      <SymbolView name="chevron.right" size={tokens.type.body} tintColor={color.decisionText} weight="bold" />
    </View>
  );
  return (
    <DecisionBlock
      hero
      eyebrow={t('welcome.examplesLabel')}
      title={t(shown)}
      aside={arrow}
      onPress={onOpen}
      pressLabel={t('welcome.examplesSaid', { label: t('welcome.examplesLabel'), call: t(shown) })}
      pressHint={t('welcome.examplesHint')}
    />
  );
}

const styles = StyleSheet.create({
  arrow: { alignItems: 'flex-end', justifyContent: 'center' },
});
