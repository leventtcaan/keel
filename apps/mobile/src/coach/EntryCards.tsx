import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { announce } from '@/components/ProblemText';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { onboardingParams } from '@/onboarding/params';
import { undoThrough } from '@/saved/undo';
import { useSaved } from '@/saved/saved';
import { useAppServices, useUnits } from '@/services/ServicesProvider';
import { newClientId } from '@/sync/send';
import { track } from '@/telemetry/track';
import { tokens } from '@/theme/tokens';
import { swapMove } from '@/train/changes';
import { recordCardio } from '@/train/cardioLog';
import { handOffSets } from '@/train/handedSets';
import { activeWorkout, type ActiveWorkout } from '@/train/workout';
import { formatLoad, formatWeight, parseLoadKg, type UnitSystem, weightInput } from '@/units/units';
import { handOffWeight } from '@/weighIn/handoff';

import { Card, Words } from './ActionCards';
import { remember, type Remembered } from './conversation';
import {
  type CardioDraft,
  type EntryDraft,
  type MemoryDraft,
  newSetsOf,
  newWeighInOf,
  type SetsDraft,
  type SetsPick,
  setGroups,
  swapOf,
  type SwapDraft,
  systemOf,
  type WeighInDraft,
  weighInKg,
} from './entryDrafts';

/** Where a draft is: still a draft, being saved, saved, or a save that failed (with what to say). */
type State = { at: 'draft' } | { at: 'saving' } | { at: 'saved'; said: string } | { at: 'failed'; said: string };

/**
 * The coach's other drafts as cards (ADR-277 #3, #8; K-1481), each in the look of the meal draft (ADR-094: the coral ground, the petrol
 * button). Save keeps it the way the app's own form does; Edit opens that form with it filled in. Nothing is written before Save.
 */
export function EntryCard({ draft, session }: { draft: EntryDraft; session?: string }) {
  switch (draft.kind) {
    case 'WEIGH_IN':
      return <WeighInCard draft={draft} />;
    case 'CARDIO':
      return <CardioCard draft={draft} />;
    case 'SETS':
      return <SetsCard exerciseId={draft.exerciseId} draft={draft} session={session} />;
    case 'SETS_PICK':
      return <SetsPickCard draft={draft} session={session} />;
    case 'SWAP':
      return <SwapCard draft={draft} />;
    case 'MEMORY':
      return <MemoryCard draft={draft} />;
  }
}

/**
 * A card's title: "… ready to save" while it is a draft, what Save said once it is saved (tour O38: a saved card kept saying it was
 * ready to save).
 */
const titleOf = (state: State, draft: string) => (state.at === 'saved' ? state.said : draft);

/** Save and Edit while it is a draft; nothing once it is saved (its title says so); a failure said above them. */
function Ways({ state, onSave, onEdit, saveLabel = t('coach.draft.save') }: { state: State; onSave: () => void; onEdit?: () => void; saveLabel?: string }) {
  if (state.at === 'saved') return null;
  const busy = state.at === 'saving';
  const problem = state.at === 'failed' ? <Words words={state.said} /> : null;
  const edit = onEdit === undefined ? null : <Button label={t('coach.draft.edit')} variant="secondary" onPress={onEdit} disabled={busy} />;
  return (
    <>
      {problem}
      <View style={styles.ways}>
        <Button label={saveLabel} onPress={onSave} busy={busy} disabled={busy} />
        {edit}
      </View>
    </>
  );
}

/** Says the state to VoiceOver as it changes, as the meal draft does. */
function said(state: State): State {
  if (state.at === 'saved' || state.at === 'failed') announce(state.said);
  return state;
}

/** A weigh-in (POST /v1/weigh-ins, MANUAL), saved as the weigh-in screen saves one: the queue, Apple Health when on, the banner with Undo. */
function WeighInCard({ draft }: { draft: WeighInDraft }) {
  const { api, queue, report, takeBack, healthWriting } = useAppServices();
  const units = useUnits();
  const saved = useSaved();
  const [state, setState] = useState<State>({ at: 'draft' });
  const kg = weighInKg(draft, units, onboardingParams.weighInMaxKg);
  const shown = kg === null ? String(draft.weight) : formatWeight(kg, systemOf(draft.unit, units));
  const save = async () => {
    if (state.at === 'saving' || state.at === 'saved') return;
    if (kg === null) return setState(said({ at: 'failed', said: t('coach.draft.weighIn.invalid') }));
    setState({ at: 'saving' });
    const weighIn = newWeighInOf(kg, new Date());
    try {
      await queue.record({ kind: 'weighIn', body: weighIn });
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      return setState(said({ at: 'failed', said: t('weighIn.saveFailed') }));
    }
    track('WEIGH_IN_LOGGED');
    void healthWriting.weighInSaved({ id: weighIn.clientId, kg, at: new Date(weighIn.measuredAt) });
    const health = healthWriting.shown('weighIns') === 'on';
    setState(said({ at: 'saved', said: t('coach.draft.weighIn.saved') }));
    saved({
      detail: formatWeight(kg, units),
      undo: undoThrough(
        () => takeBack(weighIn.clientId, async (id) => (await api.DELETE('/v1/weigh-ins/{id}', { params: { path: { id } } })).response.status),
        report,
        { said: t(health ? 'weighIn.undoneHealth' : 'weighIn.undoneSaid'), offline: t('weighIn.undoOffline'), failed: t('weighIn.undoFailed') },
      ),
    });
  };
  const edit = () => {
    if (kg !== null) handOffWeight(Number(weightInput(kg, units)));
    router.push('/weigh-in');
  };
  return (
    <Card id="weighIn" title={titleOf(state, t('coach.draft.weighIn.title'))}>
      <Words words={shown} strong />
      <Ways state={state} onSave={() => void save()} onEdit={edit} />
    </Card>
  );
}

/** Cardio (POST /v1/cardio-sessions, MANUAL, minutes only), kept through the one place a cardio record is made (recordCardio). */
function CardioCard({ draft }: { draft: CardioDraft }) {
  const { queue, report } = useAppServices();
  const [state, setState] = useState<State>({ at: 'draft' });
  const line =
    draft.cardioKind === undefined
      ? t('coach.draft.cardio.minutes', { minutes: draft.minutes })
      : t('coach.draft.cardio.kindMinutes', { kind: t(`cardio.kind.${draft.cardioKind}`), minutes: draft.minutes });
  const save = async () => {
    if (state.at === 'saving' || state.at === 'saved') return;
    setState({ at: 'saving' });
    try {
      await recordCardio(queue, { clientId: newClientId(), day: draft.day, minutes: draft.minutes, kind: draft.cardioKind });
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      return setState(said({ at: 'failed', said: t('coach.draft.failed') }));
    }
    setState(said({ at: 'saved', said: t('coach.draft.cardio.saved') }));
  };
  const edit = () =>
    router.push({ pathname: '/cardio-log', params: { day: draft.day, minutes: String(draft.minutes), ...(draft.cardioKind === undefined ? {} : { kind: draft.cardioKind }) } });
  return (
    <Card id="cardio" title={titleOf(state, t('coach.draft.cardio.title'))}>
      <Words words={line} strong />
      <Ways state={state} onSave={() => void save()} onEdit={edit} />
    </Card>
  );
}

/**
 * Sets of one move for today's workout (POST /v1/workouts/{id}/sets through the queue, as the workout logs a set). With a workout under
 * way, Save adds them to it. With none, nothing starts on its own: the card opens today's session with the move and its rows filled in,
 * and the workout starts there with its first set, the way it always does.
 */
function SetsCard({ exerciseId, draft, session }: { exerciseId: string; draft: Pick<SetsDraft, 'setType' | 'sets'>; session?: string }) {
  const { queue, report, workoutRecords } = useAppServices();
  const units = useUnits();
  const [state, setState] = useState<State>({ at: 'draft' });
  // undefined: not read yet.
  const [open, setOpen] = useState<ActiveWorkout | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void workoutRecords()
      .then((records) => live && setOpen(activeWorkout(records, Date.now())))
      .catch(() => live && setOpen(null));
    return () => {
      live = false;
    };
  }, [workoutRecords]);
  const toWorkout = () => {
    const sets = draft.sets.map((set) => ({ loadKg: parseLoadKg(String(set.load), systemOf(set.unit, units)) ?? 0, reps: set.reps }));
    handOffSets({ exerciseId, sets });
    router.push({ pathname: '/workout', params: session === undefined ? {} : { day: session } });
  };
  const save = async () => {
    if (open === undefined || open === null || state.at === 'saving' || state.at === 'saved') return;
    const sets = newSetsOf(exerciseId, draft, units);
    if (sets === null) return setState(said({ at: 'failed', said: t('coach.draft.failed') }));
    setState({ at: 'saving' });
    try {
      // One by one, each under its own clientId: one saved before a failure is not saved twice when Save is pressed again.
      for (const set of sets) await queue.record({ kind: 'set', workoutClientId: open.clientId, body: set });
    } catch (error) {
      report({ name: error instanceof Error ? error.name : 'Unknown' });
      return setState(said({ at: 'failed', said: t('coach.draft.failed') }));
    }
    setState(said({ at: 'saved', said: t('coach.draft.sets.saved') }));
  };
  const lines = setLines(draft.sets, units);
  // Not read yet: no way at all; none open: the way to today's session; one open: Save to it, Edit there.
  const start = open === null ? <Words words={t('coach.draft.sets.start')} /> : null;
  const ways =
    open === undefined ? null : open === null ? (
      <View style={styles.ways}>
        <Button label={t('coach.draft.sets.open')} onPress={toWorkout} />
      </View>
    ) : (
      <Ways state={state} onSave={() => void save()} onEdit={toWorkout} />
    );
  return (
    <Card id="sets" title={titleOf(state, t('coach.draft.sets.title', { move: t(`exercises.${exerciseId}.name`) }))}>
      {lines.map((line, at) => (
        <Words key={`${at}-${line}`} words={line} strong />
      ))}
      {start}
      {ways}
    </Card>
  );
}

/** The sets as read: "3 × 8 at 80 kg", the load in the unit the person wrote it in; a bodyweight set its reps. */
function setLines(sets: SetsDraft['sets'], units: UnitSystem): string[] {
  return setGroups(sets).map((group) =>
    group.load === 0
      ? t('coach.draft.sets.lineBody', { count: group.count, reps: group.reps })
      : t('coach.draft.sets.line', { count: group.count, reps: group.reps, load: formatLoad(parseLoadKg(String(group.load), systemOf(group.unit, units)) ?? 0, systemOf(group.unit, units)) }),
  );
}

/** Sets whose move the person picks (the words held several: "bench"); picked, it is the sets card of that move. */
function SetsPickCard({ draft, session }: { draft: SetsPick; session?: string }) {
  const units = useUnits();
  const [picked, setPicked] = useState<string | null>(null);
  if (picked !== null) return <SetsCard exerciseId={picked} draft={draft} session={session} />;
  return (
    <Card id="sets" title={t('coach.draft.sets.pick')}>
      {setLines(draft.sets, units).map((line, at) => (
        <Words key={`${at}-${line}`} words={line} strong />
      ))}
      <View style={styles.ways}>
        {draft.candidates.map((id) => (
          <Button key={id} label={t(`exercises.${id}.name`)} variant="secondary" size="sm" onPress={() => setPicked(id)} />
        ))}
      </View>
    </Card>
  );
}

/** Today's swap (POST /v1/program/swap, TODAY), sent as the swap sheet sends it; Edit opens that sheet on the move. */
function SwapCard({ draft }: { draft: SwapDraft }) {
  const { api } = useAppServices();
  const [state, setState] = useState<State>({ at: 'draft' });
  const save = async () => {
    if (state.at === 'saving' || state.at === 'saved') return;
    setState({ at: 'saving' });
    const changed = await swapMove(api, swapOf(draft));
    setState(
      said(
        changed.kind === 'done'
          ? { at: 'saved', said: t('coach.draft.swap.saved') }
          : { at: 'failed', said: t(changed.kind === 'conflict' ? 'swap.conflict' : changed.kind === 'offline' ? 'swap.offline' : 'swap.failed') },
      ),
    );
  };
  const edit = () => router.push({ pathname: '/swap', params: { day: draft.programDayId, move: draft.exerciseId } });
  return (
    <Card id="swap" title={titleOf(state, t('coach.draft.swap.title'))}>
      <Words words={t('coach.draft.swap.line', { from: t(`exercises.${draft.exerciseId}.name`), to: t(`exercises.${draft.to}.name`) })} strong />
      <Ways state={state} onSave={() => void save()} onEdit={edit} />
    </Card>
  );
}

/** What "Remember this" says back. */
const REMEMBERED: Record<Remembered, string> = {
  saved: 'coach.remembered',
  full: 'coach.rememberFull',
  refused: 'coach.rememberRefused',
  failed: 'coach.rememberFailed',
};

/** Something to remember, in the person's own words (POST /v1/coach/memory, as "Remember this"); Edit changes the words here first. */
function MemoryCard({ draft }: { draft: MemoryDraft }) {
  const { api } = useAppServices();
  const [state, setState] = useState<State>({ at: 'draft' });
  const [text, setText] = useState(draft.text);
  const [editing, setEditing] = useState(false);
  const save = async () => {
    if (state.at === 'saving' || state.at === 'saved' || text.trim() === '') return;
    setState({ at: 'saving' });
    const result = await remember(api, text.trim());
    setState(said(result === 'saved' ? { at: 'saved', said: t(REMEMBERED.saved) } : { at: 'failed', said: t(REMEMBERED[result]) }));
    if (result === 'saved') setEditing(false);
  };
  const words = editing ? <TextField label={t('coach.draft.memory.field')} value={text} onChangeText={setText} multiline /> : <Words words={text} strong />;
  return (
    <Card id="memory" title={titleOf(state, t('coach.draft.memory.title'))}>
      {words}
      <Ways state={state} onSave={() => void save()} onEdit={editing ? undefined : () => setEditing(true)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: tokens.space.sm },
});
