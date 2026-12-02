/**
 * The store's subscription texts sell what the subscription opens, never logging (ADR-255 #3, ADR-091 #1: logging is free). "Full tracking"
 * once said otherwise; it does not come back in either language.
 */
import en from '../../../../data/copy/store.en.json';
import tr from '../../../../data/copy/store.tr.json';

test.each([
  ['en', en, /track|logging/i],
  ['tr', tr, /takip|kayıt/iu],
] as const)('%s: the monthly and yearly descriptions sell no logging', (_lang, store, logging) => {
  for (const plan of Object.values(store.subscriptions)) expect(plan.description).not.toMatch(logging);
});
