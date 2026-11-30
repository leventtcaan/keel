/**
 * Cuts a caught error to its shape before it leaves the phone (ADR-230 #4, V3), exactly as the server does (backend
 * telemetry/ClientText.java, the same word file data/telemetry/error-words.json): an allow list, so what a person typed never
 * reaches a report. A name is an identifier or "Error". A message keeps its first line; addresses and folders go, quoted text becomes
 * "…" (an unclosed quote takes everything after it), digits become "#"; then each word stays only if it is on the word list, is a
 * listed API name, or is code whose every part (at dots and capitals) is a listed word; every other word becomes "…". A stack line stays only in the form
 * `at name (file:line:col)` and is rewritten to it; any other line is dropped.
 */
import type { components } from '@/api/schema';

import words from '../../../../data/telemetry/error-words.json';

import type { TelemetryParams } from './params';

const WORDS = new Set((words.words as string[]).map((word) => word.toLowerCase()));

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL = /\b[a-z][a-z0-9+.-]*:\/\/\S*/gi;
const FOLDERS = /(?:\/[^/\s():]+)+\//g;
const QUOTED = /"[^"\n]*"|'[^'\n]*'|“[^”\n]*”|‘[^’\n]*’|`[^`\n]*`|«[^»\n]*»/g;
/** A quote left after the pairs are gone opens text that never closes: it and everything after it go. */
const UNCLOSED = /["'“”‘’`«»].*$/s;
const DIGITS = /\d+/g;
const SPACE = /\s+/;
/** ASCII punctuation as Java's \p{Punct}, and the ellipsis. */
const PUNCT = '[!-/:-@\\[-`{-~…]';
const EDGES = new RegExp(`^(${PUNCT}*)(.*?)(${PUNCT}*)$`, 's');
const IDENTIFIERS = new Set(words.identifiers as string[]);
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]{0,79}$/;
/** Code: identifiers joined by dots, perhaps called ("a.b()"); each part is then cut before every capital letter. */
const CODE = /^[A-Za-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)*(\(\))?$/;
const HUMP = /(?=[A-Z])|\./;

/**
 * Known: on the word list (ignoring case), one of the listed API identifiers exactly, or code whose every part — cut at dots and
 * before each capital — is on the word list ("TypeError", "JSON.parse()"). Unknown code goes, however much it looks like code
 * ("ada.lovelace", "KitKat", "getlure.xyz"): a missing word is the accepted cost (the K-1430 review). As ClientText.known.
 */
function known(core: string): boolean {
  const bare = core.endsWith('()') ? core.slice(0, -2) : core;
  if (WORDS.has(core.toLowerCase()) || IDENTIFIERS.has(bare)) return true;
  if (!CODE.test(core)) return false;
  return bare.split(HUMP).every((part) => part === '' || WORDS.has(part.toLowerCase()));
}
const MARKS = /^[#.…]+$/;
const RUN_OF_ELLIPSES = /…(\s*…)+/g;
/** "at name (file:1:2)", "at name (address at file:1:2)", "at file:1:2", "name@file:1:2". Identifiers and file names only. */
const FRAME = /^\s*(?:at\s+(?:([A-Za-z_$<][A-Za-z0-9_$.<>]{0,79})\s+)?\(?(?:address at\s+)?|([A-Za-z_$<][A-Za-z0-9_$.<>]{0,79})@)([A-Za-z0-9_.-]{1,80}):(\d{1,9}):(\d{1,9})\)?\s*$/;
/** A route template: lower-case words, slashes, groups, dynamic segments (contract: ClientError.screen). */
const SCREEN = /^[a-z0-9/()_\-[\]+.]*$/;

const cut = (text: string, max: number) => (text.length <= max ? text : text.slice(0, max));

/** A word stays as it is when the list has it or it is code; otherwise only its place does ("…"). */
function keep(token: string): string {
  const edges = EDGES.exec(token);
  if (edges === null) return '…';
  const [, before, core, after] = edges;
  if (core === '' || MARKS.test(core) || known(core)) return before + core + after;
  return '…';
}

/** An error's type: an identifier, or "Error". */
export const cleanName = (text: string | null | undefined): string => {
  const name = (text ?? '').trim();
  return IDENTIFIER.test(name) && known(name) ? name : 'Error';
};

/** An error's message: its shape only (the first line, allowed words and code, digits as marks). */
export function cleanMessage(text: string | null | undefined, max: number): string {
  if (text === null || text === undefined) return '';
  const line = text
    .split(/\r\n|\r|\n/)[0]
    .replace(EMAIL, ' ')
    .replace(URL, ' ')
    .replace(FOLDERS, '')
    .replace(QUOTED, '…')
    .replace(UNCLOSED, '…')
    .replace(DIGITS, '#');
  const kept = line
    .trim()
    .split(SPACE)
    .filter((token) => token !== '')
    .map(keep);
  return cut(kept.join(' ').replace(RUN_OF_ELLIPSES, '…'), max);
}

/** A stack line in its one allowed form, or '' (the caller drops it). */
export function cleanFrame(text: string | null | undefined, max: number): string {
  if (text === null || text === undefined) return '';
  const found = FRAME.exec(text.trim().replace(FOLDERS, ''));
  if (found === null) return '';
  const [, named, atName, file, line, column] = found;
  const fn = named ?? atName;
  const place = `${file}:${line}:${column}`;
  const clean = fn === undefined ? `at ${place}` : `at ${fn} (${place})`;
  return clean.length <= max ? clean : '';
}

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
  const name = cut(cleanName(real?.name), limits.nameMaxChars);
  const message = cleanMessage(real?.message ?? (typeof error === 'string' ? error : ''), limits.messageMaxChars);
  const frames = (real?.stack ?? '')
    .split('\n')
    .map((line) => cleanFrame(line, limits.frameMaxChars))
    .filter((line) => line !== '')
    .slice(0, limits.maxFrames);
  const screen = context.screen !== null && context.screen !== undefined && context.screen.length <= limits.screenMaxChars && SCREEN.test(context.screen) ? context.screen : undefined;
  return { at: context.at.toISOString(), fatal: context.fatal, name, message, frames, ...(screen === undefined ? {} : { screen }) };
}
