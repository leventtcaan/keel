/** The wall's numbers on the phone (K-1551), from data/parameters/wall.json (ADR-029: parameters the phone reads). */
import params from '../../../../data/parameters/wall.json';

type Parameter = { key: string; value: unknown };
function param(key: string): number {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`wall.json has no ${key}`);
  return found.value as number;
}

export const wallParams = {
  linesPerWorkout: param('lines_per_workout'),
  againAfterDays: param('line_again_after_days'),
  floorReadAgainAfterMinutes: param('floor_read_again_after_minutes'),
};
