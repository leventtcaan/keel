/**
 * A program from a PDF or a photo, on one screen (K-1283, ADR-099 Ek 2, direction B "day tabs"): the document is read on
 * the phone straight into the program, a chip per day, the open day's rows to change in place; only what is missing holds
 * "Use this program". Own moves stay unmade until it is used. Onboarding and Edit program share this: the route gives the
 * frame (a body and a dock) and where a kept program leads.
 */
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { ProblemText } from '@/components/ProblemText';
import { t } from '@/copy';
import type { useSaveOwnProgram } from '@/onboarding/useSendOwnProgram';
import { useAppServices } from '@/services/ServicesProvider';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { workoutParams } from '@/train/params';
import type { Move } from '@/train/trainData';

import { DocumentDay } from './DocumentDay';
import { DocumentDayTabs } from './DocumentDayTabs';
import { ImportStart } from './ImportStart';
import type { DocumentSource } from './documentFile';
import { type Blocker, type DocumentProgram, blockers, buildProgram, toSave } from './documentProgram';
import { readDocument } from './documentRead';
import { moveRowsOf } from './documentView';

type Problem = 'unavailable' | 'unreadable' | 'nothing';
type Props = {
  mode: 'onboarding' | 'replace';
  save: ReturnType<typeof useSaveOwnProgram>;
  children: (body: ReactNode, actions: ReactNode) => ReactNode;
};

let counter = 0;
const newId = () => `row-${++counter}`;

/** The first thing the program waits on, as a sentence. */
function sentence(p: DocumentProgram, blocker: Blocker): string | null {
  switch (blocker.kind) {
    case 'missing':
    case 'ownMissing':
      return t('programDocument.fillFirst');
    case 'emptyDay':
      return t('programDocument.emptyDay', {
        day: p.days.find((day) => day.id === blocker.dayId)?.name.value ?? '',
      });
    case 'weekdayTwice':
      return t('programDocument.weekdayTwice', {
        weekday: t(`programEditor.weekdayName.${blocker.weekday}`),
      });
    case 'noName':
      return t('programDocument.noName');
    case 'dayFull':
      return t('programDocument.dayFull', {
        day: p.days.find((day) => day.id === blocker.dayId)?.name.value ?? '',
        count: workoutParams.programDayMovesMax,
      });
    case 'noDay':
      return null;
  }
}

export function DocumentImport({ mode, save, children }: Props) {
  const { api, readDocument: document, training } = useAppServices();
  const { color } = useTheme();
  const [catalog, setCatalog] = useState<Move[] | 'failed' | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [program, setProgram] = useState<DocumentProgram | null>(null);
  const [openId, setOpenId] = useState('');
  const [reading, setReading] = useState(false);
  const picking = useRef(false);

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
      if (typeof text === 'string') {
        track('PROGRAM_DOCUMENT_READ', { outcome: 'FAILED' });
        return setProblem(text);
      }
      const built = buildProgram(readDocument(text), catalog, newId);
      save.clear();
      // Nothing in it: said; a program already open stays (its edits are not thrown away for a file with none).
      if (built.days.every((day) => moveRowsOf(day).length === 0) || built.days.length === 0) {
        track('PROGRAM_DOCUMENT_READ', { outcome: 'EMPTY' });
        return setProblem('nothing');
      }
      track('PROGRAM_DOCUMENT_READ', { outcome: 'SUCCESS' });
      setProblem(null);
      setProgram(built);
      setOpenId(built.days[0].id);
    } catch {
      track('PROGRAM_DOCUMENT_READ', { outcome: 'FAILED' });
      setProblem('unreadable');
    } finally {
      picking.current = false;
      setReading(false);
    }
  };

  const note = (text: string) => <Text style={[styles.text, { color: color.text }]}>{text}</Text>;
  const replaces = mode === 'replace' ? note(t('programDocument.replaces')) : null;
  const pickDisabled = reading || !Array.isArray(catalog);
  const readStatus = reading ? note(t('programDocument.reading')) : null;
  const another = (variant: 'primary' | 'secondary') => (
    <Button label={t('onboarding.programImport.chooseAnother')} variant={variant} disabled={pickDisabled} onPress={() => void pick('file')} />
  );

  if (program === null) {
    const start = problem === null;
    const catalogNote = catalog === null ? note(t('import.loadingMoves')) : catalog === 'failed' ? note(t('import.noMoves')) : null;
    const choose = start ? (
      <>
        <Button label={t('programDocument.chooseFile')} disabled={pickDisabled} onPress={() => void pick('file')} />
        <Button label={t('programDocument.choosePhoto')} variant="secondary" disabled={pickDisabled} onPress={() => void pick('photo')} />
      </>
    ) : (
      another('primary')
    );
    const canType = problem === 'nothing' && mode === 'onboarding';
    const typeInstead = canType ? (
      <Button label={t('onboarding.own.type.title')} variant="secondary" disabled={reading} onPress={() => router.replace('/onboarding/program-type')} />
    ) : null;
    const steps = ['step1', 'step2', 'step3'].map((key) => t(`programDocument.${key}`));
    // Before anything is chosen: how it works, the privacy line and, from Edit program, what it replaces (K-1517).
    const body = start ? (
      <ImportStart steps={steps} privacy={t('programDocument.privacy')} replaces={mode === 'replace' ? t('programDocument.replaces') : null}>
        {catalogNote}
      </ImportStart>
    ) : (
      <>
        {note(t(`programDocument.${problem}`))}
        {replaces}
        {catalogNote}
      </>
    );
    return children(
      body,
      <View style={styles.group}>
        {readStatus}
        {choose}
        {typeInstead}
      </View>,
    );
  }

  const known = Array.isArray(catalog) ? catalog : [];
  const byId = new Map(known.map((move) => [move.id, move]));
  const day = program.days.find((d) => d.id === openId) ?? program.days[0];
  const ready = toSave(program);
  const [first] = blockers(program);
  const waiting = first === undefined ? null : sentence(program, first);
  const change = (edit: (p: DocumentProgram) => DocumentProgram) => setProgram((before) => (before === null ? null : edit(before)));
  return children(
    <>
      {replaces}
      <DocumentDayTabs program={program} openId={day.id} onOpen={setOpenId} onChange={change} newId={newId} />
      <DocumentDay key={day.id} program={program} day={day} catalog={known} byId={byId} onChange={change} newId={newId} />
    </>,
    <View style={styles.group}>
      {readStatus}
      {problem !== null && note(t(`programDocument.${problem}`))}
      {waiting !== null && note(waiting)}
      {save.problem !== null && (
        <ProblemText occurrence={save.occurrence} style={[styles.text, { color: color.text }]}>
          {save.problem}
        </ProblemText>
      )}
      {save.saving && note(t('onboarding.programImport.saving'))}
      <Button
        label={t('programDocument.confirm')}
        disabled={ready === null || save.saving || reading}
        busy={save.saving}
        onPress={() => ready && void save.send(ready.own, ready.build, known)}
      />
      {another('secondary')}
    </View>,
  );
}

const styles = StyleSheet.create({
  group: { gap: tokens.space.sm },
  text: { fontSize: tokens.type.body },
});
