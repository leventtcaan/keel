/**
 * When the rest's tones are played (K-1449, Codex review): once a rest each, when its moment is crossed (a skipped second does not
 * lose it), and not long after (back in front minutes later, nothing is played late).
 */
import { LATE_MS, tonesDue } from '@/train/useRestTones';

const END = 1_000_000;
const WARN = 10;

test('the first tone from the warning moment, the last from the end', () => {
  expect(tonesDue(END - 11_000, END, WARN, new Set())).toEqual([]);
  expect(tonesDue(END - 10_000, END, WARN, new Set())).toEqual(['soon']);
  expect(tonesDue(END, END, WARN, new Set(['soon']))).toEqual(['end']);
});

test('a skipped second is no lost tone: the moment crossed is enough', () => {
  expect(tonesDue(END - 9_300, END, WARN, new Set())).toEqual(['soon']);
  expect(tonesDue(END + 800, END, WARN, new Set(['soon']))).toEqual(['end']);
});

test('once each: one already played is not played again', () => {
  expect(tonesDue(END - 5_000, END, WARN, new Set(['soon']))).toEqual([]);
  expect(tonesDue(END + 1_000, END, WARN, new Set(['soon', 'end']))).toEqual([]);
});

test('not long after: a tone more than LATE_MS late is let go', () => {
  expect(tonesDue(END + LATE_MS + 1, END, WARN, new Set(['soon']))).toEqual([]);
  expect(tonesDue(END - WARN * 1000 + LATE_MS + 1, END, WARN, new Set())).toEqual([]);
});
