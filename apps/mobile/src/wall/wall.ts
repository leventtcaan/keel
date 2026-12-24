/**
 * The wall on the phone (K-1551, K-1552, ADR-282): while a rest between sets runs, one line (or finish note, ADR-284 #7) another
 * member left, and a nod back. The floor, all of them on one screen, is floor.ts.
 * The lines are read once as a workout opens, so a rest never waits for the network; without them (offline, none left, turned
 * off) the rest is the rest it was. Which lines were shown is kept on the phone only. No exercise, set or weight is ever sent.
 */
import type { components } from '@/api/schema';
import type { ApiClient } from '@/api/client';
import { track } from '@/telemetry/track';
import type { KeyValue } from '@/units/preference';

import { wallParams } from './params';

type Schemas = components['schemas'];
export type WallChoices = Pick<Schemas['Wall'], 'patterns' | 'words'>;
export type OwnLine = Schemas['OwnWallLine'];

const ON = 'wall.on';
/** The lines shown and the day of each, and the day the first line was last asked for: { id: 'YYYY-MM-DD' }. */
const SHOWN = 'wall.shown';
/** 'up' while a line of this person's is known to be up: with the wall off nothing is read, and Settings still offers to take it down (K-1556). */
const OWN = 'wall.own';
const INVITED = 'invited';
const DAY_MS = 86_400_000;

/** What a rest shows: a line, the nods one's own line got, with no line for this reader the invitation to leave one, or one's own just left. */
export type Card =
  | { kind: 'line'; id: string; text: string; daysAgo: number; nodded: boolean }
  | { kind: 'nods'; count: number; text: string }
  | { kind: 'first' }
  | { kind: 'left'; text: string };

export type Wall = Awaited<ReturnType<typeof createWall>>;

/** What came of hiding a person: done; the line was gone by then, so nobody was; or the server could not be told. */
export type Hidden = 'done' | 'gone' | 'failed';

type Options = { api: ApiClient; kv: KeyValue; now: () => Date; newId: () => string };

export async function createWall({ api, kv, now, newId }: Options) {
  let on = (await kv.getItemAsync(ON)) !== 'off';
  let shown = readShown(await kv.getItemAsync(SHOWN));
  let up = (await kv.getItemAsync(OWN)) === 'up';
  let wall: Schemas['Wall'] | null = null;
  // Whether this workout's own read answered: lines read for an earlier one may be gone from the wall since.
  let fresh = false;
  let card: Card | null = null;
  // The rest the card is for, and whether it still waits for the lines (the read can end after the rest began).
  let rest: number | null = null;
  let waiting = false;
  // Counted for one workout: opened again with the next.
  let lines = 0;
  let told = false;
  // An answer to an older read (the wall turned off, another workout) changes nothing; nor one that began before a sign-out.
  let era = 0;
  let account = 0;
  // A line whose answer never came: tried again it is the same line, not a second one that wipes the first with its nods.
  let unanswered: { pattern: string; word: string | undefined; id: string } | null = null;
  const listeners = new Set<() => void>();
  const hiddenListeners = new Set<() => void>();
  const say = () => listeners.forEach((listener) => listener());
  const show = (next: Card | null) => {
    card = next;
    say();
  };

  const keepUp = (next: boolean) => {
    if (next === up) return;
    up = next;
    void (next ? kv.setItemAsync(OWN, 'up') : kv.removeItemAsync(OWN)).catch(() => undefined);
  };

  const recently = (key: string): boolean => {
    const at = shown[key];
    return at !== undefined && now().getTime() - at < wallParams.againAfterDays * DAY_MS;
  };
  const mark = (key: string) => {
    // What may be shown again is forgotten: the list stays as short as two weeks of rests.
    shown = Object.fromEntries(Object.entries({ ...shown, [key]: now().getTime() }).filter(([kept]) => kept === key || recently(kept)));
    void kv.setItemAsync(SHOWN, JSON.stringify(shown)).catch(() => undefined);
  };

  const pick = (): Card | null => {
    if (!on || wall === null || !fresh) return null;
    if (!told && wall.own !== undefined && wall.own.newNods > 0) {
      told = true;
      void api.POST('/v1/wall/line/nods-seen').catch(() => undefined);
      return { kind: 'nods', count: wall.own.newNods, text: wall.own.text };
    }
    if (lines >= wallParams.linesPerWorkout) return null;
    const next = wall.lines.find((line) => !line.nodded && !recently(line.id));
    if (next !== undefined) {
      if (lines === 0) track('WALL_LINE_SHOWN');
      lines += 1;
      mark(next.id);
      return { kind: 'line', ...next };
    }
    if (wall.lines.length > 0 || wall.own !== undefined || recently(INVITED)) return null;
    mark(INVITED);
    return { kind: 'first' };
  };

  const read = async (): Promise<void> => {
    const mine = ++era;
    const { data } = await api.GET('/v1/wall');
    if (mine !== era || data === undefined) return;
    wall = data;
    fresh = true;
    keepUp(data.own !== undefined);
    if (waiting) {
      waiting = false;
      show(pick());
    } else say();
  };

  return {
    /** Synchronous, for rendering (useSyncExternalStore). */
    current: (): Card | null => card,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isOn: (): boolean => on,
    /** One's own line, once the wall was read. */
    own: (): OwnLine | null => wall?.own ?? null,
    /** Whether this phone knows a line of one's own is up: left or read here, and not taken down since. */
    lineUp: (): boolean => up,
    /** The sentences and words one's own line can be; null until the wall was read. */
    choices: (): WallChoices | null => wall,

    /** A workout opened: its lines are read, and it counts from none shown. */
    open: async (): Promise<void> => {
      lines = 0;
      told = false;
      fresh = false;
      if (on) await read().catch(() => undefined);
    },
    /** Read for Settings, where the own line is changed; says whether it could be. */
    load: async (): Promise<boolean> => {
      await read().catch(() => undefined);
      return wall !== null;
    },
    /** A rest began (its start), or none runs: each rest has its own card, and one that ended takes it away. */
    rest: (since: number | null): void => {
      if (since === rest) return;
      rest = since;
      waiting = since !== null && on && !fresh;
      show(since === null ? null : pick());
    },

    nod: (id: string): void => {
      if (card?.kind !== 'line' || card.id !== id || card.nodded) return;
      show({ ...card, nodded: true });
      // Said at once; taken back if it never reached the server, so the button tells the truth and can be tried again.
      const undone = () => {
        if (card?.kind === 'line' && card.id === id) show({ ...card, nodded: false });
      };
      void api.POST('/v1/wall/lines/{lineId}/nod', { params: { path: { lineId: id } } }).then(({ response }) => (response.ok ? track('WALL_NODDED') : undone()), undone);
    },
    /**
     * Never anything by whoever left this again (ADR-284 #6). Only the server knows who that is, so the lines read before are not
     * shown any more until they are read again without theirs; said as done only when the server did it.
     */
    hidePerson: async (id: string): Promise<Hidden> => {
      const answer = await api.POST('/v1/wall/lines/{lineId}/hide-person', { params: { path: { lineId: id } } }).catch(() => null);
      if (answer === null || !(answer.response.ok || answer.response.status === 404)) return 'failed';
      if (!answer.response.ok) {
        if (wall !== null) wall = { ...wall, lines: wall.lines.filter((line) => line.id !== id) };
        if (card?.kind === 'line' && card.id === id) show(null);
        return 'gone';
      }
      // An answer to a read that began before this may still hold theirs: it changes nothing.
      era += 1;
      fresh = false;
      if (wall !== null) wall = { ...wall, lines: [] };
      if (card?.kind === 'line') show(null);
      if (on) void read().catch(() => undefined);
      hiddenListeners.forEach((listener) => listener());
      return 'done';
    },
    /** For the floor, which shows the same people's: told at once when someone was hidden. */
    onPersonHidden: (listener: () => void): void => {
      hiddenListeners.add(listener);
    },

    /** One's line from now on; false when the server could not be told (nothing changed). */
    leave: async (pattern: string, word: string | undefined): Promise<boolean> => {
      const mine = account;
      if (unanswered === null || unanswered.pattern !== pattern || unanswered.word !== word) unanswered = { pattern, word, id: newId() };
      const { data } = await api.POST('/v1/wall/line', { body: { id: unanswered.id, pattern, ...(word === undefined ? {} : { word }) } }).catch(() => ({ data: undefined }));
      if (data === undefined || mine !== account) return false;
      unanswered = null;
      track('WALL_LINE_LEFT');
      keepUp(true);
      if (wall !== null) wall = { ...wall, own: data };
      if (rest !== null) card = { kind: 'left', text: data.text };
      say();
      return true;
    },
    /**
     * Takes one's line down: the one with this id or else the one this phone shows, so one left since from another phone stands. Turned
     * off, no line is read or shown, and it is whichever is up.
     */
    takeDown: async (id: string | undefined = on ? wall?.own?.id : undefined): Promise<boolean> => {
      const mine = account;
      const asked = id === undefined ? api.DELETE('/v1/wall/line') : api.DELETE('/v1/wall/lines/{lineId}', { params: { path: { lineId: id } } });
      const answer = await asked.catch(() => null);
      if (answer === null || !answer.response.ok || mine !== account) return false;
      // Another line than the one taken down may be known here already: it is still up.
      if (id === undefined || wall?.own === undefined || wall.own.id === id) {
        keepUp(false);
        if (wall !== null) wall = { ...wall, own: undefined };
      }
      say();
      // And one may be up that this phone does not know of.
      if (id !== undefined && on) void read().catch(() => undefined);
      return true;
    },

    set: async (next: boolean): Promise<void> => {
      on = next;
      if (!next) {
        era += 1;
        waiting = false;
        card = null;
      }
      say();
      await kv.setItemAsync(ON, next ? 'on' : 'off');
    },
    /** Sign-out: the next person has the wall on, and nothing of this one's. */
    forget: async (): Promise<void> => {
      era += 1;
      account += 1;
      fresh = false;
      on = true;
      shown = {};
      up = false;
      unanswered = null;
      wall = null;
      waiting = false;
      show(null);
      await kv.removeItemAsync(ON);
      await kv.removeItemAsync(SHOWN);
      await kv.removeItemAsync(OWN);
    },
  };
}

function readShown(kept: string | null): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(kept ?? '{}');
    if (typeof parsed !== 'object' || parsed === null) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === 'number'));
  } catch {
    return {};
  }
}
