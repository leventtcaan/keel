/**
 * What the reader tells the one screen about each field (K-1283, ADR-099 Ek 2 #2-#5): a field read by a loose rule is
 * marked inferred (a name joined from two lines, a pyramid's range, a set range's lower end, RPE turned into RIR, a heading
 * without a day word); a line that tried to be a move but lacks a part keeps what it has (`partial`), so the screen can put
 * it in the program with the missing part to fill; a line that is no move (a footnote, cardio, 5/3/1) has no partial.
 */
import { readDocument } from '@/import/documentRead';
import type { DocumentText, ReadRow } from '@/import/documentText';

import { card, line } from './support/documentWords';

const lines = (...texts: string[]): DocumentText => ({ pages: [{ width: 1000, height: 3000, words: texts.flatMap((text, i) => line(text, 40, 60 + i * 30)) }] });
const rowsOf = (text: DocumentText) => readDocument(text).days.flatMap((day) => day.rows);
const moveNamed = (rows: ReadRow[], name: string) => rows.find((row) => row.kind === 'move' && row.name === name);

describe('inferred fields', () => {
  test('a name joined from two lines is inferred; a name on one line is not', () => {
    const rows = rowsOf({ pages: [{ width: 842, height: 1190, words: card('Day 1', 45, 100, [{ names: ['Incline Machine', 'Chest Press'], sets: '3x6-8' }, { names: ['Bench Press'], sets: '3x5' }]) }] });
    expect(moveNamed(rows, 'Incline Machine Chest Press')).toMatchObject({ inferred: ['name'] });
    expect(moveNamed(rows, 'Bench Press')).not.toHaveProperty('inferred');
  });

  test('a pyramid inferred reps, a set range and warm-ups inferred sets, an RPE inferred effort; a plain line none', () => {
    const rows = rowsOf(lines('Day 1', 'Incline press 3x10/8/6', 'Leg press 3-4 x 10', 'Squat 2 warm-up + 3 working x 5', 'Bench press 3x8 @ RPE 8', 'Row 3x10'));
    expect(moveNamed(rows, 'Incline press')).toMatchObject({ inferred: ['reps'] });
    expect(moveNamed(rows, 'Leg press')).toMatchObject({ inferred: ['sets'] });
    expect(moveNamed(rows, 'Squat')).toMatchObject({ inferred: ['sets'] });
    expect(moveNamed(rows, 'Bench press')).toMatchObject({ inferred: ['effort'] });
    expect(moveNamed(rows, 'Row')).not.toHaveProperty('inferred');
  });

  test('a heading without a day word (a split label) is inferred; a weekday or "Day n" is not', () => {
    const days = readDocument(lines('Push A', 'Bench press 3x8', 'Day 2', 'Squat 3x5', 'Friday', 'Row 3x10')).days;
    expect(days.map((day) => day.inferred)).toEqual([true, undefined, undefined]);
  });
});

describe('a line that tried to be a move', () => {
  test('a name with sets that cannot be read keeps its name; the sets are to fill', () => {
    const rows = rowsOf(lines('Day 1', 'Bench press 3x8', 'Romanian deadlift 3x', 'Hip thrust 0x10'));
    expect(rows.filter((row) => row.kind === 'unread')).toEqual([
      { kind: 'unread', text: 'Romanian deadlift 3x', partial: { name: 'Romanian deadlift' } },
      { kind: 'unread', text: 'Hip thrust 0x10', partial: { name: 'Hip thrust' } },
    ]);
  });

  test('sets and reps with no name beside them keep the sets and reps; the name is to fill', () => {
    const rows = rowsOf({ pages: [{ width: 842, height: 1190, words: card('Day 1', 45, 100, [{ names: ['Bench Press'], sets: '3x5' }, { names: [], sets: '2x8-10' }]) }] });
    expect(rows.find((row) => row.kind === 'unread')).toEqual({ kind: 'unread', text: '2x8-10', partial: { sets: 2, reps: { min: 8, max: 10 } } });
  });

  test('a line that is no move has no partial: a note, cardio, 5/3/1', () => {
    const unread = rowsOf(lines('Day 1', 'Bench press 3x8', 'Rest 2-3 min between sets', 'Treadmill 20 min walk', 'Squat 5/3/1')).filter((row) => row.kind === 'unread');
    expect(unread).toHaveLength(3);
    expect(unread.every((row) => row.kind === 'unread' && row.partial === undefined)).toBe(true);
  });
});
