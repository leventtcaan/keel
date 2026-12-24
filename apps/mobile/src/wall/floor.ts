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

export function createFloor({ api, now, newId, wall }: Options) {
  let view: FloorView | null = null;
  let failed = false;
  let readAt: number | null = null;
  // An answer to an older read changes nothing; one that began before a sign-out neither.
  let era = 0;
  let account = 0;
  const listeners = new Set<() => void>();
  const say = () => listeners.forEach((listener) => listener());

  /** Reads the floor again; says whether what shows is now the server's. What was read before stays while it is asked, and if it fails. */
  const read = async (): Promise<boolean> => {
    if (!wall.isOn()) return false;
    const mine = ++era;
    const { data } = await api.GET('/v1/wall/floor').catch(() => ({ data: undefined }));
    if (mine !== era) return view !== null;
    failed = data === undefined;
    if (data !== undefined) {
      view = data;
      readAt = now().getTime();
    }
    say();
    return !failed;
  };

  const change = (id: string, next: (item: FloorItem) => FloorItem) => {
    if (view === null) return;
    const each = (items: FloorItem[]) => items.map((item) => (item.id === id ? next(item) : item));
    view = { ...view, week: each(view.week), items: each(view.items) };
    say();
  };
  const drop = (id: string) => {
    if (view === null) return;
    const without = (items: FloorItem[]) => items.filter((item) => item.id !== id);
    view = { ...view, week: without(view.week), items: without(view.items) };
  };

  // Someone was hidden, here or under a rest: all of theirs goes, and only the server knows which that is. Unread, nothing is shown
  // rather than something of theirs.
  wall.onPersonHidden(async (id) => {
    if (view === null) return;
    drop(id);
    if (await read()) return;
    view = null;
    say();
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

    /** Said at once, and taken back if it never reached the server, so the button tells the truth and can be tried again. */
    nod: (id: string): void => {
      const item = [...(view?.week ?? []), ...(view?.items ?? [])].find((one) => one.id === id);
      if (item === undefined || item.nodded || item.mine !== undefined) return;
      const count = (by: number) => (one: FloorItem) => ({ ...one, nodded: by > 0, ...(one.nods === undefined ? {} : { nods: one.nods + by }) });
      change(id, count(1));
      const asOf = era;
      const undone = () => {
        // A read since then already says what the server has.
        if (asOf === era) change(id, count(-1));
      };
      void api.POST('/v1/wall/lines/{lineId}/nod', { params: { path: { lineId: id } } }).then(({ response }) => (response.ok ? track('WALL_NODDED') : undone()), undone);
    },

    /** Puts a finish note up; false when the server could not be told (nothing changed). */
    share: async (note: string): Promise<boolean> => {
      const mine = account;
      const { data } = await api.POST('/v1/wall/note', { body: { id: newId(), note } }).catch(() => ({ data: undefined }));
      if (data === undefined || mine !== account) return false;
      track('NOTE_SHARED');
      await read();
      return true;
    },
    /** Takes one's own down, a line or a note; false when the server could not be told. */
    takeDown: async (item: FloorItem): Promise<boolean> => {
      const mine = account;
      if (item.mine === 'LINE') {
        if (!(await wall.takeDown())) return false;
      } else {
        const answer = await api.DELETE('/v1/wall/notes/{noteId}', { params: { path: { noteId: item.id } } }).catch(() => null);
        if (answer === null || !answer.response.ok || mine !== account) return false;
      }
      drop(item.id);
      say();
      return true;
    },

    /** Sign-out: nothing of this one's floor is there for the next person. */
    forget: (): void => {
      era += 1;
      account += 1;
      view = null;
      failed = false;
      readAt = null;
      say();
    },
  };
}
