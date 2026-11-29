/**
 * What the one screen shows of a program read from a document (K-1283, ADR-099 Ek 2): which rows are inferred, which day a
 * blocker belongs to, and where the strip leads. Pure: the day tabs and the rows share it.
 */
import { type Blocker, type DocumentProgram, type MoveRow, type ProgramDay, blockers } from './documentProgram';

export const moveRowsOf = (day: ProgramDay): MoveRow[] => day.rows.filter((row): row is MoveRow => row.kind === 'move');

/** A row with something read by a loose rule: its move, its sets, its reps or its effort. */
export const rowInferred = (p: DocumentProgram, row: MoveRow): boolean =>
  p.moves[row.key]?.state === 'inferred' || row.sets.state === 'inferred' || row.reps.state === 'inferred' || row.effortInferred === true;

/** A row with something to fill: no move chosen, no sets, no reps. */
export const rowMissing = (p: DocumentProgram, row: MoveRow): boolean =>
  p.moves[row.key]?.value === undefined || row.sets.value === undefined || row.reps.value === undefined;

/** The day a blocker is in; none for a program with no day. */
export function blockerDay(p: DocumentProgram, blocker: Blocker): ProgramDay | undefined {
  switch (blocker.kind) {
    case 'missing':
      return p.days.find((day) => day.rows.some((row) => row.id === blocker.rowId));
    case 'ownMissing':
      return p.days.find((day) => moveRowsOf(day).some((row) => row.key === blocker.key));
    case 'emptyDay':
      return p.days.find((day) => day.id === blocker.dayId);
    case 'weekdayTwice':
      return p.days.find((day) => day.weekday === blocker.weekday);
    case 'noDay':
      return undefined;
  }
}

/** The day the strip opens: the first blocker's, else the first row to look at. */
export function dayToLookAt(p: DocumentProgram): ProgramDay | undefined {
  const [first] = blockers(p);
  if (first !== undefined) return blockerDay(p, first);
  return p.days.find((day) => moveRowsOf(day).some((row) => rowInferred(p, row)));
}
