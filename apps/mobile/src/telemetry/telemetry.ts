/**
 * What the app counts and the errors it catches, sent to our own server only (ADR-230, V2, V3): the event is a name from the
 * contract's closed list with fields that are enums, a boolean or a bounded number, never a value, a name or a text of the
 * person's. Written to the phone's queue first (queue.ts) and sent when the app comes to the front, right after sign-in, and
 * when enough has gathered; before sign-in it waits, at sign-out it is dropped (it is the account's). A switch in Settings
 * (default on) stops it all and empties the queue. The three steps before sign-in (ADR-280 #3) are apart from the queue: sent
 * at once to an open route that only adds them to a daily total, with the app version and nothing else.
 */
import type { ApiClient } from '@/api/client';
import type { components } from '@/api/schema';
import type { SqlDatabase } from '@/sync/store';
import type { KeyValue } from '@/units/preference';

import { type CleanError, cleanError } from './clean';
import { nativeReports } from './nativeDiagnostics';
import { type TelemetryParams, telemetryParams } from './params';
import { type QueueRow, openTelemetryQueue } from './queue';

type ProductEvent = components['schemas']['ProductEvent'];
export type StepName = components['schemas']['AnonymousEventName'];
export type StepOutcome = components['schemas']['EventOutcome'];
export type Channel = components['schemas']['AcquisitionChannel'];
type Build = components['schemas']['AppBuild'];

export type EventName = ProductEvent['name'];
/** The contract's own fields and no other: free text has nowhere to go (a field the contract lacks is a compile error). */
export type EventFields = Partial<Omit<ProductEvent, 'name' | 'at'>>;

/** The app and iOS version, as the contract takes them; null when this build cannot tell (nothing is sent then). */
export type BuildInfo = () => Build | null;

/** The one place a fatal error is written before the app dies: synchronous, because SQLite may not finish in time. */
export type FatalFile = { write(text: string): void; read(): string | null; clear(): void };
export const noFatalFile: FatalFile = { write: () => undefined, read: () => null, clear: () => undefined };

const SHARE_KEY = 'telemetry.share';
const ASKED_KEY = 'telemetry.askedCalls';
/** The steps before sign-in already counted on this install (ADR-280 #3): a flag that never leaves the phone. */
const STEPS_KEY = 'telemetry.countedSteps';
/** The answer to "How did you hear about Next Call?" (ADR-280 #1), for the store's attribute when that is on. */
const CHANNEL_KEY = 'telemetry.channel';
/** Counted once per install; the sign-in's end is counted at each attempt. */
const ONCE_PER_INSTALL: readonly StepName[] = ['WELCOME_VIEWED', 'DEMO_CALL_VIEWED', 'SIGN_IN_STARTED'];
/** The choices of the question, in the order shown (contract AcquisitionChannel). */
export const CHANNELS: readonly Channel[] = ['TIKTOK', 'INSTAGRAM', 'YOUTUBE', 'REDDIT', 'X', 'APP_STORE_SEARCH', 'FRIEND', 'OTHER'];

const ENUM_FIELDS = ['step', 'source', 'outcome', 'answer', 'plan', 'channel', 'kind'] as const;
const ENUM_SHAPE = /^[A-Z][A-Z_]{0,31}$/;
const MAX_DURATION_MS = 600_000;

/**
 * A runtime guard behind the types (V3): only the contract's fields, an enum word is upper-case with underscores, a duration an
 * integer in range. A string with a space or a lower-case letter in it is somebody's text, and it is left out.
 */
export function guardedFields(fields: Record<string, unknown>): EventFields {
  const out: Record<string, unknown> = {};
  for (const key of ENUM_FIELDS) {
    const value = fields[key];
    if (typeof value === 'string' && ENUM_SHAPE.test(value)) out[key] = value;
  }
  const { durationMs, changed } = fields;
  if (typeof durationMs === 'number' && Number.isInteger(durationMs) && durationMs >= 0 && durationMs <= MAX_DURATION_MS) out.durationMs = durationMs;
  if (typeof changed === 'boolean') out.changed = changed;
  return out as EventFields;
}

type Deps = {
  db: SqlDatabase;
  kv: KeyValue;
  api: ApiClient;
  /** Whether a session is there to send under. */
  signedIn: () => Promise<boolean>;
  build?: BuildInfo;
  fatalFile?: FatalFile;
  /** The open screen's route template, for an error report; null when not known. */
  screen?: () => string | null;
  /** A problem, by name only (V3). */
  report: (problem: { name: string }) => void;
  now?: () => Date;
  params?: TelemetryParams;
};

export type Telemetry = Awaited<ReturnType<typeof createTelemetry>>;

export async function createTelemetry({ db, kv, api, signedIn, build = () => null, fatalFile = noFatalFile, screen = () => null, report, now = () => new Date(), params = telemetryParams }: Deps) {
  const queue = await openTelemetryQueue(db, { maxRows: params.maxRows, maxAgeDays: params.maxAgeDays, now });
  let sharing = (await kv.getItemAsync(SHARE_KEY)) !== 'off';
  const listeners = new Set<() => void>();
  let flushing: Promise<void> | null = null;
  const reportName = (error: unknown) => report({ name: error instanceof Error ? error.name : 'Unknown' });

  async function enqueue(kind: 'event' | 'error', body: unknown): Promise<void> {
    if (!sharing) return;
    await queue.add(kind, body);
    if ((await queue.count()) >= params.flushThreshold) await flush();
  }

  /** Sends one kind in batches; stops at the first answer that is not 2xx or 400, leaving the rest queued. */
  async function sendKind(kind: 'event' | 'error', info: Build): Promise<boolean> {
    for (;;) {
      if (!sharing) return false;
      const rows = await queue.take(kind, kind === 'event' ? params.eventsPerPost : params.errorsPerPost);
      if (rows.length === 0) return true;
      let status: number;
      try {
        status = await post(kind, info, rows);
      } catch {
        return false; // no connection: the rows stay
      }
      // 2xx: kept. 400: the batch can never be accepted, so it is dropped rather than tried for ever (ADR-230 #10).
      if (!((status >= 200 && status < 300) || status === 400)) return false;
      await queue.remove(rows.map((row) => row.id));
    }
  }

  async function post(kind: 'event' | 'error', info: Build, rows: QueueRow[]): Promise<number> {
    if (kind === 'event') {
      const result = await api.POST('/v1/telemetry/events', { body: { ...info, events: rows.map((row) => row.body as ProductEvent) } });
      return result.response.status;
    }
    const result = await api.POST('/v1/telemetry/errors', { body: { ...info, errors: rows.map((row) => row.body as CleanError) } });
    return result.response.status;
  }

  /** Single flight: a second call while one is on its way waits for it rather than sending the same rows twice. */
  function flush(): Promise<void> {
    flushing ??= (async () => {
      try {
        if (!sharing || !(await signedIn())) return;
        const info = build();
        if (info === null) return;
        if (await sendKind('event', info)) await sendKind('error', info);
      } catch (error) {
        reportName(error);
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  }

  function errorBody(error: unknown, fatal: boolean): CleanError {
    return cleanError(error, { fatal, screen: screen(), at: now() }, params);
  }

  /** The ids of the calls the question was put for, newest last. */
  async function asked(): Promise<string[]> {
    try {
      const parsed: unknown = JSON.parse((await kv.getItemAsync(ASKED_KEY)) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  const emit = () => listeners.forEach((listener) => listener());

  /** A list of names kept in the small store; anything else there reads as empty. */
  async function names(key: string): Promise<string[]> {
    try {
      const parsed: unknown = JSON.parse((await kv.getItemAsync(key)) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === 'string') : [];
    } catch {
      return [];
    }
  }

  /** One read-and-write of the counted steps at a time: two steps in the same moment would each write over the other. */
  let marking: Promise<boolean> = Promise.resolve(true);
  function markOnce(name: StepName): Promise<boolean> {
    const next = marking.then(async () => {
      const counted = await names(STEPS_KEY);
      if (counted.includes(name)) return false;
      await kv.setItemAsync(STEPS_KEY, JSON.stringify([...counted, name]));
      return true;
    });
    marking = next.catch(() => false);
    return next;
  }

  /**
   * One step before sign-in, sent now with the app version only. A once-per-install step is marked before it is sent, so a
   * retry never counts it twice; a send that fails is dropped (a total is approximate, ADR-280 #3), and never queued.
   */
  async function sendStep(name: StepName, outcome?: StepOutcome): Promise<void> {
    if (!sharing) return;
    const info = build();
    if (info === null) return;
    if (ONCE_PER_INSTALL.includes(name) && !(await markOnce(name))) return;
    try {
      await api.POST('/v1/auth/steps', { body: { appVersion: info.appVersion, events: [{ name, ...(outcome === undefined ? {} : { outcome }) }] } });
    } catch {
      // no connection: this one is not counted
    }
  }

  return {
    /** Counts one thing that happened. A no-op while sharing is off; never throws, never waits for the queue. */
    track(name: EventName, fields: EventFields = {}): void {
      if (!sharing) return;
      const event: ProductEvent = { name, at: now().toISOString(), ...guardedFields(fields) };
      void enqueue('event', event).catch(reportName);
    },

    /** An error caught by the app. A fatal one is written to a file first, at once: the app may be gone before SQLite answers. */
    reportError(error: unknown, { fatal = false }: { fatal?: boolean } = {}): void {
      if (!sharing) return;
      const body = errorBody(error, fatal);
      if (fatal) {
        try {
          fatalFile.write(JSON.stringify(body));
        } catch (problem) {
          reportName(problem);
        }
      }
      void enqueue('error', body)
        .then(() => {
          if (fatal) fatalFile.clear();
        })
        .catch(reportName);
    },

    /** iOS's own crash and hang reports (MetricKit, K-1434), as JSON strings from the native module: cleaned, then queued. */
    reportNative(pending: readonly string[]): void {
      if (!sharing) return;
      for (const body of nativeReports(pending, params)) void enqueue('error', body).catch(reportName);
    },

    /** At start: a fatal error the last run left in its file goes into the queue, and the file is removed. */
    async recoverFatal(): Promise<void> {
      let text: string | null;
      try {
        text = fatalFile.read();
      } catch {
        return;
      }
      if (text === null) return;
      try {
        if (sharing) await enqueue('error', JSON.parse(text) as CleanError);
      } catch (error) {
        reportName(error);
      } finally {
        try {
          fatalFile.clear();
        } catch {
          // a file that cannot be removed is tried again at the next start
        }
      }
    },

    /** A step before sign-in (ADR-280 #3). A no-op while sharing is off; never throws, never waits. */
    step(name: StepName, outcome?: StepOutcome): void {
      void sendStep(name, outcome).catch(reportName);
    },

    /** "How did you hear about Next Call?" (ADR-280 #1): asked only while sharing is on; the answer is counted and kept. */
    source: {
      due: (): boolean => sharing,
      async current(): Promise<Channel | null> {
        const kept = await kv.getItemAsync(CHANNEL_KEY);
        return CHANNELS.find((channel) => channel === kept) ?? null;
      },
      async answer(channel: Channel): Promise<void> {
        if (!sharing) return;
        await kv.setItemAsync(CHANNEL_KEY, channel);
        const event: ProductEvent = { name: 'SOURCE_ANSWERED', at: now().toISOString(), channel };
        await enqueue('event', event);
      },
    },

    flush,
    queued: () => queue.count(),
    build,

    /** Settings › Share usage and error reports (default on). */
    sharing: {
      current: () => sharing,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      set: async (on: boolean): Promise<void> => {
        sharing = on;
        emit();
        if (on) {
          await kv.removeItemAsync(SHARE_KEY);
          return;
        }
        // Off: nothing waits to go, and nothing that crashed last time is sent later.
        await kv.setItemAsync(SHARE_KEY, 'off');
        await queue.clear();
        fatalFile.clear();
      },
    },

    /**
     * The weekly call's one question (ADR-230 #6): asked once for a call, never again, never with sharing off. The ids of
     * the calls it was shown for are kept (a short list) on the phone.
     */
    callQuestion: {
      /** Whether to show it for this call now. */
      async due(callId: string): Promise<boolean> {
        if (!sharing) return false;
        return !(await asked()).includes(callId);
      },
      /** The question was put to the person for this call: it is never put again, answered or not. */
      async shown(callId: string): Promise<void> {
        const kept = await asked();
        if (kept.includes(callId)) return;
        await kv.setItemAsync(ASKED_KEY, JSON.stringify([...kept, callId].slice(-params.callFeedbackRemembered)));
      },
    },

    /**
     * At sign-out: what waits belongs to the account that left, and so do the calls asked about and the sharing choice (every
     * phone setting but the projection's gate goes at sign-out, kv-keys.test.ts): the next person starts on the default, on.
     */
    forget: async (): Promise<void> => {
      await queue.clear();
      fatalFile.clear();
      await kv.removeItemAsync(ASKED_KEY);
      await kv.removeItemAsync(SHARE_KEY);
      await kv.removeItemAsync(STEPS_KEY);
      await kv.removeItemAsync(CHANNEL_KEY);
      if (!sharing) {
        sharing = true;
        emit();
      }
    },
  };
}
