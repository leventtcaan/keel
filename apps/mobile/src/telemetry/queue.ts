/**
 * The phone's queue of what it counts and the errors it caught, until they are sent (ADR-230 #10): one SQLite table of its own
 * (`telemetry_queue`), beside the record store and apart from it. At most N rows (the oldest is dropped), a row not sent in a
 * month is deleted. Speaks to the same small slice of expo-sqlite as the record store (`SqlDatabase`), so tests run on node:sqlite.
 */
import type { SqlDatabase } from '@/sync/store';

export type QueueKind = 'event' | 'error';
export type QueueRow = { id: number; kind: QueueKind; body: unknown };

type Row = { id: number; kind: QueueKind; body: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export type TelemetryQueue = Awaited<ReturnType<typeof openTelemetryQueue>>;

export async function openTelemetryQueue(db: SqlDatabase, { maxRows, maxAgeDays, now = () => new Date() }: { maxRows: number; maxAgeDays: number; now?: () => Date }) {
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS telemetry_queue (
       id         INTEGER PRIMARY KEY AUTOINCREMENT,
       kind       TEXT    NOT NULL CHECK (kind IN ('event', 'error')),
       body       TEXT    NOT NULL,
       created_at INTEGER NOT NULL
     );`,
  );

  /** Rows past their age go; then the oldest beyond the limit. */
  async function trim(): Promise<void> {
    await db.runAsync('DELETE FROM telemetry_queue WHERE created_at < ?', [now().getTime() - maxAgeDays * DAY_MS]);
    await db.runAsync('DELETE FROM telemetry_queue WHERE id NOT IN (SELECT id FROM telemetry_queue ORDER BY id DESC LIMIT ?)', [maxRows]);
  }

  return {
    add: async (kind: QueueKind, body: unknown): Promise<void> => {
      await db.runAsync('INSERT INTO telemetry_queue (kind, body, created_at) VALUES (?, ?, ?)', [kind, JSON.stringify(body), now().getTime()]);
      await trim();
    },
    /** The oldest rows of a kind, at most `limit`, oldest first. */
    take: async (kind: QueueKind, limit: number): Promise<QueueRow[]> => {
      await trim();
      const rows = await db.getAllAsync<Row>('SELECT id, kind, body FROM telemetry_queue WHERE kind = ? ORDER BY id LIMIT ?', [kind, limit]);
      return rows.map((row) => ({ id: row.id, kind: row.kind, body: JSON.parse(row.body) as unknown }));
    },
    remove: async (ids: number[]): Promise<void> => {
      for (const id of ids) await db.runAsync('DELETE FROM telemetry_queue WHERE id = ?', [id]);
    },
    count: async (): Promise<number> => (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM telemetry_queue', []))?.n ?? 0,
    clear: async (): Promise<void> => {
      await db.runAsync('DELETE FROM telemetry_queue', []);
    },
  };
}
