/** The version of the legal texts, from data/parameters/legal.json (ADR-029: parameters the phone reads; K-1591). */
import params from '../../../../data/parameters/legal.json';

type Parameter = { key: string; value: unknown };
function param<T>(key: string): T {
  const found = (params.parameters as Parameter[]).find((p) => p.key === key);
  if (found === undefined) throw new Error(`legal.json has no ${key}`);
  return found.value as T;
}

export const legalParams = {
  textVersion: param<number>('legal_text_version'),
};
