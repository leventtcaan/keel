/** Apple Health's reads and the weigh-in chart, from data/parameters/health.json (ADR-029: parameters the phone reads). */
import params from '../../../../data/parameters/health.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`health.json has no ${key}`);
  return found.value as T;
}

export const healthParams = {
  weightReadDays: param<number>('health_weight_read_days'),
  weightHistoryDays: param<number>('health_weight_history_days'),
  weightImportDays: param<number>('health_weight_import_days'),
  chartDays: param<number>('weigh_in_chart_days'),
  historyDays: param<number>('weigh_in_history_days'),
  listDays: param<number>('weigh_in_list_days'),
  activityReadDays: param<number>('health_activity_read_days'),
  cardioWorkoutTypes: param<number[]>('health_cardio_workout_types'),
  workoutCardioKinds: param<Record<string, string>>('health_workout_cardio_kinds'),
  workoutMarginMinutes: param<number>('health_workout_overlap_margin_minutes'),
};
