/**
 * A move the catalog does not have (K-1382, ADR-180 #4; replaces OwnMoveForm's four technical questions): the moves alike
 * first, picked rather than made again; then at most two questions in plain words, each started from the name when its
 * words answer it (changeable): where it is felt and what is moved. The rest is worked out (ownAnswers.ts) and said in one
 * small line, with Change for one joint or several and one side at a time. Saved on the server, online, one clientId until
 * kept (ADR-024); the phone shows what the server answered.
 */
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Text } from '@/components/Text';
import { ProblemText, useProblem } from '@/components/ProblemText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { newClientId } from '@/sync/send';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';

import { findMoves } from './moves';
import { MOVE_WITH, type MoveWith, type Region, moveWithOf, regionOf, regionsOf, workedOut } from './ownAnswers';
import type { SaveOutcome } from './OwnMoveForm';
import { workoutParams as P } from './params';
import { exerciseName } from './program';
import type { Move } from './trainData';

type Schemas = components['schemas'];

type Props = {
  name: string;
  /** The moves not in the day yet: the ones alike are offered before anything is made again. */
  catalog: Move[];
  onPick: (exerciseId: string) => void;
  onSave: (body: Schemas['NewCustomExercise']) => Promise<SaveOutcome>;
  onBack: () => void;
};

export function OwnMoveQuestions({ name: typed, catalog, onPick, onSave, onBack }: Props) {
  const { color } = useTheme();
  const [name, setName] = useState(typed);
  const [region, setRegion] = useState<Region | null>(regionOf(typed) ?? null);
  const [moveWith, setMoveWith] = useState<MoveWith | null>(moveWithOf(typed) ?? null);
  const [kind, setKind] = useState<Schemas['NewCustomExercise']['kind'] | null>(null);
  const [oneSide, setOneSide] = useState<boolean | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem, occurrence] = useProblem();
  const clientId = useRef<string | null>(null);
  const saving = useRef(false);
  const worked = workedOut({ name, region, moveWith });
  const body = worked === null ? null : { ...worked.body, ...(kind === null ? {} : { kind }), ...(oneSide === null ? {} : { unilateral: oneSide }) };
  const similar = findMoves(name, catalog);
  const named = new Map(catalog.map((m) => [m.id, m]));

  const save = async () => {
    if (body === null || saving.current) return;
    saving.current = true;
    setBusy(true);
    const id = (clientId.current ??= newClientId());
    const outcome = await onSave({ ...body, clientId: id });
    saving.current = false;
    setBusy(false);
    setProblem(outcome === 'saved' ? null : t(`ownMove.${outcome}`));
  };

  const chips = <T extends string>(key: string, options: readonly T[], label: (o: T) => string, on: T | null, pick: (o: T) => void) => (
    <View style={styles.question}>
      <Text style={[styles.heading, { color: color.text }]}>{t(key)}</Text>
      <View style={styles.chips}>
        {options.map((o) => (
          <Chip key={o} label={label(o)} accessibilityLabel={`${t(key)} ${label(o)}`} selected={on === o} touch onPress={() => pick(o)} />
        ))}
      </View>
    </View>
  );
  const line =
    body === null || worked === null
      ? null
      : t('addMove.own.worked', {
          muscle: t(`demo.muscle.${worked.muscles[0]}`),
          equipment: t(`ownMove.equipments.${body.equipment}`),
          joints: t(`addMove.own.joints.${body.kind}`),
          sides: t(body.unilateral ? 'addMove.own.sides.one' : 'addMove.own.sides.both'),
        });
  const details =
    body === null || !changing ? null : (
      <View style={styles.question}>
        <View style={styles.chips}>
          {(['ISOLATION', 'COMPOUND'] as const).map((k) => (
            <Chip key={k} label={t(`addMove.own.joints.${k}`)} selected={body.kind === k} touch onPress={() => setKind(k)} />
          ))}
        </View>
        <View style={styles.chips}>
          {[false, true].map((one) => (
            <Chip
              key={String(one)}
              label={t(one ? 'addMove.own.sides.one' : 'addMove.own.sides.both')}
              selected={body.unilateral === one}
              touch
              onPress={() => setOneSide(one)}
            />
          ))}
        </View>
      </View>
    );

  // Built outside the JSX children (the raw-text guard reads them).
  const worked_ =
    line === null ? null : (
      <View style={styles.worked}>
        <Text style={[styles.small, styles.grow, { color: color.textSecondary }]}>{line}</Text>
        <Button label={t('addMove.own.change')} variant="text" size="touch" onPress={() => setChanging(!changing)} />
      </View>
    );

  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('addMove.own.title')}
      </Text>
      <TextField label={t('ownMove.name')} value={name} onChangeText={setName} maxLength={P.ownMoveNameMaxChars} />
      {similar.length > 0 && <Text style={[styles.small, { color: color.muted }]}>{t('addMove.own.similar')}</Text>}
      {similar.length > 0 && (
        <View style={styles.chips}>
          {similar.map((m) => (
            <Chip key={m.id} label={exerciseName(m.id, named)} accessibilityLabel={t('workout.add.pick', { name: exerciseName(m.id, named) })} touch onPress={() => onPick(m.id)} />
          ))}
        </View>
      )}
      {chips('addMove.own.where', regionsOf(), (r) => t(`addMove.own.region.${r}`), region, setRegion)}
      {chips('addMove.own.with', MOVE_WITH, (w) => t(`addMove.own.moveWith.${w}`), moveWith, setMoveWith)}
      {worked_}
      {details}
      {problem !== null && (
        <ProblemText style={[styles.small, { color: color.text }]} occurrence={occurrence}>
          {problem}
        </ProblemText>
      )}
      <Button label={t('addMove.own.continue')} onPress={() => void save()} disabled={body === null || busy} />
      <Button label={t('addMove.back')} variant="text" size="touch" onPress={onBack} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: tokens.space.lg },
  title: { ...tokens.face.display, fontSize: tokens.type.heading },
  question: { gap: tokens.space.sm },
  heading: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
  worked: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  grow: { flex: 1 },
  small: { fontSize: tokens.type.bodySmall },
});
