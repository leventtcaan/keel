/**
 * Sets handed to the workout screen (K-1481, ADR-277 #3, #8): what the person told the coach they lifted, for a workout not yet started.
 * The workout opens on that move with each row filled in from them (the load in kg, the reps); the person logs each set there, and the
 * workout starts the way it always does, with the first set. Kept in memory only (V3: no link carries it) and taken once.
 */
export type HandedSets = { exerciseId: string; sets: { loadKg: number; reps: number }[] };

let handed: HandedSets | null = null;

export function handOffSets(sets: HandedSets): void {
  handed = sets;
}

/** The sets handed, once: the next workout opened after it finds none. */
export function takeHandedSets(): HandedSets | null {
  const taken = handed;
  handed = null;
  return taken;
}

/** The set a row starts from: the handed set at that row, the last one past them. */
export function handedRow(sets: HandedSets, row: number): { loadKg: number; reps: number } | undefined {
  return sets.sets[Math.min(row, sets.sets.length - 1)];
}
