/**
 * A MetricKit report (K-1434, ADR-230 #11) as the contract's ClientError, through the same allow list as every caught error:
 * a crash is named NativeCrash with its Mach exception and signal by name (data/telemetry/native-codes.json), a hang is NativeHang;
 * its frames are "at native (binary:0:offset)", what a dSYM turns back into a line. Anything malformed is dropped, never sent.
 */
import codes from '../../../../data/telemetry/native-codes.json';

import { type CleanError, cleanFrame, cleanMessage, cleanName } from './clean';
import type { TelemetryParams } from './params';

type Raw = { kind?: unknown; at?: unknown; exceptionType?: unknown; signal?: unknown; frames?: unknown };

const named = (table: Record<string, string>, value: unknown) => (typeof value === 'number' ? (table[String(value)] ?? 'unknown') : null);

export function nativeReports(
  pending: readonly string[],
  limits: Pick<TelemetryParams, 'messageMaxChars' | 'frameMaxChars' | 'maxFrames'>,
): CleanError[] {
  const out: CleanError[] = [];
  for (const text of pending) {
    let raw: Raw;
    try {
      raw = JSON.parse(text) as Raw;
    } catch {
      continue;
    }
    const at = typeof raw.at === 'string' ? new Date(raw.at) : null;
    if ((raw.kind !== 'crash' && raw.kind !== 'hang') || at === null || Number.isNaN(at.getTime())) continue;
    const crash = raw.kind === 'crash';
    const why = crash
      ? [named(codes.exceptionTypes, raw.exceptionType), named(codes.signals, raw.signal)].filter((part) => part !== null).join(' ') || 'unknown'
      : 'main thread hang';
    const frames = (Array.isArray(raw.frames) ? raw.frames : [])
      .map((frame: { binary?: unknown; offset?: unknown }) =>
        typeof frame?.binary === 'string' && typeof frame.offset === 'number' ? cleanFrame(`at native (${frame.binary}:0:${frame.offset})`, limits.frameMaxChars) : '',
      )
      .filter((line: string) => line !== '')
      .slice(0, limits.maxFrames);
    out.push({
      at: at.toISOString(),
      fatal: crash,
      name: cleanName(crash ? 'NativeCrash' : 'NativeHang'),
      message: cleanMessage(why, limits.messageMaxChars),
      frames,
    });
  }
  return out;
}
