/**
 * The floor on the phone (K-1563, ADR-284): every member's line and finish note as the server listed them, the week's three above
 * them, a nod at each once, and one's own finish note after a workout. Kept in memory only. With the wall turned off nothing is
 * asked of the server and nothing is shown; which person left what is never known here.
 */
import type { components } from '@/api/schema';
import type { ApiClient } from '@/api/client';
import { track } from '@/telemetry/track';

import { wallParams } from './params';
import type { Wall } from './wall';

type Schemas = components['schemas'];
export type FloorView = Schemas['Floor'];
export type FloorItem = Schemas['FloorItem'];

export type Floor = ReturnType<typeof createFloor>;

type Options = { api: ApiClient; now: () => Date; newId: () => string; wall: Wall };

const MINUTE_MS = 60_000;

/**
 * The floor as it is drawn: what the server said, with the nods given since on it (its answer may be older than they are), and one's own
 * that fell past the feed's end put back by its days, so its dots are always there to take it down.
 */
function drawn(said: FloorView, given: ReadonlySet<string>): FloorView {
  const nodded = (item: FloorItem): FloorItem =>
    item.nodded || !given.has(item.id) ? item : { ...item, nodded: true, ...(item.nods === undefined ? {} : { nods: item.nods + 1 }) };
  const items = said.items.map(nodded);
  for (const own of said.own) {
    if ([...said.week, ...items].some((item) => item.id === own.id)) continue;
    const older = items.findIndex((item) => item.daysAgo > own.daysAgo);
    items.splice(older === -1 ? items.length : older, 0, own);
  }
  return { ...said, week: said.week.map(nodded), items };
}

export function createFloor({ api, now, newId, wall }: Options) {
  // What the server last said, the nods given here (on their way or arrived), and the two together, which is what shows.
  let said: FloorView | null = null;
  const given = new Set<string>();
  let view: FloorView | null = null;
  let failed = false;
  let readAt: number | null = null;
  // An answer to an older read changes nothing; one that began before someone was hidden, or before a sign-out, neither.
  let era = 0;
  let account = 0;
  // A finish note whose answer never came: tried again the same day it is the same note, not a second one that wipes the first.
  let unanswered: { note: string; day: string; id: string } | null = null;
  const listeners = new Set<() => void>();
  const say = () => listeners.forEach((listener) => listener());
  const draw = () => {
    view = said === null ? null : drawn(said, given);
    say();
  };

  /** Reads the floor again; says whether what shows is now the server's. What was read before stays while it is asked, and if it fails. */
  const read = async (): Promise<boolean> => {
    if (!wall.isOn()) return false;
    const mine = ++era;
    const { data } = await api.GET('/v1/wall/floor').catch(() => ({ data: undefined }));
    if (mine !== era) return false;
    failed = data === undefined;
    if (data !== undefined) {
      said = data;
      readAt = now().getTime();
    }
    draw();
    return !failed;
  };

  /** Nothing read so far is shown again, nor an answer still on its way. */
  const letGo = () => {
    era += 1;
    said = null;
    failed = false;
    readAt = null;
    draw();
  };

  // Someone was hidden, here or under a rest: all of theirs goes at once, and only the server knows which that is. So the whole floor
  // goes, and comes back only from a read that began after.
  wall.onPersonHidden(() => {
    if (said === null && readAt === null && era === 0) return; // never asked for
    letGo();
    void read();
  });

  return {
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** What was last read; null before that. Synchronous, for rendering (useSyncExternalStore). */
    current: (): FloorView | null => view,
    /** Whether the last read did not arrive. */
    failed: (): boolean => failed,
    read,
    /** For the card on Train: read when never read, or read a while ago; each look at the tab is not a request. */
    freshen: async (): Promise<void> => {
      if (readAt !== null && !failed && now().getTime() - readAt < wallParams.floorReadAgainAfterMinutes * MINUTE_MS) return;
      await read();
    },

    /**
     * Said at once, and taken back if it never reached the server, so the button tells the truth and can be tried again. It is kept
     * beside what the server said, not in it: a read that comes or fails meanwhile neither loses it nor makes it stay.
     */
    nod: (id: string): void => {
      const item = view === null ? undefined : [...view.week, ...view.items].find((one) => one.id === id);
      if (item === undefined || item.nodded || item.mine !== undefined) return;
      const mine = account;
      given.add(id);
      draw();
      const undone = () => {
        if (mine !== account) return;
        given.delete(id);
        draw();
      };
      void api.POST('/v1/wall/lines/{lineId}/nod', { params: { path: { lineId: id } } }).then(({ response }) => (response.ok ? track('WALL_NODDED') : undone()), undone);
    },

    /**
     * Puts a finish note up. The id of the sentence that stands now: this one's, or another's that was shared from another phone at the
     * same moment (CONFLICT); null when the server could not be told.
     */
    share: async (note: string): Promise<string | null> => {
      const mine = account;
      const day = now().toISOString().slice(0, 10); // the server's day for a note, UTC
      if (unanswered === null || unanswered.note !== note || unanswered.day !== day) unanswered = { note, day, id: newId() };
      const answer = await api.POST('/v1/wall/note', { body: { id: unanswered.id, note } }).catch(() => null);
      if (answer === null || mine !== account) return null;
      if (answer.data !== undefined) {
        unanswered = null;
        track('NOTE_SHARED');
        await read();
        return note;
      }
      if (answer.response.status !== 409) return null;
      unanswered = null;
      if (!(await read()) || said === null) return null;
      const stands = said.own.find((item) => item.mine === 'NOTE' && item.daysAgo === 0);
      return said.notes.find((one) => one.text === stands?.text)?.id ?? null;
    },
    /** Takes this one of one's own down, a line or a note, and no other; false when the server could not be told. */
    takeDown: async (item: FloorItem): Promise<boolean> => {
      const mine = account;
      if (item.mine === 'LINE') {
        if (!(await wall.takeDown(item.id))) return false;
      } else {
        const answer = await api.DELETE('/v1/wall/notes/{noteId}', { params: { path: { noteId: item.id } } }).catch(() => null);
        if (answer === null || !answer.response.ok || mine !== account) return false;
      }
      if (said !== null) {
        const without = (items: FloorItem[]) => items.filter((one) => one.id !== item.id);
        said = { ...said, week: without(said.week), items: without(said.items), own: without(said.own) };
      }
      draw();
      return true;
    },

    /** Sign-out: nothing of this one's floor is there for the next person. */
    forget: (): void => {
      account += 1;
      given.clear();
      unanswered = null;
      letGo();
    },
  };
}
