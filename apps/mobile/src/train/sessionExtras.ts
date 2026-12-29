/**
 * What was put into the open session on top of its plan (K-1591): the moves added in it, with their place and numbers, and the
 * supersets linked or undone. Never sent: a move without a set is no part of the workout yet. Kept on the phone, so leaving the screen
 * loses none of it; gone at the finish, when it is discarded, and at sign-out. Before the first set there is no workout to keep it with,
 * so it is kept with the day the session was opened for (`beforeFirstSet`).
 */
import type { KeyValue } from '@/units/preference';

export type SessionExtras = {
  /** The moves added, in the order they were added. */
  added: string[];
  /** The move an added one stands after, the fewest reps chosen for it, and its sets past the usual, by the added move. */
  after: Record<string, string>;
  reps: Record<string, number>;
  sets: Record<string, number>;
  /** The supersets linked here, id to moves, and the ids of those undone. */
  formed: [string, string[]][];
  unlinked: string[];
};

export const NO_EXTRAS: SessionExtras = { added: [], after: {}, reps: {}, sets: {}, formed: [], unlinked: [] };

const KEY = 'train.extras';

const isId = (value: unknown): value is string => typeof value === 'string' && value !== '';
const ids = (value: unknown): string[] => (Array.isArray(value) ? value.filter(isId) : []);
const entriesOf = (value: unknown): [string, unknown][] => (typeof value === 'object' && value !== null ? Object.entries(value) : []);
const counts = (value: unknown): Record<string, number> => Object.fromEntries(entriesOf(value).filter((entry): entry is [string, number] => Number.isInteger(entry[1])));

/** The name a session with nothing logged yet is kept under: the phone's day it was opened on, and the program day, if it has one. */
export const beforeFirstSet = (today: string, programDay: string | undefined): string => `${today} ${programDay ?? 'empty'}`;

export type SessionExtrasStore = ReturnType<typeof createSessionExtras>;

export function createSessionExtras(kv: KeyValue) {
  return {
    /** What the session was given, as kept; none for another session, nothing kept, or what cannot be read. */
    async read(session: string): Promise<SessionExtras> {
      try {
        const kept = JSON.parse((await kv.getItemAsync(KEY)) ?? 'null') as ({ session?: unknown } & Partial<Record<keyof SessionExtras, unknown>>) | null;
        if (kept === null || kept.session !== session) return NO_EXTRAS;
        return {
          added: ids(kept.added),
          after: Object.fromEntries(entriesOf(kept.after).filter((entry): entry is [string, string] => isId(entry[1]))),
          reps: counts(kept.reps),
          sets: counts(kept.sets),
          formed: Array.isArray(kept.formed) ? kept.formed.filter(Array.isArray).flatMap(([id, moves]): [string, string[]][] => (isId(id) ? [[id, ids(moves)]] : [])) : [],
          unlinked: ids(kept.unlinked),
        };
      } catch {
        return NO_EXTRAS;
      }
    },
    async keep(session: string, extras: SessionExtras): Promise<void> {
      await kv.setItemAsync(KEY, JSON.stringify({ session, ...extras }));
    },
    async forget(): Promise<void> {
      await kv.removeItemAsync(KEY);
    },
  };
}
