/**
 * Cleans a caught error's text before it leaves the phone (ADR-230 #4, V3). An error's message can carry what a person typed (a
 * search, a number); after this it carries its shape only: e-mail and web addresses go, folders go (a file keeps its name), quoted
 * text becomes "…", every run of digits becomes "#", whitespace is one space, and the result is cut to its length. A stack line
 * keeps its digits (the bundle's line and column, what a source map needs) and loses the rest the same way. The server cleans
 * the same way again (backend telemetry/ClientText.java): it does not trust the phone, and the two must agree.
 */
import type { components } from '@/api/schema';

import type { TelemetryParams } from './params';

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL = /\b(?:https?|keel):\/\/\S+/gi;
const FOLDERS = /(?:\/[^/\s():]+)+\//g;
const QUOTED = /"[^"]*"|'[^']*'|“[^”]*”|‘[^’]*’|`[^`]*`/g;
const DIGITS = /\d+/g;
const SPACE = /\s+/g;
/** A route template: lower-case words, slashes, groups, dynamic segments (contract: ClientError.screen). */
const SCREEN = /^[a-z0-9/()_\-[\]+.]*$/;

function common(text: string | null | undefined): string {
  if (text === null || text === undefined) return '';
  // A file's folders hold the app's container id on this phone: only the file's own name stays.
  return text.replace(EMAIL, '').replace(URL, '').replace(FOLDERS, '').replace(QUOTED, '…');
}

const cut = (text: string, max: number) => (text.length <= max ? text : text.slice(0, max));

/** An error's name or message: its shape, no digits. */
export const cleanMessage = (text: string | null | undefined, max: number): string => cut(common(text).replace(DIGITS, '#').replace(SPACE, ' ').trim(), max);

/** A stack line: its code location (digits kept), nothing quoted, no address. */
export const cleanFrame = (text: string | null | undefined, max: number): string => cut(common(text).replace(SPACE, ' ').trim(), max);

/**
 * The route's template from expo-router's segments ("/(tabs)/food", "/exercise/[id]"), never its parameters; left out
 * when it does not fit the contract's pattern or length.
 */
export function screenTemplate(segments: readonly string[], max: number): string | undefined {
  if (segments.length === 0) return undefined;
  const template = `/${segments.join('/')}`;
  return template.length <= max && SCREEN.test(template) ? template : undefined;
}

export type CleanError = components['schemas']['ClientError'];

/** An error as the contract takes it: its name and message cleaned, at most N stack lines, the screen if it fits. */
export function cleanError(
  error: unknown,
  context: { fatal: boolean; screen?: string | null; at: Date },
  limits: Pick<TelemetryParams, 'nameMaxChars' | 'messageMaxChars' | 'frameMaxChars' | 'maxFrames' | 'screenMaxChars'>,
): CleanError {
  const real = error instanceof Error ? error : null;
  const name = cleanMessage(real?.name ?? (typeof error === 'string' ? 'Error' : 'Unknown'), limits.nameMaxChars) || 'Unknown';
  const message = cleanMessage(real?.message ?? (typeof error === 'string' ? error : ''), limits.messageMaxChars);
  const frames = (real?.stack ?? '')
    .split('\n')
    .slice(1)
    .map((line) => cleanFrame(line, limits.frameMaxChars))
    .filter((line) => line !== '')
    .slice(0, limits.maxFrames);
  const screen = context.screen !== null && context.screen !== undefined && context.screen.length <= limits.screenMaxChars && SCREEN.test(context.screen) ? context.screen : undefined;
  return { at: context.at.toISOString(), fatal: context.fatal, name, message, frames, ...(screen === undefined ? {} : { screen }) };
}
