/**
 * Synthetic documents for the program reader (K-1283): words with boxes as the local module gives them (top left origin,
 * y down). Made up programs in the layouts people bring: a designed sheet of day cards (a name column and a sets column,
 * names wrapped onto two lines, a heading drawn twice as a shadow, a superset pair, a title above and a footnote below),
 * a plain list, and a photographed page read line by line. No real person's program or name is in them (ADR-099 #6).
 */
import type { DocumentText, TextPage, TextWord } from '@/import/documentText';

/** A line's words from x, at top y, each character `char` wide and one space between words. */
export function line(text: string, x: number, y: number, height = 17.6, char = 7): TextWord[] {
  const words: TextWord[] = [];
  let at = x;
  for (const word of text.split(' ')) {
    words.push({ text: word, x: at, y, width: word.length * char, height });
    at += word.length * char + height * 0.3;
  }
  return words;
}

/** The same words drawn again a hair off: a design tool's shadow layer. */
const shadow = (words: TextWord[], by = 0.8): TextWord[] => words.map((w) => ({ ...w, x: w.x + by, y: w.y + by }));

export type CardRow = { names: string[]; sets?: string; effort?: string; superset?: boolean; inline?: string };

/**
 * A day card: its heading (and its shadow) at x, y; then a row every 50 units: the name lines in the name column (one line
 * 15 apart from the next), the sets in the sets column 172 to the right level with the row's top, the effort under them,
 * "(Super Set)" under that. `inline`: a name and its sets on one line, as a tool sometimes sets them.
 */
export function card(heading: string, x: number, y: number, rows: CardRow[]): TextWord[] {
  const head = line(heading, x, y, 21.6, 11);
  const words = [...head, ...shadow(head)];
  rows.forEach((row, i) => {
    const top = y + 40 + i * 50;
    const nameTop = row.names.length === 1 ? top + 7 : top;
    row.names.forEach((name, n) => words.push(...line(name, x, nameTop + n * 15)));
    if (row.inline !== undefined) words.push(...line(row.inline, x, top + 3, 24.4));
    if (row.sets !== undefined) words.push(...line(row.sets, x + 172, top));
    if (row.effort !== undefined) words.push(...line(row.effort, x + 172, top + 15));
    if (row.superset === true) words.push(...line('(Super Set)', x + 172, top + 30, 11.1));
  });
  return words;
}

const page = (words: TextWord[], width = 842, height = 1190): TextPage => ({ width, height, words });

/** A designed sheet: three day cards above, two below, a title and a footnote; Turkish weekday headings in capitals. */
export const CARDS: DocumentText = {
  pages: [
    page([
      ...line('Hypertrophy Block', 100, 91, 57.4, 30),
      ...shadow(line('Hypertrophy Block', 100, 91, 57.4, 30), 2.1),
      ...card('PAZARTESİ', 45, 200, [
        { names: ['Incline Machine', 'Chest Press'], sets: '3x6-8', effort: 'Rir1-2' },
        { names: ['Bench Press'], sets: '2x5', effort: 'Rir1' },
        { names: ['Lateral Raise'], sets: '3x10-12', effort: 'Failure' },
        { names: ['Triceps Pushdown'], sets: '2x8-10', effort: 'Rir1-Failure' },
      ]),
      ...card('SALI', 312, 200, [
        { names: ['Lat Pulldown'], sets: '3x8-10', effort: 'Rir2' },
        { names: ['Hammer Curl', 'Reverse Barbell Curl'], sets: '2x10-12', effort: 'Failure', superset: true },
        { names: [], inline: 'Cable Curl 2x8-10', effort: 'Failure' },
      ]),
      ...card('ÇARŞAMBA', 580, 200, [
        { names: ['Leg Press'], sets: '3x10-12', effort: 'Rir2' },
        { names: ['Seated Leg Curl'], sets: '3x8-10', effort: 'Rir1' },
        { names: ['Pull Up'], sets: '3x' },
      ]),
      ...card('CUMA', 178, 627, [
        { names: ['Romanian', 'Deadlift'], sets: '3x6-8', effort: 'Rir2' },
        { names: ['Leg Extansion'], sets: '2x12-15', effort: 'Failure' },
      ]),
      ...card('CUMARTESİ', 446, 627, [{ names: ['Overhead Press'], sets: '3x5-6', effort: 'Rir1-2' }]),
      // Under the cards, after a wide gap: a footnote, never a move of the day above it.
      ...line('*After two sessions:', 178, 820),
      ...line('3x15 Cable Crunch / 3x15 Calf Raise', 199, 840),
    ]),
  ],
};

/** A plain list: "Day n - name" headings, one move a line, the effort after the sets, a rest note. */
export const LIST: DocumentText = {
  pages: [
    page([
      ...line('Upper Lower Plan', 40, 40, 30, 14),
      ...line('Day 1 - Upper', 40, 100, 20, 9),
      ...line('Bench press 4x6-8 RIR 2', 40, 130),
      ...line('Barbell row 3 x 8 RIR 1-2', 40, 150),
      ...line('Face pull 3×15', 40, 170),
      ...line('Day 2 - Lower', 40, 210, 20, 9),
      ...line('Squat 5x5 RIR 2', 40, 240),
      ...line('Romanian deadlift 3x8-10 rir 1', 40, 260),
      ...line('Rest 2-3 min between sets', 40, 280),
    ]),
  ],
};

/** A photographed page, read line by line (image pixels): Turkish headings, supersets marked on each line, noise. */
export const PHOTO: DocumentText = {
  pages: [
    page(
      [
        ...line('Gün 1 — İtiş', 60, 120, 40, 18),
        ...line('Squat 3X5', 60, 200, 34, 16),
        ...line('Leg press 3×10-12 Rir 2', 60, 250, 34, 16),
        ...line('Calf raise 4x12-15 RIR1-Failure', 60, 300, 34, 16),
        ...line('Gün 2', 60, 400, 40, 18),
        ...line('Pull-up 3x6-8 (superset)', 60, 480, 34, 16),
        ...line('Dumbbell row 3x8-10 (superset)', 60, 530, 34, 16),
        ...line('@@ ## ~~', 60, 580, 34, 16),
        ...line('Romanian deadlift 3x', 60, 630, 34, 16),
        ...line('Hip thrust 0x10', 60, 680, 34, 16),
      ],
      1170,
      2532,
    ),
  ],
};

/** No heading at all: the moves are one day. */
export const NO_HEADING: DocumentText = {
  pages: [page([...line('Bench press 3x8', 40, 100), ...line('Lat pulldown 3x10-12', 40, 130)])],
};

/** Two pages, each with its own day; each page's boxes start again at its top. */
export const TWO_PAGES: DocumentText = {
  pages: [
    page([...line('Day A', 40, 60, 20, 9), ...line('Squat 3x5', 40, 100)], 600, 800),
    page([...line('Day B', 40, 60, 20, 9), ...line('Bench press 3x5', 40, 100)], 600, 800),
  ],
};
