/**
 * What the boxes of a set still to do hold. `loadKg`: the kg the shown weight stands for when the phone set it (the suggestion, or a step
 * to a load the gym makes), so it is stepped from and logged as that load and not as the rounded number read back (11.34 kg shows as
 * 11.3); null once the user types.
 */
export type Entry = {
  load: string;
  loadKg: number | null;
  reps: string;
  /** The reps left the person picked; null until they pick one (9b, ADR-094 Ek 2): nothing is chosen for them. */
  rir: number | null;
  /** Null is the note field closed (one tap stays one tap); a string, open with what is typed. */
  note: string | null;
};
