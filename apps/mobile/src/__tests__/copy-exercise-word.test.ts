/**
 * One word for one thing (K-1591): Today said "6 exercises" and Workout "6 moves" for the same six. It is "exercise" in English and
 * "hareket" in Turkish; "move" stays a verb ("Move it", "Move up"). A consent's text is left out: it changes with its version only.
 */
import en from '../../../../data/copy/en.json';
import tr from '../../../../data/copy/tr.json';

type Tree = { [key: string]: string | Tree };

function lines(tree: Tree, path = ''): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) => (typeof value === 'string' ? [[`${path}${key}`, value] as [string, string]] : lines(value, `${path}${key}.`)));
}

/** "A move" to another home, and what a week does to the scale: the other senses of the word. */
const OTHER_SENSE = new Set(['state.kind.busy.body', 'decision.no_decision_yet.declared_context.body']);

test('English: a move is never a thing one trains', () => {
  const noun = /(\b(an?|the|this|these|that|which|what kind of|own|no|other|another|every|each|any|your|all|top|new|planned|same|\d+)|\}) moves?\b/i;
  const found = lines(en as unknown as Tree).filter(([key, words]) => !key.startsWith('consent.') && !OTHER_SENSE.has(key) && noun.test(words));
  expect(found).toEqual([]);
});

test('Turkish: "egzersiz" only where the workouts of Apple Health are meant', () => {
  const found = lines(tr as unknown as Tree).filter(([, words]) => /egzersiz/i.test(words));
  expect(found.filter(([, words]) => !words.includes('Apple Health') && !words.includes('kardiyo')).map(([key]) => key)).toEqual([]);
});
