/**
 * The program and the exercise catalog, for the Train tab and the session (K-405): read from the server, and kept on the
 * phone so a workout starts and runs offline (ADR-006). When the server cannot be reached, the copy kept from the last
 * read stands in, and says so (`kept`); the server's "none" (404) forgets it. Nothing here is computed — the program's
 * targets and this week's sets are the server's (K-217). Training is not health data: no consent gate (ADR-026).
 * The gym in use is kept the same way (K-417): the warm-ups and the plates per side are counted from its weights offline.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import { type Loaded, load } from '@/today/today';
import type { GymWeights } from '@/train/loadSteps';
import { programChanged } from '@/train/programChanges';
import type { KeyValue } from '@/units/preference';

type Schemas = components['schemas'];
type MoveHistory = Schemas['MoveHistory'];

/**
 * A move as the session, the summary and the history read it: the catalog's, or the user's own (K-416, ADR-035) with
 * the name they gave it — the catalog's names are the app's copy (`nameKey`), an own move's is the user's words.
 */
export type Move = Schemas['Exercise'] & { name?: string };

/** An own move as the catalog's: the engine's questions answered by the user; no muscles, swaps or setup to show. */
export function ownMove(own: Schemas['CustomExercise']): Move {
  const { id, name, kind, load: loadModel, equipment, unilateral, muscles } = own;
  // Its muscles, main first (ADR-180 #5): its picker group, its chips and Progress's map; none for a move made before 1.0.2.
  return { id, nameKey: '', name, kind, muscles: muscles ?? [], alternatives: [], load: loadModel, equipment, unilateral, setupFields: [] };
}

/** The catalog's moves and the user's own, by id: what a set's exerciseId names. */
export function movesOf(data: TrainData | null, own: Move[]): Map<string, Move> {
  const catalog: Move[] = data?.exercises.state === 'ready' ? data.exercises.value : [];
  return new Map([...catalog, ...own].map((m) => [m.id, m]));
}

export type TrainData = {
  program: Loaded<Schemas['Program']>;
  exercises: Loaded<Schemas['Exercise'][]>;
  /** The weights of the gym in use; absent when no gym is in use, or none was ever read. */
  gym?: GymWeights;
  /** At least one part is the copy kept on the phone, not the server's answer just now. */
  kept: boolean;
};

const PROGRAM = 'train.program';
const EXERCISES = 'train.exercises';
const GYM = 'train.gym';
const HISTORY = 'train.history';
const OWN = 'train.own';
const SETUP = 'train.setup';
const RECENT = 'train.recent';

/** The gym marked current, as weights to round to: "none" when no gym is in use (its kept copy goes). */
function gymInUse(read: Loaded<Schemas['Gym'][]>): Loaded<GymWeights> {
  if (read.state !== 'ready') return read;
  const gym = read.value.find((g) => g.current);
  if (gym === undefined) return { state: 'none' };
  return {
    state: 'ready',
    value: {
      barKg: gym.barKg ?? null,
      platesKg: gym.platesKg,
      dumbbellsKg: gym.dumbbellsKg,
      stackStepKg: gym.stackStepKg ?? null,
      machineStepsKg: Object.fromEntries(gym.machines.map((m) => [m.exerciseId, m.stepKg])),
    },
  };
}

export type TrainingCache = ReturnType<typeof createTrainingCache>;

/**
 * The reads and the kept copies. A sign-out bumps the generation: a read still on its way then keeps nothing — the
 * program it brings is the last account's (the same guard as the unit preference's, K-310).
 */
/**
 * `onProgram`: the program as the server answered it (null: none), for whoever must follow it — the reminders' week off
 * (ADR-037 › 51b). Not called for a kept copy (nothing new) nor for a read that began for the account that left.
 */
export function createTrainingCache(kv: KeyValue, onProgram?: (program: Schemas['Program'] | null) => void) {
  let generation = 0;

  /** The server's answer kept; a failure answered from the kept copy; "none" forgets it. */
  async function withCopy<T>(key: string, read: Loaded<T>, startedIn: number): Promise<{ read: Loaded<T>; kept: boolean }> {
    if (read.state === 'ready' || read.state === 'none') {
      if (startedIn === generation) {
        await (read.state === 'ready' ? kv.setItemAsync(key, JSON.stringify(read.value)) : kv.removeItemAsync(key));
      }
      return { read, kept: false };
    }
    if (read.state !== 'failed') return { read, kept: false };
    const copy = await kv.getItemAsync(key);
    if (copy === null) return { read, kept: false };
    try {
      return { read: { state: 'ready', value: JSON.parse(copy) as T }, kept: true };
    } catch {
      return { read, kept: false }; // a copy that cannot be read is no copy
    }
  }

  /** Every move's kept first page of history, by move id; a copy that cannot be read is none. */
  async function histories(): Promise<Record<string, MoveHistory>> {
    const copy = await kv.getItemAsync(HISTORY);
    if (copy === null) return {};
    try {
      const kept: unknown = JSON.parse(copy);
      // Before K-1266 the key held a year of workouts (an array): that copy is none.
      return typeof kept === 'object' && kept !== null && !Array.isArray(kept) ? (kept as Record<string, MoveHistory>) : {};
    } catch {
      return {};
    }
  }

  /** Every move's setup, by move id; a copy that cannot be read is none. */
  async function setups(): Promise<Record<string, Record<string, string>>> {
    const copy = await kv.getItemAsync(SETUP);
    if (copy === null) return {};
    try {
      return JSON.parse(copy) as Record<string, Record<string, string>>;
    } catch {
      return {};
    }
  }

  return {
    /**
     * A program the server answered to a change of it (a day added, an edit, a rebuild, an undo): the one place every path that
     * changes the program meets (api/programFollower.ts). Kept as the offline copy, handed to whoever follows the program (the
     * reminders), and announced to the screens in view. A read begun for the account that left keeps nothing.
     */
    async follow(program: Schemas['Program'], changed = true, era: number = generation): Promise<void> {
      if (era !== generation) return;
      await kv.setItemAsync(PROGRAM, JSON.stringify(program));
      if (era !== generation) return;
      onProgram?.(program);
      // The screens in view read again, as after a save (ADR-090 Ek 1, K-1051's saved-changes signal).
      if (changed) programChanged();
    },
    /** The account's era: taken when a request begins, so an answer that comes once the account left is dropped. */
    era: (): number => generation,
    async read(api: ApiClient): Promise<TrainData> {
      const startedIn = generation;
      const [program, exercises, gym] = await Promise.all([
        load(() => api.GET('/v1/program')).then((read) => {
          if (startedIn === generation && (read.state === 'ready' || read.state === 'none')) onProgram?.(read.state === 'ready' ? read.value : null);
          return withCopy(PROGRAM, read, startedIn);
        }),
        load(() => api.GET('/v1/exercises')).then((read) => withCopy(EXERCISES, read, startedIn)),
        load(() => api.GET('/v1/gyms')).then((read) => withCopy(GYM, gymInUse(read), startedIn)),
      ]);
      // The gym's copy does not mark the read as kept: the screen's "kept" note is about the program it shows.
      return {
        program: program.read,
        exercises: exercises.read,
        ...(gym.read.state === 'ready' ? { gym: gym.read.value } : {}),
        kept: program.kept || exercises.kept,
      };
    },
    /**
     * A move's history (K-1266, K-1259): a page of the server's sessions that have it, newest first, with no limit in time, and
     * its records of all time. The first page is kept for the move (offline it answers from the copy); an older page, asked by
     * the cursor `before`, is not.
     */
    async moveHistory(api: ApiClient, exerciseId: string, before?: string): Promise<{ read: Loaded<MoveHistory>; kept: boolean }> {
      const startedIn = generation;
      const read = await load(() =>
        api.GET('/v1/exercises/{exerciseId}/history', { params: { path: { exerciseId }, query: before === undefined ? {} : { before } } }),
      );
      if (before !== undefined) return { read, kept: false };
      const all = await histories();
      if (read.state === 'ready' || read.state === 'none') {
        if (startedIn !== generation) return { read, kept: false };
        const { [exerciseId]: _, ...others } = all;
        await kv.setItemAsync(HISTORY, JSON.stringify(read.state === 'ready' ? { ...others, [exerciseId]: read.value } : others));
        return { read, kept: false };
      }
      const copy = read.state === 'failed' ? all[exerciseId] : undefined;
      return copy === undefined ? { read, kept: false } : { read: { state: 'ready', value: copy }, kept: true };
    },
    /**
     * The workouts from `from` to `to` (K-1488: the sessions of this week and the last on the Train tab), kept for offline like the
     * program; offline it answers from the copy, saying so. The copy is of the last range asked: the screen keeps the days it shows.
     */
    async recent(api: ApiClient, from: string, to: string): Promise<{ read: Loaded<Schemas['Workout'][]>; kept: boolean }> {
      const startedIn = generation;
      const read = await load(() => api.GET('/v1/workouts', { params: { query: { from, to } } }));
      return withCopy(RECENT, read, startedIn);
    },
    /** The user's own moves (K-416), kept for offline like the catalog; none when unread and nothing kept. */
    async own(api: ApiClient): Promise<Move[]> {
      const startedIn = generation;
      const read = await load(() => api.GET('/v1/custom-exercises')).then((answer) => withCopy(OWN, answer, startedIn));
      return read.read.state === 'ready' ? read.read.value.map(ownMove) : [];
    },
    /** The user's own moves as kept on this phone, without asking the server; none kept (or unreadable): null. */
    async keptOwn(): Promise<Move[] | null> {
      const copy = await kv.getItemAsync(OWN);
      if (copy === null) return null;
      try {
        return (JSON.parse(copy) as Schemas['CustomExercise'][]).map(ownMove);
      } catch {
        return null; // a copy that cannot be read is no copy
      }
    },
    /**
     * The program as kept on this phone, without asking the server (the Train tab's offline copy); none kept (or
     * unreadable): null. This week reads it when the server's program cannot be read, as the Train tab does.
     */
    async keptProgram(): Promise<Schemas['Program'] | null> {
      const copy = await kv.getItemAsync(PROGRAM);
      if (copy === null) return null;
      try {
        return JSON.parse(copy) as Schemas['Program'];
      } catch {
        return null; // a copy that cannot be read is no copy
      }
    },
    /** A move just saved (K-416): kept at once from the server's answer, so the next read offline has it. */
    async saved(move: Schemas['CustomExercise']): Promise<void> {
      const startedIn = generation;
      const copy = await kv.getItemAsync(OWN);
      let kept: Schemas['CustomExercise'][] = [];
      try {
        kept = copy === null ? [] : (JSON.parse(copy) as Schemas['CustomExercise'][]);
      } catch {
        kept = []; // a copy that cannot be read is no copy
      }
      if (startedIn !== generation) return; // signed out meanwhile: the move was the last account's
      await kv.setItemAsync(OWN, JSON.stringify([...kept.filter((m) => m.id !== move.id), move]));
    },
    /** The user's setup of a move — seat, pad, grip — kept on the phone only (K-418, ADR-017); none yet: empty. */
    async setup(exerciseId: string): Promise<Record<string, string>> {
      return (await setups())[exerciseId] ?? {};
    },
    async saveSetup(exerciseId: string, values: Record<string, string>): Promise<void> {
      const startedIn = generation;
      const kept = Object.fromEntries(
        Object.entries(values)
          .map(([field, value]) => [field, value.trim()])
          .filter(([, value]) => value !== ''),
      );
      const all = await setups();
      if (startedIn !== generation) return; // signed out meanwhile: the setup was the last account's
      await kv.setItemAsync(SETUP, JSON.stringify({ ...all, [exerciseId]: kept }));
    },
    /** The kept copies belong to the account: they go at sign-out. */
    async forget(): Promise<void> {
      generation += 1;
      await Promise.all([PROGRAM, EXERCISES, GYM, HISTORY, OWN, SETUP, RECENT].map((key) => kv.removeItemAsync(key)));
    },
  };
}
