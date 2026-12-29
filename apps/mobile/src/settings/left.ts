/**
 * What this person left for other members in an earlier version (ADR-282, ADR-284), for taking it down (K-1591, ADR-286 #4): this version
 * reads and shows nobody's, but those on an earlier one still see it. Whoever turned it off there is asked about nothing, as the privacy
 * policy says; the phone's own mark then says whether a line stands.
 */
import type { ApiClient } from '@/api/client';
import type { KeyValue } from '@/units/preference';

/** 'off' where the person turned it off in an earlier version. */
const ON = 'wall.on';
/** 'up' while a line of this person's was known to be up. */
const OWN = 'wall.own';

/** One thing left: a line or a finish note by its id and words, or, with neither read, the line this phone knows of. */
export type LeftItem = { kind: 'LINE' | 'NOTE'; id: string; text: string } | { kind: 'KNOWN' };

export type Left = ReturnType<typeof createLeft>;

export function createLeft({ api, kv }: { api: ApiClient; kv: KeyValue }) {
  const tell = (item: LeftItem) => {
    switch (item.kind) {
      case 'LINE':
        return api.DELETE('/v1/wall/lines/{lineId}', { params: { path: { lineId: item.id } } });
      case 'NOTE':
        return api.DELETE('/v1/wall/notes/{noteId}', { params: { path: { noteId: item.id } } });
      case 'KNOWN':
        return api.DELETE('/v1/wall/line');
    }
  };
  return {
    /** Everything of theirs that stands; nothing where it could not be read. */
    read: async (): Promise<LeftItem[]> => {
      if ((await kv.getItemAsync(ON)) === 'off') return (await kv.getItemAsync(OWN)) === 'up' ? [{ kind: 'KNOWN' }] : [];
      const { data } = await api.GET('/v1/wall/floor').catch(() => ({ data: undefined }));
      return (data?.own ?? []).flatMap(({ id, text, mine }) => (mine === undefined ? [] : [{ kind: mine, id, text }]));
    },
    /** False when the server did not do it: it still stands. */
    takeDown: async (item: LeftItem): Promise<boolean> => {
      const answer = await tell(item).catch(() => null);
      if (answer === null || !answer.response.ok) return false;
      if (item.kind !== 'NOTE') await kv.removeItemAsync(OWN);
      return true;
    },
    /** Sign-out: nothing of this one's for the next person. */
    forget: async (): Promise<void> => {
      await kv.removeItemAsync(ON);
      await kv.removeItemAsync(OWN);
    },
  };
}
