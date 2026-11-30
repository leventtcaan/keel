/**
 * An own move's open questions, on its row (K-1283, ADR-099 Ek 2 #4; K-1383, ADR-180 #4): the same two plain questions as
 * adding a move by hand, where it is felt and what is moved, each asked only when the name's words did not answer it. Each
 * answer is one tap on a chip, heard as its question and its answer ("Where do you feel it? Abs and core"); the rest (joints,
 * load, equipment, sides, muscles) is worked out from the two.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Chip } from '@/components/Chip';
import { t } from '@/copy';
import { MOVE_WITH, regionsOf } from '@/train/ownAnswers';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type DocumentProgram, setOwnField } from './documentProgram';
import type { OwnGuess } from './ownMoveGuess';

type Props = {
  moveKey: string;
  own: OwnGuess;
  onChange: (change: (p: DocumentProgram) => DocumentProgram) => void;
};

export function DocumentOwnQuestions({ moveKey, own, onChange }: Props) {
  const { color } = useTheme();
  const ask = (question: string, chips: { label: string; chosen: boolean; set: () => void }[]): ReactNode => (
    <View style={styles.question}>
      <Text style={[styles.text, { color: color.text }]}>{question}</Text>
      <View style={styles.chips}>
        {chips.map(({ label, chosen, set }) => (
          <Chip key={label} label={label} accessibilityLabel={`${question} ${label}`} selected={chosen} touch onPress={set} />
        ))}
      </View>
    </View>
  );
  // Asked while missing, and kept on the screen once answered here (state read), so the answer stays changeable.
  const where =
    own.region.state === 'inferred'
      ? null
      : ask(
          t('addMove.own.where'),
          regionsOf().map((region) => ({
            label: t(`addMove.own.region.${region}`),
            chosen: own.region.value === region,
            set: () => onChange((p) => setOwnField(p, moveKey, 'region', region)),
          })),
        );
  const what =
    own.moveWith.state === 'inferred'
      ? null
      : ask(
          t('addMove.own.with'),
          MOVE_WITH.map((moveWith) => ({
            label: t(`addMove.own.moveWith.${moveWith}`),
            chosen: own.moveWith.value === moveWith,
            set: () => onChange((p) => setOwnField(p, moveKey, 'moveWith', moveWith)),
          })),
        );
  return (
    <View style={styles.group}>
      {where}
      {what}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  question: { gap: tokens.space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  text: { fontSize: tokens.type.bodySmall },
});
