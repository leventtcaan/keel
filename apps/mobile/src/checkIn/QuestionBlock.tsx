import { StyleSheet, View } from 'react-native';

import { choiceKey, type Question, SCALE } from '@/checkIn/checkIn';
import { Chip } from '@/components/Chip';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { useUnits } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

/** One question the server asks this week, why it is asked, and its answers (U9). */
export function QuestionBlock({ question, pick, onPick }: { question: Question; pick: string | undefined; onPick: (pick: string) => void }) {
  const { color } = useTheme();
  const units = useUnits();
  let answer;
  switch (question.format) {
    case 'CHOICE':
      answer = (question.choices ?? []).map((choice) => (
        <Chip key={choice} label={t(choiceKey(question.kind, choice))} selected={pick === choice} touch onPress={() => onPick(choice)} />
      ));
      break;
    case 'SCALE_1_10':
      answer = SCALE.map((n) => (
        <Chip
          key={n}
          label={String(n)}
          accessibilityLabel={t('checkIn.screen.scaleSpoken', { n })}
          selected={pick === String(n)}
          touch
          onPress={() => onPick(String(n))}
        />
      ));
      break;
    case 'CENTIMETRES':
      answer = (
        <TextField
          label={t(units === 'IMPERIAL' ? 'checkIn.screen.inches' : 'checkIn.screen.centimetres')}
          value={pick ?? ''}
          onChangeText={onPick}
          keyboardType="decimal-pad"
        />
      );
      break;
  }
  return (
    <View style={[styles.question, { borderTopColor: color.line }]}>
      <Text style={[styles.asked, { color: color.text }]}>{t(question.copyKey)}</Text>
      <Text style={[styles.small, { color: color.muted }]}>{t(question.reasonCopyKey)}</Text>
      <View style={styles.answers}>{answer}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: tokens.type.bodySmall },
  asked: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  question: { borderTopWidth: tokens.border.hairline, paddingTop: tokens.space.md, gap: tokens.space.sm },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
