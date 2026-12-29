import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { workoutParams } from './params';
import { rirChoice } from './session';

/**
 * Reps left in the tank, under the set to do now and only on the sets that ask (repsLeftAsk.ts): 0, 1 or 2+, none picked until the
 * person picks one (9b; ADR-094 Ek 2 #1). It is answered before the tick and goes with the set, so a set already on its way to the
 * server is never changed for it. Left alone, the set goes without one. The plan's aim is said by the name, as its hint.
 */
export function RepsLeft({ aim, value, onPick }: { aim: number | null; value: number | null; onPick: (rir: number) => void }) {
  const { color } = useTheme();
  const last = workoutParams.rirChoices.length - 1;
  return (
    <View testID="rir-row" style={styles.row}>
      <Text accessibilityHint={aim === null ? undefined : t('workout.targetRir', { max: aim })} style={[styles.title, { color: color.muted }]}>
        {t('workout.rir.title')}
      </Text>
      {workoutParams.rirChoices.map((rir, i) => (
        <Chip key={rir} touch label={i === last ? t('workout.rir.more') : String(rir)} selected={value !== null && rirChoice(value) === rir} onPress={() => onPick(rir)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.xs, paddingVertical: tokens.space.xs },
  title: { flex: 1, fontSize: tokens.type.bodySmall },
});
