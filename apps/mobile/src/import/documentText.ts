/**
 * The text of a document as the phone reads it (K-1283, ADR-099 Ek 1): each page's words with their boxes, from the local
 * module (modules/document-text: PDFKit for a PDF with text, Vision for a photo, a screenshot or a scanned page). The
 * box's origin is the page's top left corner, y grows downwards, in the page's own units (points for a PDF, pixels for an
 * image). Nothing in it leaves the phone.
 */
import type { components } from '@/api/schema';

export type TextWord = { text: string; x: number; y: number; width: number; height: number };
export type TextPage = { width: number; height: number; words: TextWord[] };
export type DocumentText = { pages: TextPage[] };

type Weekday = components['schemas']['Weekday'];

/** RIR as written: "Rir 1" is 1-1, "Rir 1-2" 1-2, "Failure" 0-0, "Rir 1-Failure" 0-1. */
export type Effort = { rirMin: number; rirMax: number };

/** A move read from a row: its name as written, its sets and rep range; `superset`: the group of moves done back to back. */
/**
 * `notes`: what the line adds that the program does not hold, each as written (a load, a rest, a tempo, a side, a pyramid's
 * reps, a range of sets, an RPE turned into RIR): shown beside the move in the preview, never part of its name, never saved.
 */
export type ReadMove = {
  kind: 'move';
  name: string;
  sets: number;
  reps: components['schemas']['RepRange'];
  effort?: Effort;
  superset?: number;
  notes?: string[];
};
/** A line of a day that is not a move the reader is sure of, as written: shown to the user, never guessed at (U3). */
export type UnreadLine = { kind: 'unread'; text: string };
export type ReadRow = ReadMove | UnreadLine;

/** `heading`: the day's heading as written (tidied), null when the document has none; `weekday`: when the heading names one. */
export type ReadDay = { heading: string | null; weekday?: Weekday; rows: ReadRow[] };

/** `unread`: lines outside every day (a footnote under the cards), as written. No day has a move: nothing was read. */
export type DocumentRead = { days: ReadDay[]; unread: string[] };
