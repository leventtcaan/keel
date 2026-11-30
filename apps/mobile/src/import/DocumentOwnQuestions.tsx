/**
 * An own move's open questions, on its row (K-1283, ADR-099 Ek 2 #4): what kind of move, what is lifted, and for the body
 * whether weight is added. Each answer is one tap on a chip; a question a word of the name answered is not asked. A chip is
 * heard as its question and its answer ("What kind of move? Several joints (like a squat)").
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import type { components } from '@/api/schema';
import { Chip } from '@/components/Chip';
import { t } from '@/copy';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { type DocumentProgram, setOwnField } from './documentProgram';
import type { OwnGuess } from './ownMoveGuess';

type Own = components['schemas']['NewCustomExercise'];
const KINDS: Own['kind'][] = ['COMPOUND', 'ISOLATION'];
const EQUIPMENTS: Own['equipment'][] = ['BARBELL', 'DUMBBELL', 'MACHINE', 'CABLE', 'PLATE_LOADED', 'BODYWEIGHT'];

type Props = {
  moveKey: string;
  own: OwnGuess;
  onChange: (change: (p: DocumentProgram) => DocumentProgram) => void;
};

export function DocumentOwnQuestions({ moveKey, own, onChange }: Props) {
  const { color } = useTheme();
  const askKind = own.kind.state === 'missing';
  const askEquipment = own.equipment.state === 'missing';
  const body = own.equipment.value === 'BODYWEIGHT' && own.equipment.state === 'read';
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
  return (
    <View style={styles.group}>
      {askKind &&
        ask(
          t('ownMove.kind'),
          KINDS.map((kind) => ({
            label: t(`ownMove.kinds.${kind}`),
            chosen: false,
            set: () => onChange((p) => setOwnField(p, moveKey, 'kind', kind)),
          })),
        )}
      {askEquipment &&
        ask(
          t('ownMove.equipment'),
          EQUIPMENTS.map((equipment) => ({
            label: t(`ownMove.equipments.${equipment}`),
            chosen: false,
            // What is lifted says the load too: a weight, or the body (the next question asks whether weight is added).
            set: () =>
              onChange((p) =>
                setOwnField(setOwnField(p, moveKey, 'equipment', equipment), moveKey, 'load', equipment === 'BODYWEIGHT' ? 'BODYWEIGHT' : 'EXTERNAL'),
              ),
          })),
        )}
      {body &&
        ask(t('ownMove.added'), [
          {
            label: t('ownMove.addedYes'),
            chosen: own.load.value === 'BODYWEIGHT_PLUS_EXTERNAL',
            set: () => onChange((p) => setOwnField(p, moveKey, 'load', 'BODYWEIGHT_PLUS_EXTERNAL')),
          },
          {
            label: t('ownMove.no'),
            chosen: own.load.value === 'BODYWEIGHT',
            set: () => onChange((p) => setOwnField(p, moveKey, 'load', 'BODYWEIGHT')),
          },
        ])}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  question: { gap: tokens.space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  text: { fontSize: tokens.type.bodySmall },
});
