import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, type LayoutChangeEvent, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { ProblemText, announce } from '@/components/ProblemText';
import type { components } from '@/api/schema';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { t } from '@/copy';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useAppServices, useRestChoice, useRestSound, useRestSoundOffer, useUnits } from '@/services/ServicesProvider';
import { NoAnswer } from '@/sync/queue';
import { useSaved } from '@/saved/saved';
import { newClientId } from '@/sync/send';
import type { LocalRecord } from '@/sync/store';
import { track } from '@/telemetry/track';
import { useTheme } from '@/theme/theme';
import { tokens } from '@/theme/tokens';
import { useReduceMotion } from '@/theme/useReduceMotion';
import { EditSet } from '@/train/EditSet';
import { EndSheet } from '@/train/EndSheet';
import { FormCheck } from '@/train/FormCheck';
import { haptics } from '@/train/haptics';
import { CardioStep } from '@/train/CardioStep';
import type { CardioPick } from '@/train/CardioChoices';
import { startingKind, weekCount } from '@/train/cardioKinds';
import { InsightLine } from '@/train/InsightLine';
import { LoadNote } from '@/train/LoadNote';
import { calibrationRead, lighterOffer } from '@/train/calibration';
import { cardioAfterLift } from '@/train/cardio';
import { recordCardio } from '@/train/cardioLog';
import { moveInsight } from '@/train/insight';
import { MoveDots } from '@/train/MoveDots';
import { MoreSheet, type MoreRow } from '@/train/MoreSheet';
import { MoveThumb } from '@/train/MoveThumb';
import type { SaveOutcome } from '@/train/ownAnswers';
import { OwnMoveQuestions } from '@/train/OwnMoveQuestions';
import { OwnMoveMusclesAsk } from '@/train/OwnMoveMusclesAsk';
import type { Region } from '@/train/ownAnswers';
import { AddMoveCard, type Choice, type Scope } from '@/train/AddMoveCard';
import { placed } from '@/train/addMove';
import { editProgram } from '@/train/changes';
import { editedDays, programEditOf } from '@/train/programEdit';
import { SupersetLink } from '@/train/SupersetLink';
import { nextInGroup, supersetsInForce } from '@/train/superset';
import { RestTimer } from '@/train/RestTimer';
import { CardioDone } from '@/train/CardioDone';
import { minutesSince, runKey } from '@/train/cardioClock';
import { type HealthCardio, healthSuggestion, healthWindow } from '@/train/cardioFromHealth';
import { bothHealthConsents } from '@/health/consent';
import { tonesAllowed } from '@/train/restSound';
import { restTone } from '@/train/restTone';
import { useRestTones } from '@/train/useRestTones';
import { type LiveAction } from '@/train/liveSession';
import { type SessionNow, SessionLive } from '@/train/SessionLive';
import { type RestBand, bandFor, recommendedBand } from '@/train/restBand';
import { type RestSpan, readySpan, restSecondsOf, startSpan } from '@/train/restRecord';
import { SessionHeader } from '@/train/SessionHeader';
import type { Entry } from '@/train/boxEntry';
import { Keypad } from '@/train/Keypad';
import { MoreDots } from '@/train/MoreDots';
import { MoveFacts } from '@/train/MoveFacts';
import { pressKey } from '@/train/padKeys';
import { RepsLeft } from '@/train/RepsLeft';
import { asksRepsLeft } from '@/train/repsLeftAsk';
import { type OpenBox, SetGrid, boxText } from '@/train/SetGrid';
import { UpNext } from '@/train/UpNext';
import { Warmups } from '@/train/Warmups';
import { dayName, exerciseName } from '@/train/program';
import { browseMoves, findMoves } from '@/train/moves';
import { NOT_PAUSED, type Pause, pausedFor, toggle } from '@/train/pause';
import type { Skips } from '@/train/skips';
import { type SessionExtras, beforeFirstSet } from '@/train/sessionExtras';
import { type Swaps, applySwaps, swapChoices, validSwaps } from '@/train/sessionSwaps';
import { SwapSheet } from '@/train/SwapSheet';
import { TakenSheet } from '@/train/TakenSheet';
import { orderBehind, pushBehind, takenChoices } from '@/train/taken';
import { workoutParams } from '@/train/params';
import { repCount, repsText } from '@/train/reps';
import { buildSet, exerciseStatus, loadText, parseEntry, parseLoad, platesLine, setNumberText, setsLeft, setText, stepLoad, stepReps } from '@/train/session';
import { type Move, type TrainData, movesOf, ownMove } from '@/train/trainData';
import { localDay } from '@/today/today';
import { formatLoad, loadInputDecimals } from '@/units/units';
import { todayFor } from '@/train/week';
import { warmupSets, warmups, warmupsDone } from '@/train/warmup';
import { type ExercisePlan, NONE_SKIPPED, activeWorkout, extraPlan, finishRecord, hasHistory, lastTime, openTooLong, planExercise, sessionMoves } from '@/train/workout';

/**
 * The session (K-405, prototype 2.4, B §6.5): the day's moves; the move under way with its rows — the server's next
 * target faint (K-217), last time beside it — and one tap logs the row as suggested, with the RIR picked. A rest timer
 * after each set (G1 K-49). Finishing asks whether each move's form was clean (G6 K-31). Every set and the finish are
 * records on the phone first (K-304): the session runs offline and is found again after a restart. Opened on a day, the
 * workout is kept only with its first set, and finishing before any set sends nothing: an empty workout is no session
 * (the server counts each workout as a session done, K-220). Before a move's first work set, its warm-ups (K-417): three
 * before the day's first move, one before the others, each one tap; with the gym in use known, the plates a side.
 *
 * Laid out as a focus mode (K-971, ADR-075 #1, K-1207) in the person's own theme, light or dark like every screen (K-1510, ADR-094 Ek 10); the bar (End, the session's real time, Pause) at the top,
 * the moves as dots, the move's name with ONE "More", the target as one line, the sets done as one line, the one set under way with
 * its steppers and an optional reps-left row; the button that logs it in a dock that never moves. Everything else (How to, History, Swap,
 * Taken, Too heavy?, a note, Skip set, Skip move, Superset, Add a move, Finish) is a row of the More sheet. The rest timer is in the dock
 * above Log set, with Up next on the page while it runs. After a move's last set no rest comes up: Next names the next move, and after
 * the last one, Finish. The accent is for the one thing to do now (the primary button) and the clock; links, marks and selection are
 * neutral (src/__tests__/focus-colors.test.ts).
 */
/** The keep-awake tag of a rest with its sound on (K-1449): its own, so it ends only what it started. */
const REST_AWAKE = 'keel-rest';

export default function WorkoutScreen() {
  return <Session />;
}

function Session() {
  const reduceMotion = useReduceMotion();
  const services = useAppServices();
  const { api, training, workoutRecords, workoutEdits, queue, report, restAlert, healthWriting, sessionPause, sessionSkips, sessionSwaps, sessionExtras, reminders, cardioClock } = services;
  // The own moves without muscles already asked where they are felt (K-1384): asked once, on the phone.
  const [musclesAsked, setMusclesAsked] = useState<string[] | null>(null);
  useEffect(() => {
    void services.musclesAsked?.read().then(setMusclesAsked).catch(() => setMusclesAsked([]));
  }, [services.musclesAsked]);
  // `empty`: a workout with no program day (ADR-286), its moves the ones added in it.
  const { day: opened, empty } = useLocalSearchParams<{ day?: string; empty?: string }>();
  const begun = opened !== undefined || empty !== undefined;
  const units = useUnits();
  const { color } = useTheme();
  const saved = useSaved();
  const [data, setData] = useState<TrainData | null>(null);
  const [own, setOwn] = useState<Move[]>([]);
  const [records, setRecords] = useState<LocalRecord[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [rest, setRest] = useState<number | null>(null);
  // The move the set that started the rest was of (K-1207): the rest screen names the next move only where it is another one.
  const [restMove, setRestMove] = useState<string | null>(null);
  // The band this rest aims for: the recommended one, or the user's own value for the kind of move it followed (K-1214).
  const restChoice = useRestChoice();
  // With the rest's sound on, the second its first tone plays is felt too (K-1371).
  const soundOn = useRestSound();
  const restWarn = soundOn ? workoutParams.restWarnSeconds : null;
  const soundOffer = useRestSoundOffer();
  const [restBand, setRestBand] = useState<RestBand>(recommendedBand);
  // The move a rest between two moves leads to (K-1370), null for a rest between the sets of one move: the line over Next and Next
  // itself belong to that rest only, read from the move just done.
  const [restBefore, setRestBefore] = useState<string | null>(null);
  // The user's 15 s changes to this rest (K-1207), kept with the rest and not with the timer drawn: the line over Next and the dial
  // are two timers of one rest, so moving from one to the other keeps the change the alert was moved by (review of K-1370).
  const [restShift, setRestShift] = useState(0);
  // The rest's voice in the background (K-411): set when a rest starts, moved by the next, gone when the session is left.
  useEffect(() => {
    if (rest !== null) void restAlert.start(rest, restBand.low);
  }, [rest, restBand, restAlert]);
  useEffect(() => () => void restAlert.stop(), [restAlert]);
  // The rest as taken (K-1214), for the next set's restSeconds: it begins with the rest, ends with Ready (or Next, before a move:
  // K-1370), and any other end (a pause, a skip, a swap, leaving) voids it, so nothing but a rest before a set is ever sent.
  const restSpan = useRef<RestSpan | null>(null);
  const endRest = () => {
    restSpan.current = null;
    setRest(null);
    void restAlert.stop();
  };
  /** This rest made `seconds` longer (or shorter) in all: the timer drawn and the alert in the background follow (K-1207). */
  // The change as last made, for presses that come faster than a render (two +15 s from the lock screen are 30 s).
  const shiftNow = useRef(0);
  const shiftRest = (seconds: number) => {
    shiftNow.current = seconds;
    setRestShift(seconds);
    if (rest !== null) void restAlert.start(rest + seconds * 1000, restBand.low);
  };
  /**
   * The rest's sound from the rest itself (K-1444, ADR-243): on asks iOS where it has not answered (the person chose it, at the
   * moment it is for); the rest under way is set again so its tones play; either answer ends the first rest's offer.
   */
  // iOS keeps the tones from playing (notifications off, quiet delivery, the app's sounds off): said by the speaker, with the way there.
  const [soundBlocked, setSoundBlocked] = useState(false);
  const restSoundControl = {
    on: soundOn,
    offer: soundOffer,
    blocked: soundOn && soundBlocked,
    inApp: restTone.inApp(),
    onToggle: (next: boolean) => {
      void services.restSound.offered();
      // The rest this was pressed in, set again once the choice is kept: only while it still runs and has not ended (Codex review).
      const span = restSpan.current;
      const since = rest;
      const again = () => {
        if (span === null || since === null || restSpan.current !== span) return;
        if (since + (restBand.low + shiftNow.current) * 1000 <= Date.now()) return;
        void restAlert.start(since + shiftNow.current * 1000, restBand.low);
      };
      if (!next) {
        announce(t('workout.rest.soundOffSaid'));
        void services.restSound.set(false).then(again);
        return;
      }
      void services.restSound.turnOn().then((answer) => {
        const allowed = tonesAllowed(answer);
        setSoundBlocked(!allowed);
        announce(t(allowed ? 'workout.rest.soundOnSaid' : restTone.inApp() ? 'settings.rest.soundBlockedLocked' : 'settings.rest.soundBlocked'));
        again();
      });
    },
    onDecline: () => void services.restSound.offered(),
  };
  // When the pad last saved a set: Skip, or the next move, comes up where its Next was, and a second tap meant for it changes nothing.
  const padSavedAt = useRef<number | null>(null);
  const secondTap = () => isSecondTap(padSavedAt.current);
  const readyRest = () => {
    const taken = readySpan(restSpan.current, new Date().getTime());
    endRest();
    restSpan.current = taken;
  };
  // `before`: the move the rest leads to, whose kind sets the band; the same move between its own sets, the next one between two
  // moves (K-1370, ADR-170: the next move's first set is a work set as well, G1 K-49).
  const startRest = (from: Move, before: Move = from) => {
    const now = new Date().getTime();
    restSpan.current = startSpan(now);
    setRestBand(bandFor(before.kind, restChoice));
    setRestBefore(before.id === from.id ? null : before.id);
    setRestShift(0);
    shiftNow.current = 0;
    setRestMove(from.id);
    setRest(now);
  };
  // The session's start while nothing is kept yet: the moment it was opened, which its first set keeps as its start.
  const [openedAt] = useState(() => Date.now());
  // Pause and Resume (K-972): kept with the open workout, so it is still paused when opened again. The ref is the pause
  // as it is now, for what a save does once its awaits are over (a Pause pressed meanwhile counts).
  const [pause, setPauseState] = useState<Pause>(NOT_PAUSED);
  const pauseRef = useRef<Pause>(NOT_PAUSED);
  // What was skipped (K-972), by move: never sent, kept with the workout. `undo` puts back the last skip.
  const [skips, setSkips] = useState<Skips>({});
  // The moves swapped in this session (K-972, ADR-073 #6): for this workout only, never sent, kept with it. The sheet is open
  // while `swapping`.
  const [swaps, setSwaps] = useState<Swaps>({});
  const [swapping, setSwapping] = useState(false);
  // The "More" sheet (K-1207): everything the set screen leaves off the page during a set. Open while true.
  const [moreOpen, setMoreOpen] = useState(false);
  // Taken (ADR-090 Ek 2, K-1064): the planned moves put behind ("Do it later"), in the order they were put there; the moves found
  // taken, sent with the finish; and the sheet, open for `move`, with the move to go back to when it was opened on the next one.
  const [behind, setBehind] = useState<string[]>([]);
  const [taken, setTaken] = useState<string[]>([]);
  const [taking, setTaking] = useState<{ move: string; back: string | null } | null>(null);
  // The last step (K-973, ADR-075 #6): the cardio after the weights, open while shown; what was chosen there but Done.
  const [cardioOpen, setCardioOpen] = useState(false);
  const [cardioChoice, setCardioChoice] = useState<'later' | 'skipped' | null>(null);
  // Done is kept under one clientId for as long as it stands (a second tap after a save that said it failed sends the same
  // cardio, never another), and counts as logged the moment the phone has it, whether or not the records read back (review).
  const [cardioId, setCardioId] = useState<string | null>(null);
  const [cardioDone, setCardioDone] = useState(false);
  // The cardio's clock (K-1442): when Start was pressed, kept with the day so a killed app finds it again.
  const [cardioStartedAt, setCardioStartedAt] = useState<number | null>(null);
  // The minutes logged, said with the cardio; the goal it was started for stays what it was (an Undo starts from the goal again).
  const [cardioLoggedMinutes, setCardioLoggedMinutes] = useState<number | null>(null);
  // Apple Health at the cardio's Done (K-1443): its reason asked once, or the workout it has to offer.
  const [cardioHealth, setCardioHealth] = useState<null | { phase: 'ask'; doneAt: number } | ({ phase: 'found'; doneAt: number } & HealthCardio)>(null);
  // What the last step's cardio is (ADR-200 #6): the kind, minutes and talk test picked there; null is the plan's minutes and the kind logged last.
  const [cardioPicked, setCardioPicked] = useState<CardioPick | null>(null);
  // The rows a move was given past its sets ("Add set"), by move: this screen's only, a session opened again has them as sets done.
  const [moreSets, setMoreSets] = useState<Record<string, number>>({});
  // The moves swapped away from in this session: they stay in it with what was done on them, but are no longer the
  // superset's members (its place is the planned move's, whoever stands in it) and have nothing left to do. Kept with the
  // swaps (K-973, ADR-075 Ek 8): opened again, a superset read back from sets would list the moves its sets were done on.
  const [left, setLeft] = useState<string[]>([]);
  // The last skip, swap or delete, said, and how to take it back (K-972).
  const [undo, setUndo] = useState<{ said: string; run: () => void } | null>(null);
  // The room the page gives the bars that stand over its foot: the rest timer in the dock and the Undo overlay, as measured.
  const safeBelow = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const [restHeight, setRestHeight] = useState(0);
  const [undoHeight, setUndoHeight] = useState(0);
  // A set done being corrected (K-972): the set and its number as shown.
  const [editing, setEditing] = useState<{ set: components['schemas']['NewSet']; number: string } | null>(null);
  // A session open longer than the server keeps one open (unfinished_session_close_hours, K-961) shows no time: a day-old
  // clock tells nothing. It can only be finished or discarded (K-972): the server closed it, nothing is left to fill in later.
  // End's three ways out (K-972); a workout just discarded, kept on the screen for Undo.
  const [ending, setEnding] = useState(false);
  const [discarded, setDiscarded] = useState<{
    startedAt: string;
    programDayId: string | null;
    sets: components['schemas']['NewSet'][];
    pause: Pause;
    skips: Skips;
    swaps: Swaps;
    left: string[];
    behind: string[];
    taken: string[];
    /** A cardio was logged in it: that record is its own and stays (ADR-075 Ek 9), and the page says so. */
    cardio: boolean;
    /** The ids it comes back under, made once: an Undo that failed half way and is tried again adds nothing twice. */
    back: { workout: string; sets: string[] };
    /** When it was discarded, and its time paused by then: the header's clock stands at the workout's time (K-1493). */
    at: number;
    pausedMs: number;
  } | null>(null);
  const [unclean, setUnclean] = useState<Set<string>>(() => new Set());
  const markForm = (id: string, clean: boolean) =>
    setUnclean((current) => {
      const next = new Set(current);
      if (clean) next.delete(id);
      else next.add(id);
      return next;
    });
  const [busy, setBusy] = useState(false);
  // The finish being kept (it can take seconds): said on its button, so the screen is never blank while it works.
  const [closing, setClosing] = useState(false);
  const [problem, setProblem] = useState<{ row: string; text: string } | null>(null);
  // Two taps in one frame, before `busy` disables the button, must not log the set twice.
  const saving = useRef(false);
  // The page's frame (K-1048): where its viewport ends, how far it is scrolled, and where the set card ends in it.
  const scroller = useRef<ScrollView>(null);
  const frame = useRef<{ viewport: number; scrolled: number; cardBottom: number | null }>({ viewport: 0, scrolled: 0, cardBottom: null });
  const [failed, setFailed] = useState(false);
  // The moves added on this screen, in the order they were added.
  const [added, setAdded] = useState<string[]>([]);
  // The "Add a move" search: null while closed, what is typed while open.
  const [adding, setAdding] = useState<string | null>(null);
  // The page has been taken to the open "Add a move" panel: once per opening.
  const panelScrolled = useRef(false);
  const addOpen = adding !== null;
  useEffect(() => {
    if (!addOpen) panelScrolled.current = false;
  }, [addOpen]);
  // Supersets (K-416, ADR-035): the ones read back from the sets, those made here before a set (by id), those undone.
  const [formed, setFormed] = useState<Map<string, string[]>>(() => new Map());
  const [unlinked, setUnlinked] = useState<string[]>([]);
  // Creating the user's own move from the search (K-416): the name it started from, null while not creating.
  const [creating, setCreating] = useState<string | null>(null);
  // The move picked in "Add a move", on its card (K-1382, ADR-180 #4): its numbers, its place and the scope; null while none.
  const [carding, setCarding] = useState<string | null>(null);
  // A move added for today only after a move the user picked: the move it follows, by move.
  const [addedAfter, setAddedAfter] = useState<Record<string, string>>({});
  // The fewest reps chosen on the card for a move added for today: its first sets' reps until it has a last time.
  const [addedReps, setAddedReps] = useState<Record<string, number>>({});
  // "Add to every <day>" did not go: the move is today's only, said under the session's moves until the next add.
  const [everyFailed, setEveryFailed] = useState(false);
  // The partner being chosen for a superset (opened from the More sheet): about the move it was opened on, another move
  // starts without it.
  const [menu, setMenu] = useState<{ move: string; choosing: boolean } | null>(null);

  const named = useCallback((error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' }), [report]);
  // A failed read back is not a failed save: the set is kept; the screen catches up at the next read.
  const refresh = useCallback(() => workoutRecords().then(setRecords).catch(named), [workoutRecords, named]);
  // The workout under way. Opened on a day to start it, one left open past the server's close is not under way: it is
  // closed there, and would hold the screen on a day gone (K-972); opened to continue, it is shown so it can be ended.
  const underWay = useCallback((kept: LocalRecord[]) => activeWorkout(kept, begun ? openedAt : undefined), [begun, openedAt]);
  useEffect(() => {
    void Promise.all([training.read(api), training.own(api), workoutRecords()])
      .then(async ([read, mine, kept]) => {
        const open = underWay(kept);
        const paused = open === null ? NOT_PAUSED : await sessionPause.read(open.clientId);
        const skipped = open === null ? {} : await sessionSkips.read(open.clientId);
        setSkips(skipped);
        setSwaps(open === null ? {} : await sessionSwaps.read(open.clientId));
        setLeft(open === null ? [] : await sessionSwaps.readLeft(open.clientId));
        setBehind(open === null ? [] : await sessionSwaps.readBehind(open.clientId));
        setTaken(open === null ? [] : await sessionSwaps.readTaken(open.clientId));
        const extras = await sessionExtras.read(open?.clientId ?? beforeFirstSet(localDay(new Date(openedAt)), opened));
        setAdded(extras.added);
        setAddedAfter(extras.after);
        setAddedReps(extras.reps);
        setMoreSets(extras.sets);
        setFormed(new Map(extras.formed));
        setUnlinked(extras.unlinked);
        setData(read);
        setOwn(mine);
        pauseRef.current = paused;
        setPauseState(paused);
        setRecords(kept);
      })
      .catch((error: unknown) => {
        named(error);
        setFailed(true);
      });
  }, [api, training, workoutRecords, named, sessionPause, sessionSkips, sessionSwaps, sessionExtras, underWay, openedAt, opened]);

  const active = records === null ? null : underWay(records);
  const startedAt = active === null ? null : Date.parse(active.startedAt);
  const stale = active !== null && openTooLong(active.startedAt, openedAt);
  const program = data?.program.state === 'ready' ? data.program.value : null;
  // The workout under way decides the day; otherwise the day the session was opened on, not kept until a set is logged.
  const dayId = active === null ? (opened ?? null) : active.programDayId;
  const day = program?.days.find((d) => d.id === dayId) ?? null;
  // Without a program day: opened so, or the one under way was started so. `ready`: there is a session to log in.
  const free = active === null ? empty !== undefined && opened === undefined : active.programDayId === null;
  const ready = day !== null || free;
  const done = active?.sets ?? [];
  // Warm-ups done before the workout is kept wait here, ids and all, and go with its first work set: a workout with
  // warm-ups alone is no session (K-220). Leaving before a work set leaves nothing behind.
  const [held, setHeld] = useState<components['schemas']['NewSet'][]>([]);
  const warmedUp = [...done, ...held];
  const moves = useMemo(() => movesOf(data, own), [data, own]);
  // The session's moves (K-416): the day's plan as the week has it today (the short version, today's swaps: the server's
  // list, K-964), then the moves done in this session outside it (a swap, an extra; read back from the sets), then the
  // ones added on this screen in the order they were added — a first set does not move one ahead of the others.
  // What was put on top of the plan is kept as it changes, from before the first set (K-1591): leaving the screen loses none of it.
  const extrasOf = active?.clientId ?? beforeFirstSet(localDay(new Date(openedAt)), opened);
  const extrasOver = records === null || discarded !== null;
  useEffect(() => {
    if (extrasOver || (added.length === 0 && formed.size === 0 && unlinked.length === 0)) return;
    const extras: SessionExtras = {
      added,
      after: addedAfter,
      reps: addedReps,
      sets: Object.fromEntries(Object.entries(moreSets).filter(([id]) => added.includes(id))),
      formed: [...formed],
      unlinked,
    };
    void sessionExtras.keep(extrasOf, extras).catch(named);
  }, [extrasOver, extrasOf, added, addedAfter, addedReps, moreSets, formed, unlinked, sessionExtras, named]);
  // The session's own day: its start's when begun on an earlier day (one begun at 23:30 stays that day's after midnight,
  // K-961); else today as the Train card reads it (the server's Program.today, the phone's day for a kept copy: todayFor),
  // so the short version and today's swaps the card shows are the session's too, travelling as well (K-995).
  const startDay = startedAt === null ? null : localDay(new Date(startedAt));
  const sessionDay = startDay !== null && startDay !== localDay(new Date(openedAt)) ? startDay : todayFor(program, data?.kept === true, new Date(openedAt));
  useEffect(() => {
    let live = true;
    // A cardio under way when the app was killed: its clock, what it was started with, and the step it is on (review of K-1442).
    void cardioClock.read(sessionDay).then((run) => {
      if (!live || run === null) return;
      setCardioStartedAt(run.startedAt);
      setCardioPicked({ kind: run.kind, minutes: run.minutes, effort: run.effort });
      setCardioOpen(true);
    });
    return () => {
      live = false;
    };
  }, [cardioClock, sessionDay]);
  const today = day === null ? [] : sessionMoves(day, program?.week, sessionDay);
  // The moves swapped in this session in place (K-972); `today` stays the plan they were swapped from.
  // Checked against the plan again (K-972): a swap kept that the week no longer offers, or the catalog lacks, is no swap.
  const known = (id: string) => moves.has(id);
  const live = validSwaps(today, swaps, known);
  const shown = applySwaps(today, swaps, known);
  const planIds = shown.map((p) => p.exerciseId);
  const extraIds = [...new Set([...done.map((s) => s.exerciseId).filter((id) => !added.includes(id)), ...added])].filter(
    (id) => !planIds.includes(id) && moves.has(id),
  );
  // The moves put behind (Taken, "Do it later") are the end of the plan, in the order they were put there; by the planned move
  // they stand in for, so a swap does not bring one back.
  const planned_ = orderBehind(
    shown.map((p, i) => ({ exerciseId: p.exerciseId, planned: p, base: today[i] })),
    (e) => e.base?.exerciseId ?? e.exerciseId,
    behind,
  );
  // A move added for today after a move picked stands right after it (K-1382); the others at the end, in the order added.
  const entries: { exerciseId: string; planned?: components['schemas']['PlannedExercise']; base?: components['schemas']['PlannedExercise'] }[] =
    !ready
      ? []
      : extraIds.reduce<{ exerciseId: string; planned?: components['schemas']['PlannedExercise']; base?: components['schemas']['PlannedExercise'] }[]>(
          (list, exerciseId) => placed(list, { exerciseId }, { after: addedAfter[exerciseId] ?? null }),
          [...planned_],
        );
  // The load taken from an offer ("Use 105 kg"), by move: its rows still to do suggest it, not the server's target (K-1523).
  const [acceptedKg, setAcceptedKg] = useState<Record<string, number>>({});
  const plans: (ExercisePlan | null)[] =
    records === null
      ? []
      : entries.map(({ exerciseId, planned }) => {
          const move = moves.get(exerciseId);
          const last = lastTime(records, exerciseId, active?.clientId ?? '');
          return move === undefined
            ? null
            : planned === undefined
              ? // A move swapped away from keeps its sets but has none left to do; added again (addMove) it is not one left.
                extraPlan(move, last, done, left.includes(exerciseId), moreSets[exerciseId] ?? 0, addedReps[exerciseId] ?? null)
              : planExercise({ ...planned, sets: planned.sets + (moreSets[exerciseId] ?? 0) }, move, last, done, skips[exerciseId] ?? NONE_SKIPPED, acceptedKg[exerciseId] ?? null);
        });
  const firstOpen = plans.findIndex((plan) => plan !== null && plan.current !== null);
  // The move picked, by its id: the list can grow or change order under it.
  const pickedAt = entries.findIndex((e) => e.exerciseId === picked);
  const selected = pickedAt >= 0 ? pickedAt : firstOpen < 0 ? 0 : firstOpen;
  const plan = plans[selected] ?? null;
  const entry_ = entries[selected];
  const planned = entry_?.planned;
  const base = entry_?.base;
  const moveId = entry_?.exerciseId;
  // The set card must end above the dock. The room is made in the layout (no empty rest slot, compact steppers, Skip set beside
  // Log set); this is what holds when it is still short (a move with warm-ups on an iPhone SE, a larger text size, the number
  // pad over the page): the page scrolls by what is hidden, and by that only, so the dots and the move's head give way, not
  // the set. A page the person scrolled to show it is left alone.
  const reveal = () => {
    const { viewport, scrolled, cardBottom } = frame.current;
    if (viewport <= 0 || cardBottom === null) return;
    const to = cardBottom + tokens.space.sm - viewport;
    if (to <= scrolled) return;
    frame.current.scrolled = to;
    scroller.current?.scrollTo({ y: to, animated: false });
  };
  // Every move stands on the one page (ADR-288 §3): where each one's block begins. Another move is gone to at its block's top (its dot,
  // Next, a partner's turn), then its set brought into view; one taken up by a touch inside its block stays under the finger.
  const blockTops = useRef(new Map<string, number>());
  const touched = useRef<string | null>(null);
  const following = useRef<string | null>(null);
  const goToBlock = (id: string) => {
    const top = Math.max(0, (blockTops.current.get(id) ?? 0) - tokens.space.sm);
    if (frame.current.scrolled === top) return;
    frame.current.scrolled = top;
    scroller.current?.scrollTo({ y: top, animated: false });
  };
  useEffect(() => {
    const here = touched.current === moveId;
    touched.current = null;
    following.current = here || moveId === undefined ? null : moveId;
    if (!here && moveId !== undefined) goToBlock(moveId);
    reveal();
  }, [moveId]); // `reveal` and `goToBlock` read refs only: the move is what this follows.
  const choosing = menu !== null && menu.move === moveId && menu.choosing;
  const move = moveId === undefined ? undefined : moves.get(moveId);
  const row = plan === null || plan.current === null ? null : plan.rows[plan.current];
  // A superset is two moves or more, in the order its round was started: those whose last work set carries its id, then
  // the ones linked here with no set in it yet. Unlinked, the next set has no id and the move is out, opened again too.
  const inForce = supersetsInForce(done.filter((s) => s.setType === 'WORKING'));
  // A swap passes the superset on (K-972): a member is the place of a planned move, and whoever stands in it now takes the
  // member's turn — the move swapped away from is out of the round, as the one swapped in is in it. Linked here, a member
  // is kept as the planned move's place (`slotOf`), so Undo and Back find the superset where they left it.
  const stand = (id: string) => live[id] ?? id;
  const inRound = (id: string) => planIds.includes(id) || !left.includes(id);
  const groups = [...new Set([...inForce.keys(), ...formed.keys()])]
    .map((id): [string, string[]] => {
      const started = inForce.get(id) ?? [];
      const members = [...started, ...(formed.get(id) ?? []).filter((m) => !started.includes(m))].map(stand).filter(inRound);
      return [id, [...new Set(members)]];
    })
    .filter(([id, members]) => members.length > 1 && !unlinked.includes(id));
  const groupOf = (id: string | undefined) => groups.find(([, members]) => id !== undefined && members.includes(id));
  const group = groupOf(moveId);
  // After the set under way: whether a move still has sets left (the one under way, unless this is its last).
  const leftAfterThis = (id: string) =>
    id === moveId
      ? plan !== null && (plan.current ?? 0) < plan.rows.length - 1
      : (plans[entries.findIndex((e) => e.exerciseId === id)]?.current ?? null) !== null;
  // Warm-ups come before the move's first work set; the day's first move is the one picked before any work set at all.
  const worked = [...new Set(done.filter((s) => s.setType === 'WORKING').map((s) => s.exerciseId))];
  const warming =
    move === undefined || plan === null || worked.includes(move.id)
      ? []
      : warmups(plan.rows[0]?.suggested.loadKg ?? null, move, worked.length === 0, data?.gym ?? null, units);

  // The boxes hold each row's suggestion until the user changes it. What was typed belongs to its row, so a new row starts from its own
  // suggestion, and a problem said about one row is gone at the next.
  const keyFor = (id: string | undefined, at: number | null) => `${id ?? ''}-${at ?? 'done'}`;
  const keyOf = (at: number | null) => keyFor(moveId, at);
  const rowKey = keyOf(plan?.current ?? null);
  const [typed, setTyped] = useState<Record<string, Entry>>({});
  const suggestedEntry = (id: string | undefined, at: number): Entry => {
    const from = plans[entries.findIndex((e) => e.exerciseId === id)]?.rows[at]?.suggested;
    return {
      load: from === undefined || from.loadKg === null ? '' : loadText(from.loadKg, units),
      loadKg: from?.loadKg ?? null,
      reps: from === undefined || from.reps === null ? '' : String(from.reps),
      // None picked for the person (9b; ADR-094 Ek 2 #1): reps left is theirs to say, set by set; left alone, none is sent.
      rir: null,
      note: null,
    };
  };
  const entryIn = (id: string | undefined, at: number): Entry => typed[keyFor(id, at)] ?? suggestedEntry(id, at);
  const changeIn = (id: string | undefined, at: number, change: Partial<Entry>) =>
    setTyped((before) => ({ ...before, [keyFor(id, at)]: { ...(before[keyFor(id, at)] ?? suggestedEntry(id, at)), ...change } }));
  const entryOf = (at: number): Entry => entryIn(moveId, at);
  const changeRow = (at: number, change: Partial<Entry>) => changeIn(moveId, at, change);
  const entry = entryOf(plan?.current ?? -1);
  const setEntry = (change: Partial<Entry>) => {
    if (plan !== null && plan.current !== null) changeRow(plan.current, change);
  };
  // The box the workout's own number pad types into, and whether its number was just opened (the first key then takes its place).
  const [box, setBox] = useState<(OpenBox & { move: string; fresh: boolean }) | null>(null);
  const boxRow = box !== null && box.move === moveId ? plan?.rows[box.row] : undefined;
  const openBox = boxRow === undefined || boxRow.done !== null || boxRow.skipped === true || plan?.skippedMove === true ? null : box;
  const closeBox = () => {
    setBox(null);
    Keyboard.dismiss();
  };
  const said = problem !== null && problem.row === rowKey ? problem.text : null;

  // A weight offered for the row (K-973, ADR-075 #3): "Too heavy?" asked on it, and a weight offered and taken or kept,
  // put away for it. Both are about one row; the next row starts without them. A weight kept ("Keep") is the person's
  // answer for the move on that side, so it is not offered again on its later rows (`kept`, by move and side).
  const [asked, setAsked] = useState<string | null>(null);
  const [putAway, setPutAway] = useState<string | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  // The row whose weight "Too heavy?" took lighter (K-1263): its set carries the mark the next session's target reads (K-1262).
  // The heavier weight a first session offers (calibration) is no such mark.
  const [wentLighter, setWentLighter] = useState<string | null>(null);

  /** Keeps the workout on the phone with its first set, started when the session was opened (its time runs on). */
  const start = async (programDayId: string | null): Promise<string> => {
    const clientId = newClientId();
    await queue.record({ kind: 'workout', body: { clientId, startedAt: new Date(openedAt).toISOString(), ...(programDayId === null ? {} : { programDayId }) } });
    track('WORKOUT_STARTED');
    // Today's training reminder is not for a day already trained (ADR-120 #2); a failure here never holds the session up.
    void reminders.sessionBegun().catch(named);
    // A pause before the first set is the session's too.
    const before = pauseRef.current;
    if (before.pausedAt !== null || before.pausedMs > 0) await sessionPause.keep(clientId, before);
    // So are the skips before it.
    if (Object.keys(skips).length > 0) await sessionSkips.keep(clientId, skips);
    // And the swaps before it, with the moves swapped away from.
    if (Object.keys(swaps).length > 0 || left.length > 0 || behind.length > 0 || taken.length > 0) await sessionSwaps.keep(clientId, swaps, left, { behind, taken });
    return clientId;
  };

  /** Pause, or Resume: paused, the rest is over and its alert with it. Kept with the workout once there is one. */
  const holdPause = (next: Pause, workoutClientId: string | null) => {
    pauseRef.current = next;
    setPauseState(next);
    if (workoutClientId !== null) void sessionPause.keep(workoutClientId, next).catch(named);
  };
  const keepPause = (next: Pause, workoutClientId: string | null) => {
    holdPause(next, workoutClientId);
    // Said, not only shown (K-815): the time stopping or going on is no change VoiceOver would notice.
    announce(t(next.pausedAt === null ? 'workout.resumed' : 'workout.paused'));
  };
  const togglePause = () => {
    const next = toggle(pauseRef.current, new Date().getTime());
    if (next.pausedAt !== null) endRest();
    keepPause(next, active?.clientId ?? null);
  };
  /** A set or a warm-up logged while paused: the session goes on, from the tap. */
  const goOn = () => {
    if (pauseRef.current.pausedAt !== null) keepPause(toggle(pauseRef.current, new Date().getTime()), active?.clientId ?? null);
  };

  const log = async () => {
    if (saving.current || !ready || move === undefined || row === null || plan === null) return;
    const parsed = parseEntry(entry.load, entry.reps, move, units, entry.loadKg);
    if (parsed === null) {
      setProblem({ row: rowKey, text: t('workout.invalid') });
      return;
    }
    saving.current = true;
    setBusy(true);
    goOn();
    let saved = false;
    try {
      // The workout this set belongs to: the one under way as last read, or — read again, as a set that failed after its
      // workout was kept, or another screen, may have started one since — none yet, and this set starts it.
      const workoutClientId = active?.clientId ?? underWay(await workoutRecords())?.clientId ?? (await start(day?.id ?? null));
      // The warm-ups waiting go first, under their own ids: one already saved before a failure is not saved twice.
      for (const warmup of held) await queue.record({ kind: 'set', workoutClientId, body: warmup });
      setHeld([]);
      const restSeconds = restSecondsOf(restSpan.current, new Date().getTime(), workoutParams.restRecordMaxSeconds);
      const body = buildSet(newClientId(), move, row.side, parsed, entry.rir, entry.note ?? undefined, group?.[0], restSeconds, wentLighter === rowKey);
      await queue.record({ kind: 'set', workoutClientId, body });
      saved = true;
      // The mark belonged to this set: a set logged later on the same row (this one deleted) went through no "Too heavy?" (K-1263).
      setWentLighter(null);
      // That rest belonged to this set; the next one measures its own.
      restSpan.current = null;
    } catch (error) {
      named(error);
      setProblem({ row: rowKey, text: t('workout.saveFailed') });
    }
    if (saved) {
      // A set logged: the pad that took its numbers goes, so it does not cover the next set; and what was typed for it is used up.
      closeBox();
      setTyped((before) => Object.fromEntries(Object.entries(before).filter(([key]) => key !== rowKey)));
      // The tick of a set done, felt (Evre 7 C2).
      haptics.setDone();
      // The last skip is no longer the thing to undo, and a set being corrected is left as it was.
      setUndo(null);
      setEditing(null);
      // Paused while the set was being kept: no rest starts inside the pause (nor its alert).
      const resting = pauseRef.current.pausedAt === null;
      if (group === undefined) {
        // The move's last set (C4, ADR-075 #1): the move stays with its card and Next. A move added outside the plan has its sets too.
        // With a move left to go to, the rest before it counts over Next (K-1370, ADR-170); after the day's last move, none.
        // Done is "no set left after this one" (a later set skipped, an earlier one logged again), not "the plan's last row".
        if (!plan.rows.some((r, at) => at !== plan.current && r.done === null && r.skipped !== true)) {
          endRest();
          setPicked(move.id);
          if (resting) restBeforeNext(move);
        } else if (resting) startRest(move);
      } else {
        // In a superset the partner comes next (a one-sided move's right side first); the rest comes after the round,
        // unless the round was the group's last.
        let roundDone = false;
        let groupDone = false;
        if (row.side !== 'LEFT') {
          const found = nextInGroup(group[1], move.id, leftAfterThis);
          roundDone = found.roundDone;
          groupDone = found.next === null;
          setPicked(found.next ?? move.id);
        }
        if (roundDone && !groupDone && resting) startRest(move);
        // A set inside a round ends the last round's rest: its timer goes, and its alert must not sound mid-round (K-411).
        else endRest();
        // The group's last round: the rest before the next move, as after a move's last set (K-1370).
        if (groupDone && resting) restBeforeNext(move);
      }
      await refresh();
    }
    saving.current = false;
    setBusy(false);
  };

  /**
   * The next warm-up, one tap: the move's sets of it still missing (both sides of a one-sided move). No rest timer. Before
   * the workout is kept, held on the screen for its first work set.
   */
  // A warm-up's problem is its move's: picking another move does not carry it.
  const warmupKey = `warmup-${move?.id ?? ''}`;
  const logWarmup = async () => {
    if (saving.current || !ready || move === undefined) return;
    const warmup = warming[warmupsDone(warmedUp, move)];
    if (warmup === undefined) return;
    saving.current = true;
    setBusy(true);
    goOn();
    try {
      const sets = warmupSets(warmup, move, warmedUp).map((set) => ({ clientId: newClientId(), ...set }));
      const workoutClientId = active?.clientId ?? underWay(await workoutRecords())?.clientId ?? null;
      if (workoutClientId === null) setHeld((waiting) => [...waiting, ...sets]);
      else for (const set of sets) await queue.record({ kind: 'set', workoutClientId, body: set });
      setProblem((said) => (said?.row === warmupKey ? null : said));
    } catch (error) {
      named(error);
      setProblem({ row: warmupKey, text: t('workout.saveFailed') });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };

  /** Finish with no set logged at all: the person goes back to the week, and is told that nothing was kept, not left to wonder. */
  const leaveEmpty = () => {
    void sessionExtras.forget().catch(named);
    saved({ lead: t('workout.nothingSaved') });
    router.back();
  };
  const finish = async () => {
    if (saving.current || active === null) return;
    saving.current = true;
    setBusy(true);
    setClosing(true);
    try {
      const end = new Date();
      // The time paused (K-998), within the session's length: the summary's minutes and Health's are the active time.
      const lengthMs = Math.max(0, end.getTime() - Date.parse(active.startedAt));
      const pausedMs = Math.min(lengthMs, pausedFor(pauseRef.current, end.getTime()));
      await queue.record(finishRecord(active.clientId, newClientId(), end, [...unclean], undefined, Math.floor(pausedMs / 1000), taken));
      // Finished, its pause, skips and swaps are done with (the time paused went with the finish, K-998), and a cardio clock left running.
      void sessionPause.forget().catch(named);
      void cardioClock.stop();
      void sessionSkips.forget().catch(named);
      void sessionSwaps.forget().catch(named);
      void sessionExtras.forget().catch(named);
      // What was done, against last time (K-406); a workout without a work set has nothing to show.
      if (worked.length > 0) {
        track('WORKOUT_FINISHED');
        // To Apple Health too, if that switch is on (K-412); not waited for — it reports its own failure.
        // Written from its start for its active length: the library's save takes no pauses (installed types). Paused
        // for all of it, there is no workout to write.
        if (lengthMs > pausedMs) {
          void healthWriting.workoutFinished({ id: active.clientId, start: new Date(active.startedAt), end: new Date(end.getTime() - pausedMs) });
        }
        router.replace({ pathname: '/workout-end', params: { workout: active.clientId } });
      } else leaveEmpty();
    } catch (error) {
      named(error);
      setProblem({ row: FINISH, text: t('workout.finishFailed') });
    } finally {
      saving.current = false;
      setBusy(false);
      setClosing(false);
    }
  };
  const finishProblem = problem !== null && problem.row === FINISH ? <ProblemText style={[styles.text, { color: color.text }]} occurrence={problem}>{problem.text}</ProblemText> : null;

  // The cardio the program plans after today's weights (ADR-074 #3), as the Train card reads it: on the session's own day. Only
  // for a workout with a work set in it (an empty one is no session). Done is kept on the phone like a set, and found again.
  const cardioMinutes = active === null || worked.length === 0 ? null : cardioAfterLift(program, sessionDay);
  const cardioRecord = (records ?? []).find((r) => r.kind === 'cardio' && r.state !== 'REJECTED' && (r.body as components['schemas']['NewCardioSession']).day === sessionDay);
  const cardioLogged = cardioRecord !== undefined || cardioDone;
  // Taken back only while it was never sent: the contract has no delete for a cardio session (ADR-075 Ek 9). Not read back
  // yet (the records failed to load), it is tried: setEdits.forgetUnsent says whether it could.
  const cardioUndoable = cardioLogged && (cardioRecord === undefined ? cardioId !== null : cardioRecord.state === 'PENDING' && cardioRecord.attempted !== true);
  const cardioStatus = cardioLogged ? 'done' : cardioChoice;
  const cardioPending = cardioStatus !== 'done';
  const cardioDue = cardioMinutes !== null && cardioStatus === null;
  const cardioShown = cardioOpen && cardioMinutes !== null;
  const cardioPick: CardioPick = cardioPicked ?? { kind: startingKind(program, records ?? []), minutes: cardioMinutes ?? 0, effort: undefined };
  const logCardio = async (fromHealth: HealthCardio | null = null, doneAt: number = new Date().getTime()) => {
    if (saving.current || cardioMinutes === null) return;
    saving.current = true;
    setBusy(true);
    setCardioHealth(null);
    // Timed (K-1442): the minutes gone by, stopped early or past the goal; otherwise the minutes chosen. From Health (K-1443): its own.
    const minutes = fromHealth !== null ? fromHealth.minutes : cardioStartedAt === null ? cardioPick.minutes : minutesSince(cardioStartedAt, doneAt);
    const kind = fromHealth !== null ? fromHealth.kind : cardioPick.kind;
    try {
      const clientId = cardioId ?? newClientId();
      setCardioId(clientId);
      // Saved once: a clientId already on the phone (a try that said it failed) is not saved twice (queue.record).
      await recordCardio(queue, { clientId, day: sessionDay, minutes, kind, effort: cardioPick.effort, source: fromHealth === null ? 'MANUAL' : 'APPLE_HEALTH' });
      if (fromHealth !== null) setCardioPicked({ ...cardioPick, kind: fromHealth.kind });
      setCardioLoggedMinutes(minutes);
      setCardioStartedAt(null);
      void cardioClock.stop();
      setCardioDone(true);
      setUndo(null);
      setProblem((said) => (said?.row === CARDIO ? null : said));
      // Said, not only shown (K-815).
      announce(t('workout.cardio.loggedSaid', { minutes }));
    } catch (error) {
      named(error);
      setProblem({ row: CARDIO, text: t('workout.cardio.failed') });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };
  /**
   * The cardio logged, taken back (review of K-973, ADR-075 Ek 9): only while it was never sent. Sent, the contract has no way
   * to take it off the server, and it says so; the workout's discard does not touch it either (it is the day's, not the workout's).
   */
  const undoCardio = async () => {
    const target = cardioRecord?.clientId ?? cardioId;
    if (saving.current || target === null) return;
    saving.current = true;
    setBusy(true);
    try {
      if (await workoutEdits.forgetUnsent(target)) {
        setCardioId(null);
        setCardioDone(false);
        setCardioLoggedMinutes(null);
        setProblem((said) => (said?.row === CARDIO ? null : said));
        // Said, not only shown (K-815).
        announce(t('workout.cardio.undoneSaid'));
      } else {
        setProblem({ row: CARDIO, text: t('workout.cardio.undoLate') });
      }
    } catch (error) {
      named(error);
      setProblem({ row: CARDIO, text: t('workout.cardio.failed') });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };
  // Later today and Skip today send nothing: no catch-up is made (U7, ADR-074 #3); a cardio done later is marked Done on the Train tab (K-1274).
  // A choice is said in the Undo bar, which takes it back (the step is as it was); a Done is said on the step, with its own Undo.
  /**
   * Done on a timed cardio (K-1443, ADR-245): where Apple Health is connected, a watch's workout of the same time is offered first.
   * The reason and Continue come once, then Apple's sheet for workouts alone; after that Health is read at once. Nothing found (or
   * the same minutes), the cardio is logged as timed.
   */
  // A look-up still under way when the clock is stopped or started again is not this cardio's (Codex review): each Done is a run.
  const healthRun = useRef(0);
  const doneCardio = async () => {
    const doneAt = new Date().getTime(); // the clock stops here: the ask, the look-up and "Log N min" all read this moment
    const run = ++healthRun.current;
    if (cardioStartedAt === null || !services.health.available || !(await bothHealthConsents(services.consents))) return void logCardio(null, doneAt);
    const answer = await cardioClock.workoutsAnswer();
    if (run !== healthRun.current) return;
    if (answer === 'no') return void logCardio(null, doneAt); // Not now is kept: Health is not read (V3)
    if (answer === null) return void setCardioHealth({ phase: 'ask', doneAt });
    await lookUpHealth(doneAt, run);
  };
  const lookUpHealth = async (doneAt: number, run: number) => {
    if (cardioStartedAt === null) return;
    const { from, to } = healthWindow(cardioStartedAt, doneAt);
    const workouts = await services.health.readWorkouts(from, to).catch(() => []);
    if (run !== healthRun.current) return;
    const found = healthSuggestion(workouts, cardioStartedAt, doneAt, minutesSince(cardioStartedAt, doneAt));
    if (found === null) return void logCardio(null, doneAt);
    setCardioHealth({ phase: 'found', doneAt, ...found });
    announce(t('workout.cardio.health.foundSaid', { kind: t(`cardio.kind.${found.kind}`), minutes: found.minutes }));
  };
  const answerHealthAsk = async (go: boolean, doneAt: number) => {
    void cardioClock.answerWorkouts(go ? 'yes' : 'no');
    setCardioHealth(null);
    const run = healthRun.current;
    if (!go) return void logCardio(null, doneAt);
    await services.health.requestWorkouts().catch(() => undefined);
    if (run !== healthRun.current) return;
    await lookUpHealth(doneAt, run);
  };
  /** Start (K-1442): the clock counts from now, here and on the lock screen; "done" is set for the goal. */
  const startCardio = () => {
    const at = Date.now();
    setUndo(null);
    setCardioStartedAt(at);
    const run = { startedAt: at, minutes: cardioPick.minutes, kind: cardioPick.kind, effort: cardioPick.effort };
    void cardioClock.start(sessionDay, run, cardioPick.kind === undefined ? t('workout.cardio.title') : t(`cardio.kind.${cardioPick.kind}`));
  };
  /** Stop: nothing logged, the step as it was before Start. */
  const stopCardio = () => {
    healthRun.current += 1; // a Health look-up under way is let go
    setCardioHealth(null);
    setCardioStartedAt(null);
    void cardioClock.stop();
  };
  const chooseCardio = (choice: 'later' | 'skipped') => {
    if (cardioStartedAt !== null) stopCardio();
    const said = t(choice === 'later' ? 'workout.cardio.laterSaid' : 'workout.cardio.skipSaid');
    setCardioChoice(choice);
    setUndo({ said, run: () => setCardioChoice(null) });
    announce(said);
  };
  // Said with what it was, when said (ADR-200 #3): "Bike, 30 min logged."
  const cardioSaid =
    cardioStatus !== 'done'
      ? null
      : cardioPick.kind === undefined
        ? t('workout.cardio.loggedSaid', { minutes: cardioLoggedMinutes ?? cardioPick.minutes })
        : t('cardio.loggedKind', { kind: t(`cardio.kind.${cardioPick.kind}`), minutes: cardioLoggedMinutes ?? cardioPick.minutes });
  const cardioUndo = !cardioUndoable ? null : (
    <Pressable accessibilityRole="button" accessibilityLabel={t('workout.cardio.undoLabel')} onPress={() => void undoCardio()} disabled={busy} style={styles.link}>
      <Text style={[styles.text, styles.linkText, { color: color.text }]}>{t('workout.undo')}</Text>
    </Pressable>
  );
  const cardioProblem = problem !== null && problem.row === CARDIO ? <ProblemText style={[styles.text, { color: color.text }]} occurrence={problem}>{problem.text}</ProblemText> : null;
  const todaySession = program?.week?.find((s) => s.programDayId === dayId && s.date === sessionDay);

  // Finish, from anywhere (K-1585): with every set done it is the finish, one tap; with sets left, or a cardio clock running, one sheet asks
  // and has the other ways out. A finish the phone could not keep leaves what was on the screen, and says why.
  const onFinish = () => {
    setSwapping(false);
    if (active === null) leaveEmpty();
    else if (setsLeft(plans) > 0 || (cardioStartedAt !== null && cardioPending)) setEnding(true);
    else void finish();
  };
  // The header's Finish with nothing kept yet: there is nothing to finish or to say.
  const onEnd = () => {
    if (active !== null) return onFinish();
    // Finished with nothing logged: the moves put in it go too.
    void sessionExtras.forget().catch(named);
    router.back();
  };
  /**
   * Left open (ADR-075 #5, K-961): it counts for its week, Continue opens it again, the server closes it after
   * unfinished_session_close_hours. Left, it is paused: the hours away are not training time, whether the next set goes
   * on from where it stopped (goOn) or the finish comes with no set (the pause under way is counted to it).
   */
  const later = () => {
    if (active !== null && pauseRef.current.pausedAt === null) holdPause(toggle(pauseRef.current, new Date().getTime()), active.clientId);
    endRest();
    void cardioClock.stop(); // a cardio clock does not run on while the session waits (review of K-1442)
    announce(t('workout.ending.laterSaid', { hours: workoutParams.unfinishedSessionCloseHours }));
    router.back();
  };
  /**
   * Discarded (ADR-075 #5, K-998): nothing is saved. Once the server has it, it is deleted there first (offline then,
   * it says a connection is needed and keeps it); then the phone's records of it go, with its pause, skips and swaps. What it
   * held stays on the screen to bring back with Undo, as a new workout from the same start.
   */
  const discard = async () => {
    if (saving.current || active === null) return;
    saving.current = true;
    setBusy(true);
    const at = new Date().getTime();
    const gone = {
      startedAt: active.startedAt,
      programDayId: active.programDayId,
      sets: active.sets,
      pause: pauseRef.current,
      skips,
      swaps,
      left,
      behind,
      taken,
      cardio: cardioLogged,
      back: { workout: newClientId(), sets: active.sets.map(() => newClientId()) },
      at,
      pausedMs: pausedFor(pauseRef.current, at),
    };
    try {
      // On the server first once it may be there, with no send meanwhile (setEdits.discard).
      await workoutEdits.discard(active.clientId);
      void sessionPause.forget().catch(named);
      void cardioClock.stop();
      setCardioStartedAt(null);
      void sessionSkips.forget().catch(named);
      void sessionSwaps.forget().catch(named);
      void sessionExtras.forget().catch(named);
      endRest();
      setHeld([]);
      setEnding(false);
      setDiscarded(gone);
      setProblem(null);
      // Said, not only shown (K-815): the screen changes under VoiceOver's finger.
      announce(t(gone.cardio ? 'workout.ending.discardedCardio' : 'workout.ending.discarded'));
    } catch (error) {
      named(error);
      const offline = error instanceof TypeError || error instanceof NoAnswer;
      setProblem({ row: DISCARD, text: t(offline ? 'workout.ending.offline' : 'workout.ending.failed') });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };
  /**
   * The discarded workout back, as a new one from the same start: its sets, its pause, its skips and its swaps. Under the ids made
   * when it was discarded, so a try that failed half way and is tried again keeps what it had and adds the rest: the
   * queue saves a clientId once. A failure is said, and Undo stays to try again.
   */
  const undoDiscard = async () => {
    if (discarded === null || saving.current) return;
    saving.current = true;
    const { back } = discarded;
    try {
      await queue.record({
        kind: 'workout',
        body: { clientId: back.workout, startedAt: discarded.startedAt, ...(discarded.programDayId === null ? {} : { programDayId: discarded.programDayId }) },
      });
      for (const [index, set] of discarded.sets.entries()) {
        await queue.record({ kind: 'set', workoutClientId: back.workout, body: { ...set, clientId: back.sets[index] } });
      }
      if (discarded.pause.pausedAt !== null || discarded.pause.pausedMs > 0) await sessionPause.keep(back.workout, discarded.pause);
      if (Object.keys(discarded.skips).length > 0) await sessionSkips.keep(back.workout, discarded.skips);
      if (Object.keys(discarded.swaps).length > 0 || discarded.left.length > 0 || discarded.behind.length > 0 || discarded.taken.length > 0) {
        await sessionSwaps.keep(back.workout, discarded.swaps, discarded.left, { behind: discarded.behind, taken: discarded.taken });
      }
      setDiscarded(null);
      setProblem(null);
    } catch (error) {
      named(error);
      setProblem({ row: UNDO, text: t('workout.undoFailed') });
    }
    await refresh();
    saving.current = false;
  };

  // Adding a move outside the plan (K-416): found in the catalog by name or alias, on the phone (offline too).
  // The swaps and the moves swapped away from, kept with the workout once there is one (K-972, K-973); see Swap below.
  const keepSwaps = (next: Swaps, nextLeft: string[], nextBehind: string[] = behind, nextTaken: string[] = taken) => {
    setSwaps(next);
    setLeft(nextLeft);
    setBehind(nextBehind);
    setTaken(nextTaken);
    if (active !== null) void sessionSwaps.keep(active.clientId, next, nextLeft, { behind: nextBehind, taken: nextTaken }).catch(named);
  };
  const addMove = (id: string) => {
    setAdded((before) => (before.includes(id) ? before : [...before, id]));
    // A move swapped away from and added again is a move to do again, kept so (K-973): not closed when opened again.
    if (left.includes(id)) keepSwaps(swaps, left.filter((other) => other !== id), behind, taken);
    setPicked(id);
    setAdding(null);
    setCreating(null);
  };
  // Saved online (ADR-035): kept on the phone from the server's answer at once, so it is there offline later; then the
  // own moves read again.
  // Where an own move made before 1.0.2 is felt (K-1384): given once on the server, the move then read with its muscles; asked
  // once either way. Not sent (offline): it is asked again another day, nothing is lost.
  const askMuscles = (exerciseId: string, region: Region | null) => {
    setMusclesAsked((before) => [...(before ?? []), exerciseId]);
    if (region === null) {
      void services.musclesAsked?.mark(exerciseId).catch(named);
      return;
    }
    void api
      .PUT('/v1/custom-exercises/{exerciseId}/muscles', { params: { path: { exerciseId } }, body: { muscles: [...workoutParams.ownMoveRegions[region].muscles] } })
      .then(async ({ data: kept }) => {
        if (kept === undefined) return;
        await services.musclesAsked?.mark(exerciseId);
        await training.saved(kept);
        setOwn((before) => before.map((m) => (m.id === kept.id ? ownMove(kept) : m)));
      })
      .catch(named);
  };
  const saveOwn = async (body: components['schemas']['NewCustomExercise']): Promise<SaveOutcome> => {
    try {
      const { data: kept, error } = await api.POST('/v1/custom-exercises', { body });
      if (kept === undefined) {
        report({ name: error?.code ?? 'Unknown' }); // the limit or a rule: the code only, never the name typed
        return 'refused';
      }
      await training.saved(kept);
      const mine = await training.own(api);
      setOwn(mine.some((m) => m.id === kept.id) ? mine : [...mine, ownMove(kept)]);
      // On to its card (K-1382): its numbers, its place and the scope, as a catalog move's.
      setCreating(null);
      if (free) addMove(kept.id);
      else setCarding(kept.id);
      return 'saved';
    } catch (error) {
      named(error);
      return 'offline';
    }
  };
  // Nothing typed lists the catalog (by name), so a move can be picked without knowing what to type (K-1013).
  const inSession = new Set(entries.map((e) => e.exerciseId));
  const found = adding === null ? [] : adding.trim() === '' ? browseMoves([...moves.values()], inSession) : findMoves(adding, [...moves.values()], inSession);
  const addNote =
    adding !== null && adding.trim() !== '' && found.length === 0 ? (
      <Text style={[styles.small, { color: color.muted }]}>{t('workout.add.none')}</Text>
    ) : null;
  const typedName = adding?.trim() ?? '';
  const createButton =
    typedName === '' ? null : <Button label={t('workout.add.create', { name: typedName })} variant="secondary" size="sm" onPress={() => setCreating(typedName)} />;
  const addPanel =
    !ready ? null : creating !== null ? (
      <OwnMoveQuestions
        name={creating}
        catalog={[...moves.values()].filter((m) => !inSession.has(m.id))}
        onPick={(id) => {
          setCreating(null);
          setCarding(id);
        }}
        onSave={saveOwn}
        onBack={() => setCreating(null)}
      />
    ) : adding === null ? null : (
      <View
        testID="add-panel"
        style={styles.list}
        onLayout={(event: LayoutChangeEvent) => {
          // Opened low on the page, behind the dock: the page goes to the panel once, with the keyboard up (autoFocus), and a
          // list that grows as the person types does not pull it again.
          if (panelScrolled.current) return;
          panelScrolled.current = true;
          const to = Math.max(0, event.nativeEvent.layout.y - tokens.space.sm);
          frame.current.scrolled = to;
          scroller.current?.scrollTo({ y: to, animated: false });
        }}>
        <TextField label={t('workout.add.search')} value={adding} onChangeText={setAdding} onSearch={() => undefined} /* live search: the key only closes the keyboard */ autoFocus />
        {/* Create and Close together right under the field (K-1013: listed whole, a list's foot is a long way down). */}
        <View testID="add-actions" style={styles.addActions}>
          {createButton}
          <View style={styles.grow} />
          <Button label={t('workout.add.close')} variant="secondary" size="sm" onPress={() => setAdding(null)} />
        </View>
        {found.map((m) => (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={t('workout.add.pick', { name: exerciseName(m.id, moves) })}
            onPress={() => (free ? addMove(m.id) : setCarding(m.id))}
            style={({ pressed }) => [styles.move, { backgroundColor: color.surface }, pressed && styles.dim]}>
            <MoveThumb equipment={m.equipment} />
            <Text style={[styles.text, styles.grow, { color: color.text }]}>{exerciseName(m.id, moves)}</Text>
          </Pressable>
        ))}
        {addNote}
      </View>
    );

  // The card's answer (K-1382): just today, the move is this session's with its sets, at its place; every time the day comes,
  // the program's day gets it (PATCH /v1/program, undone from Edit) and the session reads it as a planned move. An edit that
  // does not go (offline, refused, the program changed) still adds it for today, and says so.
  const forToday = (id: string, choice: Choice) => {
    setMoreSets((before) => ({ ...before, [id]: choice.sets - workoutParams.addedMoveSets }));
    setAddedReps((before) => ({ ...before, [id]: choice.reps.min }));
    setAddedReps((before) => ({ ...before, [id]: choice.reps.min }));
    const after = choice.placement.after;
    if (after !== null) setAddedAfter((before) => ({ ...before, [id]: after }));
    addMove(id);
  };
  const addChosen = async (id: string, choice: Choice, scope: Scope) => {
    setCarding(null);
    setEveryFailed(false);
    if (scope === 'today' || program === null || day === null) {
      forToday(id, choice);
      return;
    }
    const days = editedDays(program).map((d) =>
      d.id === day.id ? { ...d, moves: placed(d.moves, { exerciseId: id, sets: choice.sets, reps: choice.reps }, choice.placement) } : d,
    );
    const edit = programEditOf(days, program);
    const answer = edit === null ? null : await editProgram(api, edit).catch(() => null);
    if (answer?.kind === 'done') {
      setData((before) => (before === null ? before : { ...before, program: { state: 'ready', value: answer.program } }));
      setAdding(null);
      setPicked(id);
      return;
    }
    forToday(id, choice);
    setEveryFailed(true);
  };
  const chosenMove = carding === null ? undefined : moves.get(carding);
  const addCard =
    chosenMove === undefined || day === null ? null : (
      <Modal animationType={reduceMotion ? 'none' : 'slide'} presentationStyle="pageSheet" onRequestClose={() => setCarding(null)}>
        <SafeAreaView style={[styles.sheet, { backgroundColor: color.background }]} edges={['top', 'bottom']}>
          <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
            <AddMoveCard
              move={chosenMove}
              dayName={dayName(day)}
              day={shown.map((p) => ({ exerciseId: p.exerciseId, sets: p.sets, reps: p.reps }))}
              program={(program?.days ?? []).flatMap((d) => d.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.baseSets, reps: e.reps })))}
              byId={moves}
              session
              onAdd={(choice, scope) => void addChosen(chosenMove.id, choice, scope)}
              onBack={() => setCarding(null)}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    );

  const name = (id: string) => exerciseName(id, moves);
  /** Skips kept with the workout once there is one; the last one can be undone. No rest goes on through a skip. */
  const keepSkips = (next: Skips) => {
    setSkips(next);
    if (active !== null) void sessionSkips.keep(active.clientId, next).catch(named);
  };
  const changeSkips = (next: Skips, said: string) => {
    const before = skips;
    const picked = moveId ?? null;
    setUndo({
      said,
      run: () => {
        keepSkips(before);
        if (picked !== null) setPicked(picked);
      },
    });
    keepSkips(next);
    endRest();
    // Said, not only shown (K-815).
    announce(said);
  };
  const skipThisSet = (current: number) => {
    if (moveId === undefined || row === null || plan === null) return;
    const before = skips[moveId] ?? NONE_SKIPPED;
    const set = Math.floor(current / sides);
    // The set's sides not done yet: a one-sided set skipped is both sides of it (the left kept if done).
    const sidesLeft = plan.rows.slice(set * sides, set * sides + sides).filter((r) => r.done === null && r.skipped !== true);
    changeSkips({ ...skips, [moveId]: { ...before, sets: [...before.sets, ...sidesLeft.map((r) => ({ side: r.side, set }))] } }, t('workout.setSkipped'));
    // As after a set logged: in a superset the partner comes next; else the move stays picked, and its
    // last set skipped, Next names the next one (C4).
    setPicked(group === undefined ? moveId : (nextInGroup(group[1], moveId, leftAfterThis).next ?? moveId));
  };
  const skipThisMove = () => {
    if (moveId === undefined) return;
    changeSkips({ ...skips, [moveId]: { ...(skips[moveId] ?? NONE_SKIPPED), move: true } }, t('workout.moveSkipped'));
    setPicked(nextId ?? moveId);
  };
  const bringBack = () => {
    if (moveId === undefined) return;
    keepSkips({ ...skips, [moveId]: { ...(skips[moveId] ?? NONE_SKIPPED), move: false } });
    setUndo(null);
  };
  /** The last skip or delete taken back (a skip: the move it was on picked again; a rest it ended does not come back). */
  const undoLast = () => {
    const run = undo?.run;
    setUndo(null);
    run?.();
  };

  /**
   * Swap (K-972, ADR-073 #6, ADR-075 #5): inside the workout it is the workout's own, for today only, and never asked of the
   * server (it refuses a swap for a day whose workout has started, ADR-073 Ek 3). The new move takes the planned one's place
   * with its sets, range and aim and no target of its own (applySwaps); the planned move again undoes it. What was done of
   * the old move stays on it. Kept with the workout once there is one; the last swap can be undone, until a set is logged.
   */
  const swapOptions =
    base === undefined || moveId === undefined || plan === null || plan.current === null
      ? []
      : swapChoices(base, moveId, inSession, (id) => moves.has(id)).map((id) => ({
          id,
          name: name(id),
          equipment: moves.get(id)?.equipment,
          back: id === base.exerciseId,
        }));
  const swapTo = (to: string, via?: { stay: string | null }) => {
    if (base === undefined || moveId === undefined) return;
    const before = swaps;
    const takenBefore = taken;
    // Swapped by the move the session started with: the planned move again is no swap.
    const next = Object.fromEntries(Object.entries(swaps).filter(([id]) => id !== base.exerciseId));
    const back = to === base.exerciseId;
    const said = t(back ? 'workout.swappedBack' : 'workout.swapped', { name: name(to) });
    const leftBefore = left;
    setUndo({
      said,
      run: () => {
        keepSwaps(before, leftBefore, behind, takenBefore);
        setPicked(moveId);
      },
    });
    // The move swapped away from is out of its superset (the new one takes its place), and the new one is in it. Done as a way
    // out of a taken move, it is kept as taken (K-1064).
    keepSwaps(
      back ? next : { ...next, [base.exerciseId]: to },
      [...new Set([...left.filter((id) => id !== to), moveId])],
      behind,
      via === undefined ? taken : [...new Set([...taken, moveId])],
    );
    // The rest running was for the move before: a swap changes what comes next, so the timer and its alert go, as for a skip.
    // Opened on the next move, the swap is for that one and the person stays where they are.
    if (via?.stay == null) endRest();
    else if (restBefore === moveId) {
      // From the move done's Up next: the rest before it now leads to the move swapped in, in that move's band (K-1370).
      setRestBefore(to);
      setRestBand(bandFor(moves.get(to)?.kind, restChoice));
    }
    setPicked(via?.stay ?? to);
    setSwapping(false);
    setTaking(null);
    // Said, not only shown (K-815).
    announce(said);
  };

  /**
   * A set done corrected (`next`) or deleted (null), K-972: never sent, in its place; else on the server first and
   * then here, in its old place (setEdits.ts). Offline then, it says a connection is needed and nothing changes. A
   * delete is said, and can be undone.
   */
  const changeSet = async (set: components['schemas']['NewSet'], next: { loadKg: number; reps: number } | null) => {
    if (saving.current || active === null) return;
    saving.current = true;
    setBusy(true);
    try {
      const gone = await workoutEdits.change(set.clientId, next === null ? null : { ...set, ...next });
      if (next === null && gone !== null) {
        // The rest that set began goes with it (review of K-1370): its timer, its alert, and the seconds it would have given the next set.
        if (set.exerciseId === restMove) endRest();
        announce(t('workout.setDeleted'));
        setUndo({ said: t('workout.setDeleted'), run: () => void restoreSet(gone) });
      }
      setEditing(null);
      setProblem((said) => (said?.row === EDIT ? null : said));
    } catch (error) {
      named(error);
      const offline = error instanceof TypeError || error instanceof NoAnswer;
      setProblem({ row: EDIT, text: t(offline ? 'workout.edit.offline' : 'workout.edit.failed') });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };
  /** A set deleted, back in its place; a failure is said, and its Undo stays to try again. */
  const restoreSet = async (gone: LocalRecord) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await workoutEdits.restore(gone);
    } catch (error) {
      named(error);
      announce(t('workout.undoFailed'));
      setUndo({ said: t('workout.undoFailed'), run: () => void restoreSet(gone) });
    }
    await refresh();
    saving.current = false;
    setBusy(false);
  };
  // The next move with sets left after `from`, in the session's order and round again to one left undone; -1 for none.
  const openAfter = (from: number) => {
    for (let step = 1; step < entries.length; step++) {
      const at = (from + step) % entries.length;
      if ((plans[at]?.current ?? null) !== null) return at;
    }
    return -1;
  };
  const nextAt = openAfter(selected);
  const nextId = entries[nextAt]?.exerciseId;
  /**
   * The rest between two moves (K-1370, ADR-170): the set that ended `done` was its last, and a move is left to go to. The same band
   * as between sets (G1 K-49: the muscles and the breath come back before the next work set; arastirma/ has no other number for a
   * change of move, so none is made up), for the next move's kind; Next ends it and the next move's first set keeps it as its rest.
   * Read at the press, so `nextId` is the move after the one just done.
   */
  const restBeforeNext = (done: Move) => {
    const next = nextId === undefined ? undefined : moves.get(nextId);
    if (next !== undefined && next.id !== done.id) startRest(done, next);
  };
  // Next from the move whose last set began the rest before the next one: the person is ready, so it ends as Ready ends one (it is
  // kept for the next set). Any other rest (between the sets of a move picked away from) is not Next's to end.
  const betweenShown = rest !== null && restBefore !== null && moveId === restMove;
  const goNext = (id: string) => {
    if (betweenShown) readyRest();
    setPicked(id);
  };
  /**
   * Taken (ADR-090 Ek 2, K-1064; G1 K-77): the move's equipment is busy. "Do it later" puts the planned move at the end of today's
   * order, a swap in the session does the move on other equipment (the same swapTo, so Undo, the superset and the planned move
   * again work as for Swap). Either way the move is kept as taken, sent with the finish for later suggestions. Opened on the
   * next move (`taking.back`), what is done leaves the person where they were.
   */
  // A move done with nothing but the body has no equipment somebody else could be on.
  const needsPlace = (id: string) => moves.get(id)?.load !== 'BODYWEIGHT';
  const takenOptions =
    base === undefined || moveId === undefined || plan === null || plan.current === null
      ? []
      : takenChoices({ base, current: moveId, inSession, known: (id) => moves.has(id), equipmentOf: (id) => moves.get(id)?.equipment, max: workoutParams.takenAlternativesMax, taken });
  // Later needs a move left to put it behind, and one of the plan (a move added here has no place in it to move).
  const canLater = base !== undefined && moveId !== undefined && plan !== null && plan.current !== null && nextAt >= 0;
  const canTake = moveId !== undefined && needsPlace(moveId) && (takenOptions.length > 0 || canLater);
  const doLater = () => {
    if (base === undefined || moveId === undefined) return;
    const behindBefore = behind;
    const takenBefore = taken;
    const back = taking?.back ?? null;
    const said = t('taken.laterSaid', { name: name(moveId) });
    setUndo({
      said,
      run: () => {
        keepSwaps(swaps, left, behindBefore, takenBefore);
        setPicked(moveId);
      },
    });
    keepSwaps(swaps, left, pushBehind(behind, base.exerciseId), [...new Set([...taken, moveId])]);
    // The move after this one, in the order as it was: it stays that move when this one goes to the end.
    // From the move done's Up next (`back`): the rest before that move has no move to lead to any more (K-1370).
    if (back === null || restBefore === moveId) endRest();
    setPicked(back ?? nextId ?? moveId);
    setTaking(null);
    announce(said);
  };
  const closeTaken = () => {
    if (taking?.back != null) setPicked(taking.back);
    setTaking(null);
  };
  const dots = (
    <MoveDots
      dots={entries.map((e, index) => {
        const status = plans[index] ?? null;
        return { id: e.exerciseId, name: name(e.exerciseId), status: status === null ? '' : exerciseStatus(status), done: status?.current === null };
      })}
      selected={selected}
      onPick={(id) => {
        setPicked(id);
        setEditing(null);
        // What was said on the cardio step stays with it.
        if (cardioOpen) setUndo(null);
        setCardioOpen(false);
      }}
    />
  );

  const sides = move?.unilateral === true ? 2 : 1;
  const heading =
    plan === null || plan.current === null
      ? ''
      : t('workout.setOf', { number: Math.floor(plan.current / sides) + 1, count: plan.rows.length / sides });
  // An added load left empty is none added: 0, the body alone (parseEntry logs it so).
  const noAddedLoad = move?.load === 'BODYWEIGHT_PLUS_EXTERNAL' && entry.load.trim() === '';
  const typedKg = row === null ? null : (parseLoad(entry.load, units, entry.loadKg) ?? (noAddedLoad ? 0 : null));
  // The weight to pick (K-973, Ek 8): a move of a weight with nothing in the field. Log set waits for it.
  const needsWeight = move !== undefined && row !== null && move.load === 'EXTERNAL' && entry.load.trim() === '';
  // What the server offered for this weight (ADR-075 #3), the phone choosing among it: the lighter load ("Too heavy?"), and
  // for a move at its first session (no target, no history) what the last set done on this side says: the weight found, or a
  // heavier one offered (calibrationRead). A side reads its own sets: the right side's first set is not the left's weight.
  const lighter = planned === undefined ? null : lighterOffer(planned, typedKg);
  const lastDone = plan === null || row === null ? null : (plan.rows.filter((r) => r.side === row.side && r.done !== null).at(-1)?.done ?? null);
  const sideKey = `${moveId ?? ''}-${row?.side ?? ''}`;
  const calibration =
    planned === undefined || move === undefined || records === null
      ? null
      : calibrationRead(planned, move, data?.gym ?? null, lastDone, hasHistory(planned, lastTime(records, move.id, active?.clientId ?? '')));
  const offer = ((): { text: string; toKg: number; calibrating: boolean } | null => {
    if (row === null || typedKg === null) return null;
    if (asked === rowKey && lighter !== null) return { text: t('workout.tooHeavy.ask'), toKg: lighter, calibrating: false };
    if (calibration?.kind === 'light' && putAway !== rowKey && !kept.includes(sideKey) && typedKg < calibration.nextKg)
      return { text: t('workout.calibrate.light', { load: formatLoad(calibration.nextKg, units) }), toKg: calibration.nextKg, calibrating: true };
    return null;
  })();
  const askTooHeavy = () => {
    setAsked(rowKey);
    setWentLighter(null);
    // Said, not only shown (K-815).
    announce(t('workout.tooHeavy.ask'));
  };
  const takeOffer = (toKg: number, calibrating: boolean) => {
    setEntry({ load: loadText(toKg, units), loadKg: toKg });
    if (moveId !== undefined) setAcceptedKg((before) => ({ ...before, [moveId]: toKg }));
    setAsked(null);
    setPutAway(rowKey);
    if (!calibrating) setWentLighter(rowKey);
    announce(t('workout.tooHeavy.used', { load: formatLoad(toKg, units) }));
  };
  const keepOffer = (calibrating: boolean) => {
    setAsked(null);
    setPutAway(rowKey);
    // "Keep" to the heavier weight is the answer for this move on this side: its later rows do not ask again.
    if (calibrating) setKept((before) => [...before, sideKey]);
  };
  const weightFound =
    calibration === null || calibration.kind !== 'found' ? null : <InsightLine text={t('workout.calibrate.found', { load: formatLoad(calibration.kg, units) })} />;
  // The analysis line (ADR-075 #4): what the sets of the move say against last time, in en.json's words with the server's
  // numbers. Read from the best set of today as the rows hold it, so a set corrected, deleted or skipped changes it by itself.
  const analysis =
    planned === undefined || plan === null
      ? null
      : moveInsight({
          planned,
          sets: plan.rows.flatMap((r) => (r.done === null ? [] : [r.done])),
          sides: move?.unilateral === true ? 2 : 1,
          held: program?.loadHeldSince !== undefined,
          units,
        });
  // The weight found is a thing to act on (the first sets of a move with no target are done), so it stays on the page; what the sets said
  // against last time is the sets done's own, opened with them (K-1207).
  const analysisLine = weightFound !== null || analysis === null ? null : <InsightLine text={analysis} />;
  const offerNote =
    offer === null || typedKg === null ? null : (
      <LoadNote
        text={offer.text}
        use={{ label: t('workout.tooHeavy.use', { load: formatLoad(offer.toKg, units) }), onPress: () => takeOffer(offer.toKg, offer.calibrating) }}
        keep={{ label: t('workout.tooHeavy.keep', { load: formatLoad(typedKg, units) }), onPress: () => keepOffer(offer.calibrating) }}
      />
    );
  /** One step of a box (the pad's minus and plus, VoiceOver's swipe); null where it would not move. The kg it lands on is kept (setEntry). */
  const stepIn = (id: string | undefined, of: Move | undefined, at: OpenBox, direction: 1 | -1): (() => void) | null => {
    if (of === undefined) return null;
    const open = entryIn(id, at.row);
    if (at.field === 'reps') {
      const reps = stepReps(open.reps, direction);
      return reps === null ? null : () => changeIn(id, at.row, { reps: String(reps) });
    }
    const kg = stepLoad(parseLoad(open.load, units, open.loadKg), direction, of, data?.gym, units);
    return kg === null ? null : () => changeIn(id, at.row, { load: loadText(kg, units), loadKg: kg });
  };
  const stepBox = (at: OpenBox, direction: 1 | -1) => stepIn(moveId, move, at, direction);
  // Under the set to do now: how many more reps were possible, on the sets that ask (repsLeftAsk.ts); a note asked for; what went wrong.
  const weightUnknown =
    planned !== undefined && move !== undefined && records !== null && move.load !== 'BODYWEIGHT' && planned.nextLoadKg === undefined && calibration?.kind !== 'found' && !hasHistory(planned, lastTime(records, move.id, active?.clientId ?? ''));
  const asksLeft = move !== undefined && plan !== null && plan.current !== null && asksRepsLeft({ kind: move.kind, set: Math.floor(plan.current / sides), sets: plan.rows.length / sides, weightUnknown });
  const repsLeft = asksLeft ? <RepsLeft aim={planned?.targetRir ?? null} value={entry.rir} onPick={(rir) => setEntry({ rir })} /> : null;
  const noteField =
    entry.note === null ? null : <TextField label={t('workout.note.label')} value={entry.note} onChangeText={(note) => setEntry({ note })} onFocus={() => setBox(null)} maxLength={workoutParams.noteMaxChars} multiline />;
  const pickLine = !needsWeight ? null : (
    <Text testID="pick-weight" style={[styles.small, styles.pick, { color: color.muted }]}>
      {planned === undefined ? t('workout.pick.why') : t('workout.pickFirst', { reps: repCount(planned.reps) })}
    </Text>
  );
  const setProblemLine =
    said === null ? null : (
      <ProblemText style={[styles.text, { color: color.text }]} occurrence={problem}>
        {said}
      </ProblemText>
    );
  // Where the row in use (the one typed into, else the one to do now) ends on the page: its table's top and its own place in it, as each
  // is laid out.
  const gridTop = useRef(0);
  const rowBottoms = useRef(new Map<string, number>());
  const gridHeight = useRef(0);
  const rowInUse = keyOf(openBox?.row ?? plan?.current ?? null);
  const gridPlaced = () => {
    const blockTop = moveId === undefined ? 0 : (blockTops.current.get(moveId) ?? 0);
    // Until the row itself is measured, the end of the table stands for it.
    frame.current.cardBottom = blockTop + gridTop.current + (rowBottoms.current.get(rowInUse) ?? gridHeight.current);
    reveal();
  };
  /** A touch in a move's own block makes it the one under way, and the page stays where the finger is. */
  const takeUp = (id: string) => {
    if (id !== moveId) touched.current = id;
    setPicked(id);
    if (id !== moveId) setEditing(null);
  };
  const addSetTo = (id: string) => {
    setMoreSets((before) => ({ ...before, [id]: (before[id] ?? 0) + 1 }));
    takeUp(id);
  };
  // The tick of another move's set: that move is taken up, then its set logged as Log set logs it, once the page is that move's.
  const toLog = useRef<string | null>(null);
  useEffect(() => {
    if (toLog.current === null || toLog.current !== moveId) return;
    toLog.current = null;
    void log();
  }); // `log` reads this render's move: it runs in the first one the move is under way in.
  const placeRow = useRef(gridPlaced);
  useEffect(() => {
    placeRow.current = gridPlaced;
  });
  // Another row in use, the same layout: its end is where the page looks now.
  useEffect(() => {
    if (rowBottoms.current.has(rowInUse)) placeRow.current();
  }, [rowInUse]);
  const grid =
    move === undefined || plan === null ? null : (
      <View
        testID="active-set"
        onLayout={(event: LayoutChangeEvent) => {
          gridTop.current = event.nativeEvent.layout.y;
          gridHeight.current = event.nativeEvent.layout.height;
          gridPlaced();
        }}>
        <SetGrid
          key={move.id}
          plan={plan}
          move={move}
          entryOf={entryOf}
          onChange={changeRow}
          onStep={(at, direction) => stepBox(at, direction)?.()}
          onLog={() => void log()}
          onEdit={(set, number) => setEditing({ set, number })}
          onAddSet={plan.skippedMove === true || left.includes(move.id) ? null : () => addSetTo(move.id)}
          box={openBox}
          onBox={(next) => setBox({ ...next, move: move.id, fresh: true })}
          busy={busy}
          onRowLayout={(at, event) => {
            rowBottoms.current.set(keyOf(at), event.nativeEvent.layout.y + event.nativeEvent.layout.height);
            if (keyOf(at) === rowInUse) gridPlaced();
          }}>
          {pickLine}
          {repsLeft}
          {noteField}
          {setProblemLine}
        </SetGrid>
      </View>
    );
  // The planned move whose place a move holds (itself when it is not swapped in or is outside the plan).
  const slotOf = (id: string) => entries.find((e) => e.exerciseId === id)?.base?.exerciseId ?? id;
  const linkWith = (partner: string) => {
    if (moveId !== undefined) setFormed((before) => new Map([...before, [newClientId(), [slotOf(moveId), slotOf(partner)]]]));
  };
  const unlink = () => {
    if (group !== undefined) setUnlinked((before) => [...before, group[0]]);
  };
  const partners = (group?.[1] ?? []).filter((id) => id !== moveId).map(name);
  // Sets are done in turn, so both need one left: a move with none is no partner, and begins no superset.
  const candidates =
    plan === null || plan.current === null
      ? []
      : entries.filter((e, at) => e.exerciseId !== moveId && groupOf(e.exerciseId) === undefined && (plans[at]?.current ?? null) !== null).map((e) => ({ id: e.exerciseId, name: name(e.exerciseId) }));
  const supersetBlock =
    moveId === undefined ? null : (
      <SupersetLink
        partners={partners}
        candidates={candidates}
        choosing={choosing}
        onLink={(partner) => {
          setMenu(null);
          linkWith(partner);
        }}
        onClose={() => setMenu(null)}
      />
    );
  const warmBlock =
    move === undefined || warming.length === 0 ? null : (
      <Warmups
        move={move}
        warmups={warming}
        done={warmupsDone(warmedUp, move)}
        gym={data?.gym}
        onLog={() => void logWarmup()}
        problem={problem !== null && problem.row === warmupKey ? problem.text : null}
        problemOccurrence={problem}
        busy={busy}
      />
    );
  // The move's head (prototype `.mh`): its name, and ONE "More" (K-1207): How to, History, Swap, Taken, Too heavy?, a note, Skip set,
  // Skip move, Superset, Add a move and Finish are rows of the sheet it opens, so during a set the page holds the set. Skip move
  // (K-972) is far from Skip set no more, but both are undone with Undo and the move's sets are kept: no discard.
  const canSkipMove = planned !== undefined && moveId !== undefined && plan !== null && plan.current !== null;
  // Swap (K-972): only a move of the plan with sets left, and where the server's list has another to offer.
  const canSwap = swapOptions.length > 0 && moveId !== undefined;
  const canLink = partners.length > 0 || candidates.length > 0;
  // Skip set (K-972): a move outside the plan has no count.
  const canSkipSet = planned !== undefined && row !== null && plan !== null && plan.current !== null;
  // A note and "Too heavy?" are about the set under way.
  const canNote = move !== undefined && row !== null && entry.note === null;
  // Finish is offered whenever something is logged, not only under End: the dock shows the set or Next, and a session that goes on and
  // on (a move that is never done) would have no way out (Evre 7, issue 684).
  const dockOffersFinish = !cardioShown && ((move !== undefined && row !== null) || nextId !== undefined);
  const canFinish = active !== null && worked.length > 0 && dockOffersFinish;
  const moreRows: MoreRow[] =
    moveId === undefined
      ? []
      : [
          { key: 'howto', label: t('demo.open'), accessibilityLabel: t('demo.openLabel', { exercise: name(moveId) }) },
          { key: 'history', label: t('history.open'), accessibilityLabel: t('history.openLabel', { exercise: name(moveId) }) },
          ...(!canSwap ? [] : [{ key: 'swap', label: t('workout.swap'), accessibilityLabel: t('swap.label', { move: name(moveId) }) }]),
          ...(!canTake ? [] : [{ key: 'taken', label: t('taken.open'), accessibilityLabel: t('taken.openLabel', { move: name(moveId) }) }]),
          ...(lighter === null || row === null ? [] : [{ key: 'tooHeavy', label: t('workout.tooHeavy.link'), accessibilityLabel: t('workout.tooHeavy.label') }]),
          ...(!canNote ? [] : [{ key: 'note', label: t('workout.note.add') }]),
          ...(!canSkipSet ? [] : [{ key: 'skipSet', label: t('workout.skipSet'), accessibilityLabel: t('workout.skipSetLabel') }]),
          ...(!canSkipMove ? [] : [{ key: 'skipMove', label: t('workout.skipMove'), accessibilityLabel: t('workout.skipMoveLabel', { name: name(moveId) }) }]),
          ...(!canLink ? [] : [partners.length > 0 ? { key: 'unlink', label: t('superset.unlink') } : { key: 'superset', label: t('superset.link') }]),
          ...(!ready || adding !== null || creating !== null ? [] : [{ key: 'add', label: t('workout.add.open') }]),
          ...(!canFinish ? [] : [{ key: 'finish', label: t('workout.finish') }]),
          // With every set done Finish asks nothing, so the end sheet's other ways out are reached from here (K-1585).
          ...(active === null || setsLeft(plans) > 0 ? [] : [{ key: 'discard', label: t('workout.ending.discard') }]),
        ];
  const pickMore = (key: string) => {
    setMoreOpen(false);
    if (moveId === undefined) return;
    if (key === 'howto') openHowTo();
    else if (key === 'history') router.push({ pathname: '/exercise-history', params: { exercise: moveId } });
    else if (key === 'swap') setSwapping(true);
    else if (key === 'taken') setTaking({ move: moveId, back: null });
    else if (key === 'tooHeavy') askTooHeavy();
    else if (key === 'note') setEntry({ note: '' });
    else if (key === 'skipSet') skipThisSet(plan?.current ?? 0);
    else if (key === 'skipMove') skipThisMove();
    else if (key === 'superset') setMenu({ move: moveId, choosing: true });
    else if (key === 'unlink') unlink();
    else if (key === 'add') setAdding('');
    else if (key === 'finish') onFinish();
    else if (key === 'discard') setEnding(true);
  };
  // A move skipped, opened again: it says so, and it can be brought back.
  const skippedMove = (
    <View style={[styles.undo, { backgroundColor: color.surface }]}>
      <Text style={[styles.text, styles.grow, { color: color.muted }]}>{t('workout.moveIsSkipped')}</Text>
      <Button label={t('workout.bringBack')} variant="secondary" size="sm" onPress={bringBack} />
    </View>
  );
  const openHowTo = () => router.push({ pathname: '/exercise', params: { exercise: moveId } });
  // "Set 2 of 3, 6-10 reps": said with the move's name (a screen reader reaches the name; the card shows no heading, Log set names the set).
  const setSaid = heading === '' ? '' : planned === undefined ? heading : [heading, repsText(planned.reps)].join(', ');
  // A rest between two sets counts (ADR-288 §3): the page stays as it is, its bar at the foot. Not while paused (the pause ends the rest), nor
  // over the cardio step or a discarded workout.
  const resting = rest !== null && pause.pausedAt === null && discarded === null && !cardioShown && move !== undefined && row !== null && plan !== null && plan.current !== null;
  // While it rests, what the last set said against last time takes this line's place: nothing under it moves, and the clock is at the foot.
  const saidInRest = !resting ? undefined : restMove === moveId && weightFound === null ? analysis : null;
  const facts = move === undefined ? null : <MoveFacts planned={planned} move={move} restSeconds={bandFor(move.kind, restChoice).low} saidInRest={saidInRest} />;
  const head =
    moveId === undefined ? null : (
      <View testID="move-head" style={styles.head}>
        <View style={styles.nameRow}>
          {/* Only the equipment class, and only when it is known (ADR-070 Ek 2 #3): a picture, not a control or a text (K-1207). */}
          {move?.equipment === undefined ? null : <MoveThumb equipment={move.equipment} />}
          <View style={styles.grow}>
            <Text
              accessibilityRole="header"
              accessibilityLabel={[name(moveId), setSaid].filter((part) => part !== '').join(', ')}
              style={[styles.name, { color: color.text }]}>
              {name(moveId)}
            </Text>
          </View>
          <MoreDots label={t('workout.more')} onPress={() => setMoreOpen(true)} />
        </View>
        {facts}
        {supersetBlock}
      </View>
    );
  const card =
    moveId === undefined ? null : move === undefined || plan === null ? (
      <Card>
        <Text style={[styles.text, { color: color.muted }]}>{t('workout.unknownMove')}</Text>
      </Card>
    ) : (
      <>
        {/* The order: what is to decide first, the warm-ups, then the move's sets as one table (ADR-288). */}
        {weightFound}
        {plan.skippedMove === true ? skippedMove : null}
        {offerNote}
        {/* Only on its own move, with its own move's load (a dot tapped meanwhile closes it). */}
        {editing === null || editing.set.exerciseId !== move.id ? null : (
          <EditSet
            key={editing.set.clientId}
            move={move}
            set={editing.set}
            number={editing.number}
            gym={data?.gym}
            onSave={(loadKg, reps) => void changeSet(editing.set, { loadKg, reps })}
            onDelete={() => void changeSet(editing.set, null)}
            onClose={() => setEditing(null)}
            problem={problem !== null && problem.row === EDIT ? problem.text : null}
            problemOccurrence={problem}
            busy={busy}
          />
        )}
        {warmBlock}
        {grid}
        {/* What the sets said is the rest's to say; once the move is done (no rest after its last set) it is said here. */}
        {plan.current === null ? analysisLine : null}
        {/* The move done: its form is asked here, while it is fresh (9b; ADR-094 Ek 2 › Uygulama #5). */}
        {plan.current === null && plan.rows.some((r) => r.done !== null) ? (
          <FormCheck name={name(move.id)} clean={!unclean.has(move.id)} onMark={(clean) => markForm(move.id, clean)} />
        ) : null}
      </>
    );
  // In a superset the move after this set is its partner (the round's order), else the next move of the day with sets left.
  const partner = group === undefined || moveId === undefined ? null : nextInGroup(group[1], moveId, leftAfterThis).next;
  const upNextId = partner !== null && partner !== moveId ? partner : nextId;
  const upNext =
    upNextId === undefined ? null : (
      <UpNext
        name={name(upNextId)}
        equipment={moves.get(upNextId)?.equipment}
        onTaken={
          moveId === undefined || upNextId === moveId || !needsPlace(upNextId)
            ? undefined
            : () => {
                // The sheet is the next move's; closing it, or choosing, comes back to the move under way.
                setPicked(upNextId);
                setTaking({ move: upNextId, back: moveId });
              }
        }
      />
    );

  const nextNumber = Math.floor((plan?.current ?? 0) / sides) + 1;
  // The next set to make, for the lock screen: "Up next · Set 2 · 28 kg × 6".
  const nextLine = (() => {
    if (!resting || row === null || move === undefined) return null;
    const { loadKg, reps } = row.suggested;
    const set = loadKg !== null && reps !== null ? setText({ loadKg, reps }, move, units) : reps !== null ? t('workout.goal.reps', { reps }) : null;
    const number = setNumberText(nextNumber, row.side);
    // No set to name (nothing to go on yet): the set's number alone.
    return set === null ? t('workout.setNumber', { number }) : t('workout.rest.upNext', { number, set });
  })();
  // The session on the lock screen and in the Dynamic Island (K-1390): what this page says now, in a few words. None once
  // discarded, over the cardio step, or for a session open too long to show a time.
  const thenId = upNextId !== undefined && upNextId !== moveId ? upNextId : undefined;
  const thenText = thenId === undefined ? '' : t('workout.live.then', { name: name(thenId) });
  // The rest between two moves (K-1370) as the bar over Next shows it: the activity is then the next move's, with the same clock.
  const betweenMoves = rest !== null && restBefore !== null && betweenShown && !resting && pause.pausedAt === null && discarded === null && !cardioShown && row === null;
  const restEnds = rest === null ? 0 : rest + (restBand.low + restShift) * 1000;
  // The rest's tones, played by the app while it is in front, whichever card is open (K-1449, ADR-243 Ek 1: in silent mode too, over
  // the music); with the sound on the screen stays awake until the rest's end, so a phone on the bench keeps the app in front.
  useRestTones({
    since: rest,
    endsAt: restEnds,
    soundOn,
    play: (kind) => void restTone.play(kind),
    awake: (on) => void (on ? activateKeepAwakeAsync(REST_AWAKE) : deactivateKeepAwake(REST_AWAKE)).catch(() => undefined),
  });
  const beforeAt = restBefore === null ? -1 : entries.findIndex((e) => e.exerciseId === restBefore);
  const beforePlan = beforeAt < 0 ? null : (plans[beforeAt] ?? null);
  const beforeMove = restBefore === null ? undefined : moves.get(restBefore);
  const beforeLine = (() => {
    if (beforePlan === null || beforePlan.current === null || beforeMove === undefined) return null;
    const first = beforePlan.rows[beforePlan.current];
    if (first === undefined) return null;
    const number = setNumberText(Math.floor(beforePlan.current / (beforeMove.unilateral ? 2 : 1)) + 1, first.side);
    const { loadKg, reps } = first.suggested;
    const set = loadKg !== null && reps !== null ? setText({ loadKg, reps }, beforeMove, units) : reps !== null ? t('workout.goal.reps', { reps }) : null;
    return set === null ? t('workout.setNumber', { number }) : t('workout.rest.justDone', { number, set });
  })();
  // The set under way as "Set 2 of 3 · 110 kg × 9" (K-1441): what "Set done" on the lock screen logs.
  const liveEntry = move === undefined || row === null ? null : parseEntry(entry.load, entry.reps, move, units, entry.loadKg);
  const liveSetDetail =
    liveEntry === null || move === undefined || plan === null || plan.current === null
      ? heading
      : t('workout.live.setDetail', {
          number: Math.floor(plan.current / sides) + 1,
          count: plan.rows.length / sides,
          // A side of a one-sided move is said, as Log set says it: "Set 1 of 3 · 20 kg × 10 · Left".
          set: row === null || row.side === 'BOTH' ? setText(liveEntry, move, units) : t('workout.live.sided', { set: setText(liveEntry, move, units), side: t(`workout.sideName.${row.side}`) }),
        });
  const liveNow: SessionNow | null =
    discarded !== null || stale || moveId === undefined
      ? null
      : cardioShown
        ? // The cardio under way (K-1442): its clock counts up on the lock screen, with Log it.
          cardioStartedAt === null || !cardioPending
          ? null
          : {
              phase: 'cardio',
              move: cardioPick.kind === undefined ? t('workout.cardio.title') : t(`cardio.kind.${cardioPick.kind}`),
              detail: t('workout.cardio.liveDetail', { minutes: cardioPick.minutes }),
              count: '',
              then: '',
              since: cardioStartedAt,
              endsAt: cardioStartedAt + workoutParams.cardioMinutesMax * 60_000,
              canDone: true,
              canRest: false,
              doneKey: runKey({ startedAt: cardioStartedAt }),
            }
      : betweenMoves && restBefore !== null
        ? // The next move's first set, as the page says it (K-1441): what to load while walking over.
          { phase: 'rest', move: name(restBefore), detail: beforeLine ?? t('workout.rest.between', { name: name(restBefore) }), count: '', then: '', since: rest ?? 0, endsAt: restEnds, canDone: false, canRest: true, doneKey: '' }
        : {
            phase: resting ? 'rest' : pause.pausedAt !== null ? 'paused' : 'set',
            move: name(moveId),
            // A move with every set done says what comes after it, in its place.
            detail: resting && nextLine !== null ? nextLine : pause.pausedAt !== null ? t('workout.paused') : heading === '' ? thenText : liveSetDetail,
            count: plan === null || plan.current === null ? '' : t('workout.live.count', { number: Math.floor(plan.current / sides) + 1, count: plan.rows.length / sides }),
            then: heading === '' && !resting ? '' : thenText,
            since: resting && rest !== null ? rest : 0,
            endsAt: resting ? restEnds : 0,
            // "Set done" logs what the screen would (the load typed, else the target); a set whose load is still to pick waits for the app.
            canDone: !resting && pause.pausedAt === null && row !== null && !needsWeight && liveEntry !== null,
            canRest: resting,
            doneKey: rowKey,
          };
  // A press on the lock screen or in the Dynamic Island (K-1441, ADR-241) does what the screen's own button does.
  const onLiveAction = (action: LiveAction, key: string) => {
    // "Set done" logs the set it was drawn for, and only while that set is still the one to do (review: a superset moves on).
    if (action === 'done' && liveNow?.phase === 'cardio' && key === liveNow.doneKey && !busy) void logCardio();
    else if (action === 'done' && liveNow?.phase === 'set' && liveNow.canDone && key === rowKey && !busy) void log();
    else if (action === 'more' && (resting || betweenMoves)) shiftRest(shiftNow.current + workoutParams.restAdjustSeconds);
    else if (action === 'skip' && resting) readyRest();
    else if (action === 'skip' && betweenMoves && nextId !== undefined) goNext(nextId);
  };

  /**
   * The number pad (K-1585), in the dock's place while a box is open. Minus and plus are the steppers' (the gym's own loads; the kg one
   * lands on is kept, so what is logged is that load and not the rounded number shown). Next goes from the weight to the reps, and from
   * the reps to the set saved; on a row still to come it closes the pad.
   */
  const pad = (() => {
    if (openBox === null || move === undefined || plan === null || cardioShown || discarded !== null) return null;
    const { row: at, field } = openBox;
    const open = entryOf(at);
    const isLoad = field === 'load';
    const type = (text: string) => changeRow(at, isLoad ? { load: text, loadKg: null } : { reps: text });
    const step = (direction: 1 | -1) => {
      const go = stepBox(openBox, direction);
      return go === null
        ? null
        : () => {
            go();
            setBox({ ...openBox, fresh: true });
          };
    };
    const saves = !isLoad && at === plan.current;
    const unit = t(units === 'METRIC' ? 'units.kgUnit' : 'units.lbUnit');
    return (
      <Keypad
        label={isLoad ? t(move.load === 'BODYWEIGHT_PLUS_EXTERNAL' ? 'workout.addedLabel' : 'workout.loadLabel', { unit }) : t('workout.repsLabel')}
        decimals={isLoad}
        onKey={(key) => {
          type(pressKey(boxText(open, field, units), key, { fresh: openBox.fresh, decimals: isLoad ? loadInputDecimals : 0 }));
          setBox({ ...openBox, fresh: false });
        }}
        less={step(-1)}
        more={step(1)}
        next={t(saves ? 'workout.pad.save' : 'workout.pad.next')}
        nextDisabled={saves && (busy || needsWeight)}
        onNext={() => {
          if (isLoad) setBox({ ...openBox, field: 'reps', fresh: true });
          else if (saves) {
            padSavedAt.current = new Date().getTime();
            void log();
          }
          else closeBox();
        }}
        onClose={closeBox}
      />
    );
  })();

  // The dock: the next thing to do where it is not a set's own tick. The move done, the next one with sets left; nothing left, the
  // finish. While the rest counts, Ready.
  // The last step's dock (K-973): Done, Later today, Skip today; then Finish (the way on once something was chosen).
  // The last step: what was said of a skip belongs to the weights, so it does not follow the person here.
  const openCardio = () => {
    setUndo(null);
    setCardioOpen(true);
  };
  // K-1442 (ADR-242): Start is the step's one button; while the clock runs, Done with the minutes gone by, and Stop.
  const cardioRunning = cardioStartedAt !== null && cardioPending;
  const cardioChoices =
    cardioMinutes === null || !cardioPending ? null : cardioRunning ? (
      <>
        <CardioDone startedAt={cardioStartedAt} onPress={() => void doneCardio()} disabled={busy} />
        <Button label={t('workout.cardio.stop')} accessibilityLabel={t('workout.cardio.stopLabel')} variant="secondary" onPress={stopCardio} disabled={busy} />
      </>
    ) : (
      <>
        <Button label={t('workout.cardio.start')} accessibilityLabel={t('workout.cardio.startLabel', { minutes: cardioPick.minutes })} variant={cardioStatus === null ? 'primary' : 'secondary'} onPress={startCardio} disabled={busy} />
        <Button label={t('workout.cardio.done', { minutes: cardioPick.minutes })} variant="secondary" onPress={() => void logCardio()} disabled={busy} />
        <View style={styles.pair}>
          <View style={styles.grow}>
            <Button label={t('workout.cardio.later')} variant="secondary" onPress={() => chooseCardio('later')} disabled={busy} />
          </View>
          <View style={styles.grow}>
            <Button label={t('workout.cardio.skip')} variant="secondary" onPress={() => chooseCardio('skipped')} disabled={busy} />
          </View>
        </View>
      </>
    );
  // Built outside the JSX (the raw-text guard reads what is inside it). Not while the clock runs: Done or Stop first.
  const cardioFinish = cardioRunning ? null : <Button label={t('workout.finish')} variant={cardioStatus === null ? 'secondary' : 'primary'} onPress={() => onFinish()} />;
  const cardioDock = (
    <View style={styles.cardioDock}>
      {cardioChoices}
      {cardioFinish}
    </View>
  );
  const dockButton =
    cardioShown ? (
      cardioDock
    ) : move !== undefined && row !== null ? (
      // The set is saved by its own tick, in its row (K-1585).
      null
    ) : nextId !== undefined ? (
      <Button label={t('workout.next', { name: name(nextId) })} onPress={() => !secondTap() && goNext(nextId)} />
    ) : active === null && (!ready || entries.length === 0) ? null : cardioDue ? (
      <Button label={t('workout.cardio.next')} onPress={openCardio} />
    ) : (
      <Button label={t(closing ? 'workout.saving' : 'workout.finish')} onPress={() => onFinish()} disabled={busy} busy={closing} />
    );
  // Paused (K-972, prototype `.pausebar`): said in the rest's place, with the way back.
  // Only what it is: the one Resume is the header's (a full touch target, one label).
  const pausedBar = (
    <View style={[styles.pausedBar, { backgroundColor: color.surface }]}>
      <Text style={[styles.text, styles.grow, { color: color.text }]}>{t('workout.paused')}</Text>
    </View>
  );
  // The moves whose form the finish still asks: those left before their last set (a move done was asked on its card, 9b).
  const unasked = worked.filter((id) => {
    const at = entries.findIndex((e) => e.exerciseId === id);
    return at < 0 || (plans[at]?.current ?? null) !== null;
  });
  const endSheet = (
    <EndSheet
      onFinish={() => void finish()}
      saving={closing}
      moves={unasked}
      named={moves}
      unclean={unclean}
      onMark={markForm}
      setsLeft={setsLeft(plans)}
      onLater={stale ? null : later}
      onDiscard={() => void discard()}
      onBack={() => setEnding(false)}
      cardioKept={cardioLogged}
      problem={problem !== null && (problem.row === DISCARD || problem.row === FINISH) ? problem.text : null}
      problemOccurrence={problem}
      busy={busy}
    />
  );
  const discardedPanel = (
    <View style={[styles.discarded, { backgroundColor: color.surface }]}>
      <Text style={[styles.text, { color: color.text }]}>{t(discarded?.cardio === true ? 'workout.ending.discardedCardio' : 'workout.ending.discarded')}</Text>
      {problem !== null && problem.row === UNDO && (
        <ProblemText style={[styles.text, { color: color.text }]} occurrence={problem}>
          {problem.text}
        </ProblemText>
      )}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('workout.undoLabel')} onPress={() => void undoDiscard()} style={styles.link}>
          <Text style={[styles.text, styles.linkText, { color: color.text }]}>{t('workout.undo')}</Text>
        </Pressable>
        <Button label={t('workout.ending.close')} variant="secondary" onPress={() => router.back()} />
      </View>
    </View>
  );
  // The rest (ADR-288 §3): a bar at the foot, the page over it as it was. Between the sets of a move Skip ends it; between two moves
  // (K-1370) it names the next one and stands over the dock's Next, while the move just done keeps its card. Not while paused (the pause
  // ends the rest), nor over the cardio step.
  const restBar =
    rest === null || !(resting || betweenMoves) ? null : (
      <RestTimer
        // Another rest is another clock: from its own start, its last seconds felt anew.
        key={rest}
        since={rest}
        band={restBand}
        shift={restShift}
        warn={restWarn}
        between={betweenMoves && restBefore !== null ? t('workout.rest.between', { name: name(restBefore) }) : undefined}
        skip={betweenMoves ? undefined : { label: t('workout.rest.readyLabel', { number: nextNumber }), onPress: () => !secondTap() && readyRest() }}
        onAdjust={shiftRest}
        sound={restSoundControl}
      />
    );
  const restShown = pause.pausedAt !== null && discarded === null ? pausedBar : restBar;
  // Built outside the JSX (the raw-text guard reads what is inside it).
  const restSlot =
    restShown === null ? null : (
      <View testID="rest-slot" onLayout={(event: LayoutChangeEvent) => setRestHeight(event.nativeEvent.layout.height)}>
        {restShown}
      </View>
    );
  const swapSheet =
    moveId === undefined ? null : <SwapSheet move={name(moveId)} options={swapOptions} onPick={swapTo} onClose={() => setSwapping(false)} />;
  const takenSheet =
    moveId === undefined ? null : (
      <TakenSheet
        move={name(moveId)}
        canLater={canLater}
        options={takenOptions.map((choice) => ({ id: choice.id, name: name(choice.id), equipment: moves.get(choice.id)?.equipment, done: choice.done }))}
        hasMore={swapOptions.length > takenOptions.length}
        onLater={doLater}
        onPick={(id) => swapTo(id, { stay: taking?.back ?? null })}
        onMore={() => {
          setTaking(null);
          setSwapping(true);
        }}
        onClose={closeTaken}
      />
    );
  const takingNow = taking !== null && taking.move === moveId;
  const dock =
    discarded !== null || (dockButton === null && restSlot === null) ? null : (
      <View testID="dock" style={[styles.dock, { borderTopColor: color.line }]}>
        {/* The rest is the dock's own first line (Evre 7 C2): it comes and goes at the foot, so the set card above it never moves a finger's width. */}
        {restSlot}
        {dockButton}
      </View>
    );
  // The program was made again (new days) or cannot be read: the workout under way can still be finished.
  const dayGone =
    active !== null && day === null && !free && data !== null ? (
      <Text style={[styles.text, { color: color.muted }]}>{t('workout.dayGone')}</Text>
    ) : null;
  const loadFailed = failed ? <Text style={[styles.text, { color: color.muted }]}>{t('workout.loadFailed')}</Text> : null;
  // Apple Health at the cardio's Done (K-1443): the reason with Continue, once; or the watch's workout, to use or not. Built outside
  // the JSX (the raw-text guard reads what is inside it).
  const asking = cardioHealth?.phase === 'ask';
  const healthFound = cardioHealth !== null && cardioHealth.phase === 'found' ? cardioHealth : null;
  const ownMinutes = cardioStartedAt === null || cardioHealth === null ? cardioPick.minutes : minutesSince(cardioStartedAt, cardioHealth.doneAt);
  const healthTitle = asking
    ? t('workout.cardio.health.askTitle')
    : healthFound === null
      ? ''
      : t('workout.cardio.health.found', { kind: t(`cardio.kind.${healthFound.kind}`), minutes: healthFound.minutes });
  const healthBody = asking ? <Text style={[styles.small, { color: color.muted }]}>{t('workout.cardio.health.askBody')}</Text> : null;
  const healthYes = asking ? (
    <Button label={t('workout.cardio.health.askYes')} size="sm" onPress={() => cardioHealth !== null && void answerHealthAsk(true, cardioHealth.doneAt)} disabled={busy} />
  ) : healthFound === null ? null : (
    <Button label={t('workout.cardio.health.use', { minutes: healthFound.minutes })} size="sm" onPress={() => void logCardio(healthFound, healthFound.doneAt)} disabled={busy} />
  );
  const healthNo = asking ? (
    <Button label={t('workout.cardio.health.askNo')} variant="secondary" size="sm" onPress={() => cardioHealth !== null && void answerHealthAsk(false, cardioHealth.doneAt)} disabled={busy} />
  ) : (
    <Button label={t('workout.cardio.health.keep', { minutes: ownMinutes })} variant="secondary" size="sm" onPress={() => void logCardio(null, cardioHealth?.doneAt)} disabled={busy} />
  );
  const cardioHealthCard =
    cardioHealth === null ? null : (
      <View testID="cardio-health" style={[styles.restCard, { backgroundColor: color.surface }]}>
        <Text style={[styles.text, styles.doneName, { color: color.text }]}>{healthTitle}</Text>
        {healthBody}
        <View style={styles.pair}>
          <View style={styles.grow}>{healthYes}</View>
          <View style={styles.grow}>{healthNo}</View>
        </View>
      </View>
    );
  // The last step in the session's place (K-973): the moves stay one tap away on their dots.
  const cardioPage =
    cardioMinutes === null ? null : (
      <>
        <CardioStep
          pick={cardioPick}
          onPick={(next) => {
            setCardioPicked(next);
            // The talk test marked while the clock runs is kept with it.
            if (cardioStartedAt !== null) void cardioClock.keep(sessionDay, { startedAt: cardioStartedAt, minutes: next.minutes, kind: next.kind, effort: next.effort });
          }}
          optional={todaySession?.short === true}
          said={cardioSaid}
          count={weekCount(program, sessionDay, cardioLogged)}
          startedAt={cardioStatus === 'done' ? null : cardioStartedAt}
        />
        {cardioHealthCard}
        {cardioUndo}
        {cardioProblem}
      </>
    );
  const moreSheet =
    moveId === undefined ? null : (
      <MoreSheet
        move={name(moveId)}
        info={move === undefined || typedKg === null || row === null ? null : platesLine(move, typedKg, data?.gym, units)}
        rows={moreRows}
        onPick={pickMore}
      />
    );
  const sheetBody =
    discarded !== null ? null : ending ? endSheet : swapping ? swapSheet : takingNow ? takenSheet : moreOpen ? moreSheet : null;
  const closeSheet = () => {
    if (ending) setEnding(false);
    else if (swapping) setSwapping(false);
    else if (takingNow) closeTaken();
    else setMoreOpen(false);
  };
  const sheet = sheetBody === null ? null : <BottomSheet onClose={closeSheet}>{sheetBody}</BottomSheet>;
  /** Another move of the session on the same page: its name, its facts and its sets; a touch in it takes it up. */
  const otherBlock = (id: string, its: components['schemas']['PlannedExercise'] | undefined, itsPlan: ExercisePlan | null) => {
    const of = moves.get(id);
    const openMenu = () => {
      takeUp(id);
      setMoreOpen(true);
    };
    const picture = of?.equipment === undefined ? null : <MoveThumb equipment={of.equipment} />;
    const table =
      of === undefined || itsPlan === null ? (
        <Text style={[styles.text, { color: color.muted }]}>{t('workout.unknownMove')}</Text>
      ) : itsPlan.skippedMove === true ? (
        <Text style={[styles.text, { color: color.muted }]}>{t('workout.skipped')}</Text>
      ) : (
        <SetGrid
          of={name(id)}
          plan={itsPlan}
          move={of}
          entryOf={(at) => entryIn(id, at)}
          onChange={(at, change) => changeIn(id, at, change)}
          onStep={(at, direction) => stepIn(id, of, at, direction)?.()}
          onLog={() => {
            toLog.current = id;
            takeUp(id);
          }}
          onEdit={(set, number) => {
            takeUp(id);
            setEditing({ set, number });
          }}
          onAddSet={left.includes(id) ? null : () => addSetTo(id)}
          box={null}
          onBox={(next) => {
            takeUp(id);
            setBox({ ...next, move: id, fresh: true });
          }}
          busy={busy}
        />
      );
    const its_ = of === undefined ? null : <MoveFacts under={false} planned={its} move={of} restSeconds={bandFor(of.kind, restChoice).low} />;
    return (
      <>
        <View style={styles.head}>
          <View style={styles.nameRow}>
            {picture}
            <View style={styles.grow}>
              <Text accessibilityRole="header" style={[styles.name, { color: color.text }]}>
                {name(id)}
              </Text>
            </View>
            <MoreDots label={t('workout.moreOf', { name: name(id) })} onPress={openMenu} />
          </View>
          {its_}
        </View>
        {table}
      </>
    );
  };
  const placeBlock = (id: string, top: number) => {
    blockTops.current.set(id, top);
    if (id !== moveId) return;
    // The blocks above it changed height as it was gone to: its top is where the page goes, until the person scrolls.
    if (following.current === id) goToBlock(id);
    gridPlaced();
  };
  const underWay_ = (
    <>
      {head}
      {card}
      {row === null ? upNext : null}
    </>
  );
  const blocks =
    entries.length === 0
      ? underWay_
      : entries.map((e, index) => (
          <View
            key={e.exerciseId}
            testID={index === selected ? 'block-now' : 'block'}
            onLayout={(event: LayoutChangeEvent) => placeBlock(e.exerciseId, event.nativeEvent.layout.y)}
            style={[styles.block, { backgroundColor: color.surface }]}>
            {index === selected ? underWay_ : otherBlock(e.exerciseId, e.planned, plans[index] ?? null)}
          </View>
        ));
  // Nothing in it yet: what to do first, over the one button.
  const emptyNote =
    !ready || entries.length > 0 || adding !== null || creating !== null || data === null ? null : (
      <Text style={[styles.text, { color: color.muted }]}>{t('workout.empty.line')}</Text>
    );
  // Not while it rests: the eye goes to the clock and the next set, and nothing else is offered.
  const addMoveButton =
    !ready || resting || betweenMoves || adding !== null || creating !== null || data === null ? null : (
      <Button label={t('workout.add.exercise')} variant={entries.length === 0 ? 'primary' : 'secondary'} onPress={() => setAdding('')} />
    );
  const session = (
    <>
      {blocks}
      {moveId !== undefined && move !== undefined && move.name !== undefined && move.muscles.length === 0 && musclesAsked !== null && !musclesAsked.includes(moveId) ? (
        <OwnMoveMusclesAsk name={move.name} onAnswer={(region) => askMuscles(moveId, region)} onDismiss={() => askMuscles(moveId, null)} />
      ) : null}
      {emptyNote}
      {addPanel}
      {addMoveButton}
      {addCard}
      {everyFailed && <ProblemText style={[styles.small, { color: color.text }]}>{t('addMove.everyFailed')}</ProblemText>}
      {dayGone}
      {ending ? null : finishProblem}
    </>
  );

  // The foot of the page leaves room for what stands over it: the rest timer when the dock carries it (it takes height from the
  // page), and the Undo bar (an overlay), each as measured, so the last rows are never left under them.
  // With nothing docked the page runs to the phone's edge, and it is the page that clears the home indicator.
  const foot = pad ?? dock;
  const belowPage = foot === null ? safeBelow : 0;
  // The last skip, said, with its Undo (K-972): over the foot of the page, above the dock, so it takes no height and nothing under
  // the finger moves when it comes (final walk of phase 7).
  const undoBar =
    undo === null || discarded !== null ? null : (
      <View
        testID="undo-bar"
        onLayout={(event: LayoutChangeEvent) => setUndoHeight(event.nativeEvent.layout.height)}
        style={[styles.undo, styles.overlay, { bottom: tokens.space.sm + belowPage }, { backgroundColor: color.surface, borderColor: color.line }]}>
        <Text style={[styles.text, styles.grow, { color: color.text }]}>{undo.said}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('workout.undoLabel')} onPress={undoLast} style={styles.link}>
          <Text style={[styles.text, styles.linkText, { color: color.text }]}>{t('workout.undo')}</Text>
        </Pressable>
      </View>
    );
  const roomBelow = tokens.space.lg + belowPage + (dock !== null && restSlot !== null ? restHeight : 0) + (undoBar === null ? 0 : undoHeight);

  return (
    <SafeAreaView testID="screen" style={[styles.safe, { backgroundColor: color.background }]} edges={foot === null ? ['top'] : ['top', 'bottom']}>
      <SessionLive now={liveNow} onAction={onLiveAction} />
      {/* The page and the dock rise above the keyboard (a number pad has no return key): Log set stays in reach. */}
      <KeyboardAvoidingView testID="keyboard-avoiding" style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.top}>
          {/* A workout discarded stands at its time (K-1493): no workout is under way, and the screen's opening is not its start. */}
          <SessionHeader since={stale ? null : discarded !== null ? Date.parse(discarded.startedAt) : (startedAt ?? openedAt)} stoppedAt={discarded?.at ?? null} onEnd={discarded === null ? onEnd : null} ending={closing} onLeave={active === null ? () => router.back() : stale || discarded !== null ? null : later} pause={discarded === null ? pause : { pausedAt: null, pausedMs: discarded.pausedMs }} onPause={discarded === null ? togglePause : null} />
          {/* The session's whole progress picture, always there over the page: a tap goes to that move. */}
          {discarded !== null || entries.length === 0 ? null : dots}
        </View>
        <View style={styles.page}>
          <ScrollView
            ref={scroller}
            testID="session-scroll"
            contentContainerStyle={[styles.body, { paddingBottom: roomBelow }]}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScrollBeginDrag={() => {
              following.current = null;
            }}
            onScroll={(event) => {
              frame.current.scrolled = event.nativeEvent.contentOffset.y;
            }}
            onLayout={(event) => {
              frame.current.viewport = event.nativeEvent.layout.height;
              reveal();
            }}>
            {data?.kept === true && <Text style={[styles.small, { color: color.muted }]}>{t('workout.kept')}</Text>}
            {loadFailed}
            {discarded !== null ? discardedPanel : cardioShown ? cardioPage : session}
          </ScrollView>
          {undoBar}
        </View>
        {foot}
        {/* End, Swap, Taken and the finish question rise over the session as sheets of short rows (Evre 7 C4); the page stays behind them. */}
        {sheet}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Whether a tap now is the second of a double tap on the pad's Next, which saved a set at `savedAt`. */
function isSecondTap(savedAt: number | null): boolean {
  return savedAt !== null && Date.now() - savedAt < workoutParams.padSecondTapMs;
}

/** The finish's own key for a problem: not a row of any move. */
const FINISH = 'finish';
/** The cardio step's own key for a problem. */
const CARDIO = 'cardio';
/** A correction's own key for a problem. */
const EDIT = 'edit';
/** A discard's own key for a problem. */
const DISCARD = 'discard';
/** An Undo's own key for a problem. */
const UNDO = 'undo';

const styles = StyleSheet.create({
  // Off the row it is about, by the table's own space.
  pick: { paddingVertical: tokens.space.xs },
  safe: { flex: 1 },
  sheet: { flex: 1 },
  sheetBody: { padding: tokens.space.lg },
  top: { paddingHorizontal: tokens.space.lg, gap: tokens.space.xs },
  pausedBar: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.card },
  body: { padding: tokens.space.lg, gap: tokens.space.sm },
  // A move's block runs edge to edge (ADR-288 §3): the page's own sides are taken back.
  block: { marginHorizontal: -tokens.space.lg, paddingHorizontal: tokens.space.md, paddingVertical: tokens.space.md, gap: tokens.space.sm },
  cardioDock: { gap: tokens.space.sm },
  pair: { flexDirection: 'row', gap: tokens.space.sm },
  dock: { paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.sm, gap: tokens.space.sm, borderTopWidth: tokens.border.hairline, alignItems: 'stretch' },
  undo: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.card },
  page: { flex: 1 },
  overlay: { position: 'absolute', left: tokens.space.lg, right: tokens.space.lg, bottom: tokens.space.sm, borderWidth: tokens.border.hairline },
  discarded: { gap: tokens.space.sm, padding: tokens.space.md, borderRadius: tokens.radius.card },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: tokens.space.lg },
  list: { gap: tokens.space.xs },
  head: { gap: tokens.space.xs },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.md },
  link: { minHeight: tokens.size.touch, justifyContent: 'center' },
  linkText: { textDecorationLine: 'underline' },
  move: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm, padding: tokens.space.sm, borderRadius: tokens.radius.card, minHeight: tokens.size.touch },
  addActions: { flexDirection: 'row', alignItems: 'center', gap: tokens.space.sm },
  dim: { opacity: tokens.opacity.dim },
  grow: { flex: 1 },
  name: { ...tokens.face.display, fontSize: tokens.type.heading },
  text: { fontSize: tokens.type.body },
  small: { fontSize: tokens.type.bodySmall },
  doneName: { fontWeight: tokens.weight.semibold, marginTop: tokens.space.sm },
  restCard: { gap: tokens.space.xs, paddingHorizontal: tokens.space.lg, paddingVertical: tokens.space.md, borderRadius: tokens.radius.card },
});
