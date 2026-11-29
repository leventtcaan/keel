/**
 * The formats people bring beyond a sheet of day cards (K-1283, ADR-099 Ek 2): spreadsheets with columns, plain lists from
 * a coach's message, Turkish gym cards, app screenshots, multi-week tables and the notations in them. What the program
 * says is read; what it adds (load, rest, tempo, a side) is kept as a note beside the move, never in its name; what the
 * app cannot hold (5/3/1, AMRAP alone, EMOM, cardio, drop-set chains) is shown as not read; a document's chrome (dates,
 * page numbers, handles, the status bar) is not a line of the program at all. Every sample is made up, in the layout the
 * research found (not in the repo: the research's sources are in the PR).
 */
import { readDocument } from '@/import/documentRead';
import type { DocumentText, ReadDay, ReadRow } from '@/import/documentText';

import { line } from './support/documentWords';

function row(r: ReadRow): string {
  if (r.kind === 'unread') return `? ${r.text}`;
  const effort = r.effort === undefined ? '' : ` rir ${r.effort.rirMin}-${r.effort.rirMax}`;
  const notes = r.notes === undefined || r.notes.length === 0 ? '' : ` [${r.notes.join('; ')}]`;
  return `${r.name} ${r.sets}×${r.reps.min}-${r.reps.max}${effort}${r.superset === undefined ? '' : ' ss'}${notes}`;
}
const shown = (day: ReadDay) => ({ heading: day.heading, weekday: day.weekday, rows: day.rows.map(row) });
/** Lines one under another, 30 apart. */
const lines = (...texts: string[]): DocumentText => ({
  pages: [{ width: 1000, height: 3000, words: texts.flatMap((text, i) => line(text, 40, 60 + i * 30)) }],
});
/** A table: each row's cells at the columns' x, rows 30 apart; a row given as one string is a full-width line. */
const table = (columns: number[], ...rows: (string | string[])[]): DocumentText => ({
  pages: [
    {
      width: 1400,
      height: 3000,
      words: rows.flatMap((cells, i) =>
        typeof cells === 'string' ? line(cells, columns[0], 60 + i * 30) : cells.flatMap((cell, c) => (cell === '' ? [] : line(cell, columns[c], 60 + i * 30))),
      ),
    },
  ],
});
const read = (text: DocumentText) => readDocument(text).days.map(shown);

describe('a spreadsheet with column headers', () => {
  const COLS = [40, 120, 420, 520, 640, 740, 900, 1040];
  test('each row by its columns: sets, reps, RIR or RPE; tempo, rest and notes as notes; A1/A2 a superset; the order prefix not in the name', () => {
    expect(
      read(
        table(
          COLS,
          'Day 1 - Lower A',
          ['Order', 'Exercise', 'Sets', 'Reps', 'RIR', 'Tempo', 'Rest', 'Notes'],
          ['A1', 'Back Squat', '4', '6-8', '2', '3-1-1-0', '3 min', 'Brace hard'],
          ['B1', 'Romanian Deadlift', '3', '8-10', '2', '3-0-1-0', '2 min', ''],
          ['C1', 'Walking Lunge', '3', '10/leg', '1-2', '', '90s', ''],
          ['C2', 'Hanging Leg Raise', '3', '12-15', '1', '', '90s', 'Superset w/ C1'],
        ),
      ),
    ).toEqual([
      {
        heading: 'Day 1 - Lower A',
        weekday: undefined,
        rows: [
          'Back Squat 4×6-8 rir 2-2 [3-1-1-0; 3 min; Brace hard]',
          'Romanian Deadlift 3×8-10 rir 2-2 [3-0-1-0; 2 min]',
          'Walking Lunge 3×10-10 rir 1-2 ss [10/leg; 90s]',
          'Hanging Leg Raise 3×12-15 rir 1-1 ss [90s; Superset w/ C1]',
        ],
      },
    ]);
  });

  test('a Turkish table: Egzersiz, Set, Tekrar, Dinlenme; RPE turned into RIR; "1-2 tekrar cepte" is RIR; 2a/2b a superset', () => {
    const rows = read(
      table(
        [40, 520, 600, 720, 1100],
        '1. GÜN: GÖĞÜS & ARKA KOL',
        ['Egzersiz', 'Set', 'Tekrar', 'Teknik / Şiddet', 'Dinlenme'],
        ['1. Barbell Bench Press', '4', '6-8', 'RPE 8-9', '120 sn'],
        ['2a. Incline Dumbbell Press', '3', '10-12', 'Süperset', '0 sn'],
        ['2b. Pec Deck Fly', '3', '12-15', '1-2 tekrar cepte', '90 sn'],
      ),
    );
    expect(rows).toEqual([
      {
        heading: '1. Gün: Göğüs & Arka Kol',
        weekday: undefined,
        rows: ['Barbell Bench Press 4×6-8 rir 1-2 [RPE 8-9; 120 sn]', 'Incline Dumbbell Press 3×10-12 ss [0 sn]', 'Pec Deck Fly 3×12-15 rir 1-2 ss [90 sn]'],
      },
    ]);
  });

  test('a multi-week table: the first week is the program, the later weeks are said as not read (the app moves the numbers itself)', () => {
    const doc = readDocument(
      table([40, 420, 560, 700, 840], 'Upper A', ['Exercise', 'Week 1', 'Week 2', 'Week 3', 'Week 4'], ['Bench Press', '3x8', '3x9', '4x8', '2x8'], ['Pendlay Row', '3x10', '3x11', '4x10', '2x10']),
    );
    expect(doc.days.map(shown)).toEqual([{ heading: 'Upper A', weekday: undefined, rows: ['Bench Press 3×8-8', 'Pendlay Row 3×10-10'] }]);
    expect(doc.unread).toEqual(['Week 2', 'Week 3', 'Week 4']);
  });
});

describe("a coach's list", () => {
  test('a Turkish gym card: spelled-out sets and reps, numbered lines, rest and a side as notes, cardio not read, "veya" kept for the user', () => {
    expect(
      read(
        lines(
          'PAZARTESİ - SIRT / ÖN KOL',
          'Isınma: 10 dk koşu bandı yürüyüş',
          '1- Lat Pulldown 4 set 10 tekrar (dinlenme 90 sn)',
          '2- Seated Cable Row 4x10',
          '3- One Arm Dumbbell Row 3x12 tkr (her kol)',
          '4- Hammer Curl 3x12 (son set tükeniş)',
          'ÇARŞAMBA - BACAK',
          '1- Squat veya Leg Press 4 set 10 tekrar',
          '2- Bulgarian Split Squat 3x10 her bacak',
          'Bitiş: 20 dk eğimli yürüyüş',
        ),
      ),
    ).toEqual([
      {
        heading: 'Pazartesi - Sırt / Ön Kol',
        weekday: 'MONDAY',
        rows: [
          '? Isınma: 10 dk koşu bandı yürüyüş',
          'Lat Pulldown 4×10-10 [dinlenme 90 sn]',
          'Seated Cable Row 4×10-10',
          'One Arm Dumbbell Row 3×12-12 [her kol]',
          'Hammer Curl 3×12-12 [son set tükeniş]',
        ],
      },
      {
        heading: 'Çarşamba - Bacak',
        weekday: 'WEDNESDAY',
        rows: ['Squat veya Leg Press 4×10-10', 'Bulgarian Split Squat 3×10-10 [her bacak]', '? Bitiş: 20 dk eğimli yürüyüş'],
      },
    ]);
  });

  test('an English message: split labels without a day word are days; "sets of", RPE, load, AMRAP+ and pyramids', () => {
    expect(
      read(
        lines(
          'Push A',
          'Bench press 3 sets of 8-10 @ RPE 8',
          'Deadlift 100kg 3x5',
          'Overhead press 3x10+',
          'Incline DB press 3x10/8/6',
          'Leg press 3-4 x 10',
          'Pull',
          'Pull-ups 3 sets x AMRAP',
          'Barbell row 4 x 8 rest 2-3 min',
          'Face pull 3x15 tempo 2-1-1-0',
        ),
      ),
    ).toEqual([
      {
        heading: 'Push A',
        weekday: undefined,
        rows: [
          'Bench press 3×8-10 rir 2-2 [@ RPE 8]',
          'Deadlift 3×5-5 [100kg]',
          'Overhead press 3×10-10 [+]',
          'Incline DB press 3×6-10 [10/8/6]',
          'Leg press 3×10-10 [3-4 x 10]',
        ],
      },
      { heading: 'Pull', weekday: undefined, rows: ['? Pull-ups 3 sets x AMRAP', 'Barbell row 4×8-8 [rest 2-3 min]', 'Face pull 3×15-15 [tempo 2-1-1-0]'] },
    ]);
  });

  test('what the program cannot hold is shown as not read: 5/3/1, EMOM, myo-reps, rest-pause, a drop-set chain, a timed hold', () => {
    const rows = read(
      lines('Day 1', 'Squat 5/3/1', 'Power clean EMOM 10: 3 reps', 'Lateral raise 12-15 +3+3+3 myo-reps', 'Curl 15+5+5 rest-pause', 'Curl 30kg x 8 → 20kg x 6', 'Plank 3x60s', 'Bench press 3x8'),
    )[0].rows;
    expect(rows).toEqual([
      '? Squat 5/3/1',
      '? Power clean EMOM 10: 3 reps',
      '? Lateral raise 12-15 +3+3+3 myo-reps',
      '? Curl 15+5+5 rest-pause',
      '? Curl 30kg x 8 → 20kg x 6',
      '? Plank 3x60s',
      'Bench press 3×8-8',
    ]);
  });

  test('warm-up sets are not working sets; a rest day is no day', () => {
    expect(read(lines('Day 1', 'Squat 2 warm-up + 3 working x 5', 'Day 2', 'Rest', 'Day 3', 'Bench 3x5'))).toEqual([
      { heading: 'Day 1', weekday: undefined, rows: ['Squat 3×5-5 [2 warm-up]'] },
      { heading: 'Day 3', weekday: undefined, rows: ['Bench 3×5-5'] },
    ]);
  });
});

describe("a document's chrome is not the program", () => {
  test("dates, a page number, a handle, a link, a phone number and a phone's status bar are dropped, not shown", () => {
    const doc = readDocument(lines('9:41 5G 84%', 'Coach Ada @ada.fit', 'www.example.com · 0532 456 78 90', '12/10/2026', 'Day 1', 'Squat 3x5', 'Bench 3x8', 'Page 1/4'));
    expect(doc.days.map(shown)).toEqual([{ heading: 'Day 1', weekday: undefined, rows: ['Squat 3×5-5', 'Bench 3×8-8'] }]);
    expect(doc.unread).toEqual([]);
  });

  test('an app screenshot: the set table under each move is the move (working sets counted, warm-up rows not, the previous column not read)', () => {
    const doc = table(
      [40, 120, 320, 480],
      'Push Day',
      'Bench Press (Barbell)',
      ['SET', 'PREVIOUS', 'KG', 'REPS'],
      ['W', '40 kg x 10', '40', '10'],
      ['1', '80 kg x 8', '80', '8'],
      ['2', '80 kg x 8', '80', '8'],
      ['3', '80 kg x 7', '80', '7'],
      'Triceps Pushdown (Cable)',
      ['SET', 'PREVIOUS', 'KG', 'REPS'],
      ['1', '25 kg x 12', '25', '12'],
      ['2', '25 kg x 12', '25', '12'],
    );
    expect(read(doc)).toEqual([{ heading: 'Push Day', weekday: undefined, rows: ['Bench Press (Barbell) 3×7-8', 'Triceps Pushdown (Cable) 2×12-12'] }]);
  });
});
