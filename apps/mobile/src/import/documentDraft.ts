/**
 * Turns the program read on the phone into the import draft (K-1283, ADR-099). The preview keeps the original names,
 * effort and supersets. The existing program writer takes the chosen moves, sets and reps from the same draft.
 */
import { t } from '@/copy';
import type { Move } from '@/train/trainData';

import rules from '../../../../data/import/document-rules.json';
import type { DocumentRead, Effort } from './documentText';
import { sameName, type DraftDay, type DraftMove } from './draft';
import { matchNames } from './match';
import { importParams } from './params';

export type DocumentMove = DraftMove & { read: string; effort?: Effort; superset?: number };
export type DocumentDay = DraftDay & { moves: DocumentMove[]; unread: string[] };
type DocumentDraft = { kind: 'draft'; days: DocumentDay[]; unread: string[] } | { kind: 'nothing' };

export function documentNames(read: DocumentRead): Map<string, number> {
  const names = new Map<string, number>();
  for (const { rows } of read.days) {
    for (const row of rows) if (row.kind === 'move') names.set(row.name, (names.get(row.name) ?? 0) + 1);
  }
  return names;
}

export function matchDocument(read: DocumentRead, moves: Move[]) {
  const { spellings, synonyms } = rules;
  const { matchSureMin: sureMin, matchSureMargin: sureMargin } = importParams.document;
  return matchNames(documentNames(read), moves, { spellings, synonyms, sureMin, sureMargin });
}

export function documentDraft(read: DocumentRead, choices: ReadonlyMap<string, string | null>, leftOut: ReadonlySet<string>): DocumentDraft {
  const days: DocumentDay[] = [];
  const unread = [...read.unread];
  read.days.forEach(({ heading, weekday, rows }, index) => {
    const day: DocumentDay = { name: heading ?? t('programEditor.defaultName', { number: index + 1 }), moves: [], unread: [] };
    if (weekday !== undefined) day.weekday = weekday;
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.kind === 'unread') {
        day.unread.push(row.text);
        continue;
      }
      const { name, sets, reps, effort, superset } = row;
      if (leftOut.has(name)) continue;
      const id = choices.get(name);
      const key = typeof id === 'string' ? `id ${id}` : `name ${sameName(name)}`;
      if (seen.has(key)) {
        day.unread.push(`${name} ${sets}x${reps.min}${reps.max === reps.min ? '' : `-${reps.max}`}`);
        continue;
      }
      seen.add(key);
      const move = typeof id === 'string' ? { exerciseId: id } : { ownName: name.trim() };
      day.moves.push({ ...move, sets, reps, read: name, ...(effort === undefined ? {} : { effort }), ...(superset === undefined ? {} : { superset }) });
    }
    if (day.moves.length > 0) days.push(day);
    else unread.push(...day.unread);
  });
  return days.length === 0 ? { kind: 'nothing' } : { kind: 'draft', days, unread };
}
