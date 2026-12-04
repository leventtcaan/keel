/**
 * A weight handed to the weigh-in screen (K-1481): the one the person told the coach, Edit on its card, in the app's unit. In memory only,
 * never in a link (V3: a weight is health data), and taken once: the screen opened after it fills in the last weigh-in as before.
 */
let handed: number | null = null;

export function handOffWeight(weight: number): void {
  handed = weight;
}

export function takeWeight(): number | null {
  const taken = handed;
  handed = null;
  return taken;
}
