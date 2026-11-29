/**
 * Reading a program from a document's words (K-1283, ADR-099 #2, Ek 1): days from their headings, each card's rows, a move's
 * name (wrapped or not), sets and reps, effort and supersets, the same way for a designed sheet, a plain list and a photo.
 * What is not surely a move is kept as written and shown (U3): never guessed at, never dropped.
 */
import { readDocument } from '@/import/documentRead';
import type { DocumentText, ReadDay, ReadRow } from '@/import/documentText';
import { workoutParams } from '@/train/params';

import { CARDS, LIST, NO_HEADING, PHOTO, TWO_PAGES, line } from './support/documentWords';

/** A row as a short line: "name s×min-max rir a-b ss" or "? text". */
function row(r: ReadRow): string {
  if (r.kind === 'unread') return `? ${r.text}`;
  const effort = r.effort === undefined ? '' : ` rir ${r.effort.rirMin}-${r.effort.rirMax}`;
  return `${r.name} ${r.sets}×${r.reps.min}-${r.reps.max}${effort}${r.superset === undefined ? '' : ' ss'}`;
}
const shown = (day: ReadDay) => ({ heading: day.heading, weekday: day.weekday, rows: day.rows.map(row) });
const oneLine = (...texts: string[]): DocumentText => ({
  pages: [{ width: 600, height: 800, words: texts.flatMap((text, i) => line(text, 40, 100 + i * 30)) }],
});

describe('a designed sheet of day cards', () => {
  const read = readDocument(CARDS);

  test('a day for each heading, in reading order, each on the weekday its heading names, the heading tidied out of capitals', () => {
    expect(read.days.map((d) => [d.heading, d.weekday])).toEqual([
      ['Pazartesi', 'MONDAY'],
      ['Salı', 'TUESDAY'],
      ['Çarşamba', 'WEDNESDAY'],
      ['Cuma', 'FRIDAY'],
      ['Cumartesi', 'SATURDAY'],
    ]);
  });

  test('a name wrapped onto two lines is one move; the sets and the effort beside it are its own', () => {
    expect(shown(read.days[0]).rows).toEqual([
      'Incline Machine Chest Press 3×6-8 rir 1-2',
      'Bench Press 2×5-5 rir 1-1',
      'Lateral Raise 3×10-12 rir 0-0',
      'Triceps Pushdown 2×8-10 rir 0-1',
    ]);
    expect(shown(read.days[3]).rows).toEqual(['Romanian Deadlift 3×6-8 rir 2-2', 'Leg Extansion 2×12-15 rir 0-0']);
  });

  test('a superset row is a move for each of its name lines, in one group; a name set on the line of its sets is read too', () => {
    const salı = read.days[1].rows;
    expect(salı.map(row)).toEqual([
      'Lat Pulldown 3×8-10 rir 2-2',
      'Hammer Curl 2×10-12 rir 0-0 ss',
      'Reverse Barbell Curl 2×10-12 rir 0-0 ss',
      'Cable Curl 2×8-10 rir 0-0',
    ]);
    const [, hammer, reverse] = salı;
    expect(hammer.kind === 'move' && reverse.kind === 'move' && hammer.superset === reverse.superset).toBe(true);
  });

  test('a row whose sets cannot be read is shown as written, its pieces on one line, and nothing is guessed for it', () => {
    expect(shown(read.days[2]).rows).toEqual(['Leg Press 3×10-12 rir 2-2', 'Seated Leg Curl 3×8-10 rir 1-1', '? Pull Up 3x']);
  });

  test("the title above the days is not read; a footnote under the cards is no day's move but a line shown as not read", () => {
    expect(read.unread).toEqual(['*After two sessions:', '3x15 Cable Crunch / 3x15 Calf Raise']);
    expect(read.days.flatMap((d) => d.rows.map(row)).join(' ')).not.toMatch(/Hypertrophy|Crunch/);
  });

  test("a heading's shadow copy is not a second day, a title's not a second title", () => {
    expect(read.days).toHaveLength(5);
  });
});

describe('a plain list', () => {
  const read = readDocument(LIST);

  test('"Day n - name" headings are days on no weekday; each line is a move with its effort after the sets', () => {
    expect(read.days.map(shown)).toEqual([
      { heading: 'Day 1 - Upper', weekday: undefined, rows: ['Bench press 4×6-8 rir 2-2', 'Barbell row 3×8-8 rir 1-2', 'Face pull 3×15-15'] },
      { heading: 'Day 2 - Lower', weekday: undefined, rows: ['Squat 5×5-5 rir 2-2', 'Romanian deadlift 3×8-10 rir 1-1', '? Rest 2-3 min between sets'] },
    ]);
    expect(read.unread).toEqual([]);
  });
});

describe('a photographed page', () => {
  const read = readDocument(PHOTO);

  test('Turkish day labels, any case of x, an effort taken to failure, supersets marked on consecutive lines', () => {
    expect(read.days.map(shown)).toEqual([
      { heading: 'Gün 1 — İtiş', weekday: undefined, rows: ['Squat 3×5-5', 'Leg press 3×10-12 rir 2-2', 'Calf raise 4×12-15 rir 0-1'] },
      {
        heading: 'Gün 2',
        weekday: undefined,
        rows: ['Pull-up 3×6-8 ss', 'Dumbbell row 3×8-10 ss', '? @@ ## ~~', '? Romanian deadlift 3x', '? Hip thrust 0x10'],
      },
    ]);
    const [pull, row2] = read.days[1].rows;
    expect(pull.kind === 'move' && row2.kind === 'move' && pull.superset === row2.superset).toBe(true);
  });
});

describe('the shape of the document', () => {
  test('no heading: the moves are one day without a heading', () => {
    expect(readDocument(NO_HEADING).days.map(shown)).toEqual([{ heading: null, weekday: undefined, rows: ['Bench press 3×8-8', 'Lat pulldown 3×10-12'] }]);
  });

  test("pages follow each other: each page's days, in page order", () => {
    expect(readDocument(TWO_PAGES).days.map(shown)).toEqual([
      { heading: 'Day A', weekday: undefined, rows: ['Squat 3×5-5'] },
      { heading: 'Day B', weekday: undefined, rows: ['Bench press 3×5-5'] },
    ]);
  });

  test('nothing that reads as a move: no day', () => {
    expect(readDocument(oneLine('Shopping list', 'Milk eggs bread')).days).toEqual([]);
    expect(readDocument({ pages: [] })).toEqual({ days: [], unread: [] });
  });

  test('a heading with a weekday after a day label ("Day 1 - Monday") is on that weekday; a weekday is one day\'s', () => {
    const read = readDocument(oneLine('Day 1 - Monday', 'Squat 3x5', 'Day 2 - Monday', 'Bench press 3x5'));
    expect(read.days.map((d) => d.weekday)).toEqual(['MONDAY', undefined]);
  });
});

describe('what a row must be to be a move', () => {
  test('sets, reps and the range within what a program takes; otherwise shown as written', () => {
    const read = readDocument(oneLine('Squat 3x12-8', `Squat ${workoutParams.programMoveSetsMax + 1}x5`, `Squat 3x${workoutParams.maxReps + 1}`, 'Squat 3 x 8 - 10'));
    expect(read.days[0].rows.map(row)).toEqual([
      '? Squat 3x12-8',
      `? Squat ${workoutParams.programMoveSetsMax + 1}x5`,
      `? Squat 3x${workoutParams.maxReps + 1}`,
      'Squat 3×8-10',
    ]);
  });

  test('no more moves in a day than a program takes: the rest shown as written', () => {
    const many = Array.from({ length: workoutParams.programDayMovesMax + 2 }, (_, i) => `Move ${String.fromCharCode(97 + i)} 3x10`);
    const rows = readDocument(oneLine(...many)).days[0].rows;
    expect(rows.filter((r) => r.kind === 'move')).toHaveLength(workoutParams.programDayMovesMax);
    expect(rows.slice(-2).map(row)).toEqual([`? ${many[many.length - 2]}`, `? ${many[many.length - 1]}`]);
  });

  test('no more days than a program takes: the lines of the rest are shown as not read', () => {
    const texts = Array.from({ length: workoutParams.programDaysMax + 1 }, (_, i) => [`Day ${i + 1}`, `Squat ${i + 1}x5`]).flat();
    const read = readDocument(oneLine(...texts));
    expect(read.days).toHaveLength(workoutParams.programDaysMax);
    expect(read.unread).toEqual([`Day ${workoutParams.programDaysMax + 1}`, `Squat ${workoutParams.programDaysMax + 1}x5`]);
  });

  test('a long heading is cut to what a day name can be, whole characters only', () => {
    const long = `Day 1 - ${'Upper body strength focus '.repeat(4).trim()}`;
    const heading = readDocument(oneLine(long, 'Squat 3x5')).days[0]?.heading;
    // A heading is a few words: past headingMaxWords it is not a heading, and the moves are one day without one.
    expect(heading).toBeNull();
    const fit = readDocument(oneLine(`Day 1 - ${'x'.repeat(70)}`, 'Squat 3x5')).days[0].heading ?? '';
    expect(fit.length).toBeLessThanOrEqual(workoutParams.programDayNameMaxChars);
    expect(fit.startsWith('Day 1 - x')).toBe(true);
  });
});

describe('what a photo or a tight layout does to the words', () => {
  const page = (...words: ReturnType<typeof line>[]): DocumentText => ({ pages: [{ width: 1200, height: 2000, words: words.flat() }] });

  test('a name wrapped onto two lines, its second line set against the effort: the name is whole, the effort its own', () => {
    // "Wide Grip Row" ends close enough to "Rir1-Failure" to be one piece with it.
    const read = readDocument(page(line('Day 1', 40, 40, 20, 9), line('Plate Loaded', 40, 100), line('3x6-8', 200, 100), line('Wide Grip Row Rir1-Failure', 40, 115, 17.6, 7)));
    expect(read.days[0].rows.map(row)).toEqual(['Plate Loaded Wide Grip Row 3×6-8 rir 0-1']);
  });

  test('what text recognition misreads in a known way is read right: an l for the 1 of Rir1, a Cyrillic х for x', () => {
    const read = readDocument(oneLine('Squat 2x5-6 Rirl', 'Leg press 3х6-8 rir 2'));
    expect(read.days[0].rows.map(row)).toEqual(['Squat 2×5-6 rir 1-1', 'Leg press 3×6-8 rir 2-2']);
  });

  test("a sets box drawn taller than its line: a name goes with the sets beside its middle, not the next row's", () => {
    const read = readDocument(
      page(line('Day 1', 40, 40, 20, 9), line('Smith Machine', 356, 1570, 31, 14), line('2x5-6', 701, 1552, 53, 18), line('Low Incline Press', 356, 1601, 32, 14), line('Chest Fly Machine', 356, 1678, 31, 14), line('2x6-8', 697, 1643, 49, 18)),
    );
    expect(read.days[0].rows.map(row)).toEqual(['Smith Machine Low Incline Press 2×5-6', 'Chest Fly Machine 2×6-8']);
  });

  test('a Turkish weekday read without its dots (PAZARTESI) is shown as the weekday is written', () => {
    expect(readDocument(oneLine('PAZARTESI', 'Squat 3x5')).days[0].heading).toBe('Pazartesi');
  });
});
