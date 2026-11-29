/**
 * A program from a PDF or a photo (K-1283, ADR-099): read on the phone, check the names and unread lines, then edit the
 * days. Own moves stay pending until the program is confirmed. Both entry points share this preview and the editor.
 */
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { components } from '@/api/schema';
import { Button } from '@/components/Button';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import type { useSaveOwnProgram } from '@/onboarding/useSendOwnProgram';
import { useAppServices } from '@/services/ServicesProvider';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { ProgramEditor } from '@/train/ProgramEditor';
import { type EditedDay, newDay, nextDayId, ownProgramOf, pendingIn, pendingMove } from '@/train/programEdit';
import { repCount, repsText } from '@/train/reps';
import type { Move } from '@/train/trainData';

import { documentDraft, matchDocument } from './documentDraft';
import type { DocumentSource } from './documentFile';
import { readDocument } from './documentRead';
import type { DocumentRead, ReadMove } from './documentText';
import { namesFor, sameName } from './draft';
import { MoveRow } from './MoveRow';

type Own = components['schemas']['NewCustomExercise'];
type Stage =
  | { kind: 'start' | 'unavailable' | 'unreadable' | 'nothing' }
  | { kind: 'moves'; read: DocumentRead; matched: ReturnType<typeof matchDocument>; revision: number };
type Props = {
  mode: 'onboarding' | 'replace';
  save: ReturnType<typeof useSaveOwnProgram>;
  children: (body: ReactNode, actions: ReactNode) => ReactNode;
};

export function DocumentImport({ mode, save, children }: Props) {
  const { api, readDocument: document, training } = useAppServices();
  const { color } = useTheme();
  const [catalog, setCatalog] = useState<Move[] | 'failed' | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'start' });
  const [reading, setReading] = useState(false);
  const picking = useRef(false);
  const [choices, setChoices] = useState(new Map<string, string | null>());
  const [leftOut, setLeftOut] = useState(new Set<string>());
  const [answered, setAnswered] = useState(new Map<string, Own>());
  const [added, setAdded] = useState(new Map<string, Own>());
  const [days, setDays] = useState<EditedDay[] | null>(null);

  useEffect(() => {
    void Promise.all([training.read(api), training.own(api)]).then(
      ([data, own]) => setCatalog(data.exercises.state === 'ready' ? [...data.exercises.value, ...own] : 'failed'),
      () => setCatalog('failed'),
    );
  }, [api, training]);

  const pick = async (from: DocumentSource) => {
    if (picking.current || !Array.isArray(catalog)) return;
    picking.current = true;
    setReading(true);
    try {
      const text = await document.pick(from);
      if (text === null) return;
      if (typeof text === 'string') return setStage({ kind: text });
      const read = readDocument(text);
      const matched = matchDocument(read, catalog);
      const sure = new Map(matched.map((m) => [m.name, m.sure]));
      if (read.days.length === 0 && documentDraft(read, sure, new Set()).kind === 'nothing') return setStage({ kind: 'nothing' });
      setChoices(sure);
      setLeftOut(new Set());
      setAnswered(new Map());
      setStage({ kind: 'moves', read, matched, revision: stage.kind === 'moves' ? stage.revision + 1 : 0 });
    } catch {
      setStage({ kind: 'unreadable' });
    } finally {
      picking.current = false;
      setReading(false);
    }
  };

  const note = (key: string) => <Text style={[styles.text, { color: color.text }]}>{t(key)}</Text>;
  const replaces = mode === 'replace' ? note('programDocument.replaces') : null;
  const pickDisabled = reading || !Array.isArray(catalog);
  const readStatus = reading ? note('programDocument.reading') : null;
  const another = (variant: 'primary' | 'secondary') => (
    <Button label={t('onboarding.programImport.chooseAnother')} variant={variant} disabled={pickDisabled} onPress={() => void pick('file')} />
  );

  if (stage.kind !== 'moves') {
    const start = stage.kind === 'start';
    const canType = stage.kind === 'nothing' && mode === 'onboarding';
    const catalogNote = catalog === null ? note('import.loadingMoves') : catalog === 'failed' ? note('import.noMoves') : null;
    const pickActions = start ? (
      <>
        <Button label={t('programDocument.chooseFile')} disabled={pickDisabled} onPress={() => void pick('file')} />
        <Button label={t('programDocument.choosePhoto')} variant="secondary" disabled={pickDisabled} onPress={() => void pick('photo')} />
      </>
    ) : another('primary');
    const typeInstead = canType ? (
      <Button label={t('onboarding.own.type.title')} variant="secondary" disabled={reading} onPress={() => router.replace('/onboarding/program-type')} />
    ) : null;
    return children(
      <>
        {note(`programDocument.${start ? 'intro' : stage.kind}`)}
        {start && note('programDocument.privacy')}
        {replaces}
        {catalogNote}
      </>,
      <View style={styles.group}>
        {readStatus}
        {pickActions}
        {typeInstead}
      </View>,
    );
  }

  const known = Array.isArray(catalog) ? catalog : [];
  if (days !== null) {
    const pending = new Map([...answered.values()].map((body) => [pendingMove(body).id, body] as const));
    const bodies = new Map([...pending, ...added]);
    const moves = [...known, ...[...bodies.values()].map(pendingMove)];
    const used = pendingIn(days);
    const build = (ids: string[]) => ownProgramOf(days, new Map(used.map((id, index) => [id, ids[index]])));
    const ready = build(used) !== null;
    const makeOwn = async (body: Own) => {
      const move = pendingMove(body);
      setAdded((before) => new Map(before).set(move.id, body));
      return move;
    };
    return children(
      <>
        <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>{t('programDocument.editTitle')}</Text>
        {note('programDocument.editWhy')}
        <ProgramEditor days={days} onChange={(change) => setDays((before) => before === null ? null : change(before))} moves={moves} makeOwn={makeOwn} />
      </>,
      <View style={styles.group}>
        {save.problem !== null && <ProblemText occurrence={save.occurrence} style={[styles.text, { color: color.text }]}>{save.problem}</ProblemText>}
        {save.saving && note('onboarding.programImport.saving')}
        <Button label={t('programDocument.confirm')} disabled={!ready || save.saving} busy={save.saving} onPress={() => void save.send(used.map((id) => bodies.get(id)!), build)} />
        <Button label={t('programDocument.backToMoves')} variant="secondary" disabled={save.saving} onPress={() => { save.clear(); setDays(null); }} />
      </View>,
    );
  }

  const { matched, read } = stage;
  const chooseAnother = another('secondary');
  const rows = read.days.flatMap((day) => day.rows.filter((row) => row.kind === 'move'));
  // The names still to be picked first, as first read (not as now chosen): a row the user answers does not jump away.
  const visible = [...matched.filter(({ sure }) => sure === null), ...matched.filter(({ sure }) => sure !== null)].filter(({ name }) => !leftOut.has(name));
  const ready = visible.every(({ name }) => choices.get(name) != null || answered.has(sameName(name)));
  const fileNames = matched.map(({ name }) => name);
  const byId = new Map(known.map((move) => [move.id, move]));
  const choose = (name: string, id: string | null) =>
    setChoices((before) => new Map([...before, ...namesFor(name, fileNames).map((spelling) => [spelling, id] as const)]));
  const changeOwn = (name: string) => setAnswered((before) => {
    const next = new Map(before);
    next.delete(sameName(name));
    return next;
  });
  const edit = () => {
    if (!ready || picking.current) return;
    const draft = documentDraft(read, choices, leftOut);
    setAdded(new Map());
    setDays(draft.kind === 'nothing' ? newDay([]) : draft.days.map(({ name, weekday, moves }) => ({
      id: nextDayId(), name, weekday,
      moves: moves.map((move) => ({
        exerciseId: 'exerciseId' in move ? move.exerciseId : pendingMove(answered.get(sameName(move.ownName))!).id,
        sets: move.sets, reps: move.reps,
      })),
    })));
  };
  return children(
    <>
      {replaces}
      <Text style={[styles.text, { color: color.text }]}>{t('programDocument.summary', { days: read.days.length, moves: rows.length })}</Text>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>{t('programDocument.movesTitle')}</Text>
      <View key={stage.revision} style={styles.group}>
        {visible.map((match) => {
          const { name } = match;
          const detail = moveDetail(rows.find((row) => row.name === name)!);
          const own = answered.get(sameName(name));
          const leave = (
            <Button label={t('onboarding.programImport.leaveOut')} accessibilityLabel={t('onboarding.programImport.leaveOutLabel', { name })}
              variant="text" size="touch" onPress={() => setLeftOut((before) => new Set([...before, ...namesFor(name, fileNames)]))} />
          );
          return own === undefined ? (
            <MoveRow key={name} matched={match} chosen={choices.get(name) ?? null} moves={known} byId={byId} detail={detail} leaveOut={leave}
              unmatched={t('onboarding.programImport.unmatched')} onPick={(id) => choose(name, id)} onOwnAnswered={(body) => {
                choose(name, null);
                setAnswered((before) => new Map(before).set(sameName(name), body));
              }} />
          ) : (
            <View key={name} style={[styles.answered, { borderColor: color.line }]}>
              <Text style={[styles.text, { color: color.text }]}>{own.name}</Text>
              <Text style={[styles.small, { color: color.textSecondary }]}>{detail}</Text>
              {note('onboarding.programImport.ownWaiting')}
              <Button label={t('onboarding.programImport.change')} accessibilityLabel={t('onboarding.programImport.changeLabel', { name })}
                variant="text" size="touch" onPress={() => changeOwn(name)} />
              {leave}
            </View>
          );
        })}
      </View>
      {rows.some((row) => row.effort !== undefined || row.superset !== undefined) && note('programDocument.effortNote')}
      <Unread read={read} choices={choices} leftOut={leftOut} />
    </>,
    <View style={styles.group}>
      {readStatus}
      {!ready && note('programDocument.waiting')}
      <Button label={t('programDocument.next')} disabled={!ready || reading} onPress={edit} />
      {chooseAnother}
    </View>,
  );
}

function moveDetail({ sets, reps, effort, superset }: ReadMove): string {
  const parts = [t('programDocument.detail', { sets, reps: repsText(reps) })];
  if (effort !== undefined) parts.push(t('programDocument.rir', { rir: repCount({ min: effort.rirMin, max: effort.rirMax }) }));
  if (superset !== undefined) parts.push(t('programDocument.superset'));
  return parts.join(' · ');
}

/** Keep unread lines under their own day, including days without a selected move and duplicates the draft sets aside. */
function Unread({ read, choices, leftOut }: { read: DocumentRead; choices: ReadonlyMap<string, string | null>; leftOut: ReadonlySet<string> }) {
  const { color } = useTheme();
  const groups = read.days.map((day, index) => {
    const name = day.heading ?? t('programEditor.defaultName', { number: index + 1 });
    const draft = documentDraft({ days: [day], unread: [] }, choices, leftOut);
    const lines = draft.kind === 'draft' ? draft.days[0].unread : day.rows.flatMap((row) => row.kind === 'unread' ? [row.text] : []);
    return { name, lines, index };
  }).filter(({ lines }) => lines.length > 0);
  if (groups.length === 0 && read.unread.length === 0) return null;
  // Each line marked as not read, as written: the user sees it was not taken in, and nothing was made of it (U3).
  const linesOf = (lines: string[]) =>
    lines.map((line, index) => (
      <View key={index} style={[styles.unread, { backgroundColor: color.accentSoft }]}>
        <Text style={[styles.text, { color: color.text }]}>{line}</Text>
      </View>
    ));
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>{t('programDocument.unreadTitle')}</Text>
      <Text style={[styles.text, { color: color.text }]}>{t('programDocument.unreadBody')}</Text>
      {groups.map(({ name, lines, index }) => (
        <View key={index} style={styles.group}>
          <Text style={[styles.label, { color: color.text }]}>{name}</Text>
          {linesOf(lines)}
        </View>
      ))}
      {linesOf(read.unread)}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  answered: { gap: tokens.space.sm, paddingVertical: tokens.space.sm, borderBottomWidth: tokens.border.hairline },
  heading: { ...tokens.face.display, fontSize: tokens.type.heading },
  unread: { borderRadius: tokens.radius.chip, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.xs },
  label: { fontSize: tokens.type.body, fontWeight: tokens.weight.semibold },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
});
