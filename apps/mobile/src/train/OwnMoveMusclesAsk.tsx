/**
 * An own move made before 1.0.2 names no muscles, so the engine and Progress cannot read it (K-1384, ADR-180 #5): once, a calm
 * line under its sets asks where it is felt, in the plain regions of Add a move. One tap answers it (the move then counts for
 * those muscles and takes its targets); "Not now" lets it be, and it is not asked again either way.
 */
import { ScrollView, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type Region, regionsOf } from './ownAnswers';

type Props = { name: string; onAnswer: (region: Region) => void; onDismiss: () => void };

export function OwnMoveMusclesAsk({ name, onAnswer, onDismiss }: Props) {
  const { color } = useTheme();
  const question = t('addMove.own.whereFor', { name });
  return (
    <View testID="own-muscles-ask" style={[styles.box, { backgroundColor: color.tintDay }]}>
      <Text style={[styles.text, { color: color.text }]}>{question}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {regionsOf().map((region) => (
          <Chip
            key={region}
            label={t(`addMove.own.region.${region}`)}
            accessibilityLabel={`${question} ${t(`addMove.own.region.${region}`)}`}
            touch
            onPress={() => onAnswer(region)}
          />
        ))}
      </ScrollView>
      <Button label={t('addMove.own.notNow')} variant="text" size="touch" onPress={onDismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.card },
  text: { fontSize: tokens.type.bodySmall },
  chips: { gap: tokens.space.sm },
});
