import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type WeighInWeek, callDayName, counterOf } from './weighInWeek';

type Props = { week: WeighInWeek; today: string };

/**
 * The week's weigh-ins in the hero block (ADR-089, ADR-111 Ek 1 #1): "N of 4" with a check once it is reached, a mark for each
 * weigh-in the call needs (filled as they come), one line that says what is left or why the first calls wait, and "Weigh in"
 * while today can still help. All of it the server's count and date (U1).
 */
export function WeighInCounter({ week, today }: Props) {
  const { color } = useTheme();
  const counter = counterOf(week, today);
  const spoken = t(counter.reached ? 'thisWeek.counter.labelReached' : 'thisWeek.counter.label', { count: counter.count, needed: counter.needed });
  // The title names its window: the 7 days up to the call, not Monday to Sunday (K-1521, O11).
  const title = t('thisWeek.counter.title', { day: callDayName(week.to) });
  // Built outside the JSX children (the raw-text guard reads them).
  const check = (
    <View testID="counter-reached">
      <SymbolView name="checkmark" size={tokens.type.bodySmall} tintColor={color.accentInk} weight="bold" />
    </View>
  );
  const weighIn = <Button label={t('thisWeek.counter.weighIn')} size="sm" onPress={() => router.push('/weigh-in')} />;
  return (
    <View testID="weigh-in-counter" style={[styles.frame, { borderTopColor: color.decisionLine }]}>
      <View accessible accessibilityLabel={spoken} style={styles.block}>
        {/* At a large text size the count goes under its title rather than past the card's edge (ADR-111 Ek 2). */}
        <View style={[styles.row, styles.wraps]}>
          <Text style={[styles.title, { color: color.decisionText }]}>{title}</Text>
          <View style={styles.row}>
            <Text style={[styles.number, { color: counter.reached ? color.accentInk : color.decisionText }]}>
              {t('thisWeek.counter.of', { count: counter.count, needed: counter.needed })}
            </Text>
            {counter.reached ? check : null}
          </View>
        </View>
        {/* The count as its weigh-ins (ADR-111 Ek 1 #1): one mark for each the call needs, filled as they come. Not the block's days:
            its week runs to the check-in day and would be a second week beside the strip's on the same screen. */}
        <View style={styles.pips}>
          {Array.from({ length: counter.needed }, (_, i) => (
            <View
              key={i}
              testID={`counter-pip-${i}`}
              style={[styles.pip, { backgroundColor: i < counter.count ? color.accentInk : color.decisionLine }]}
            />
          ))}
        </View>
      </View>
      <Text style={[styles.note, { color: color.decisionTextSecondary }]}>{t(counter.note.key, counter.note.vars)}</Text>
      {counter.showWeighIn ? <View style={styles.button}>{weighIn}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { gap: tokens.space.sm, borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.md, marginTop: tokens.space.sm },
  block: { gap: tokens.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: tokens.space.xs },
  title: { fontSize: tokens.type.bodySmall, fontWeight: tokens.weight.semibold, flexShrink: 1 },
  wraps: { flexWrap: 'wrap' },
  // Secondary to the call above it (ADR-111 Ek 1 #5).
  number: { ...tokens.face.displayBold, fontSize: tokens.type.body },
  pips: { flexDirection: 'row', gap: tokens.space.xs },
  pip: { flex: 1, height: tokens.space.sm, borderRadius: tokens.radius.track },
  note: { fontSize: tokens.type.bodySmall },
  button: { alignSelf: 'flex-start' },
});
