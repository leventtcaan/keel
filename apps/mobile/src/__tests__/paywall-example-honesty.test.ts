/**
 * The paywall's examples are nobody's data (U1, U3; App Store 3.1.2 and 2.3.1). Shown to a person whose own weight has not
 * held, "Your weight has held for 3 weeks" under "This week's call" reads as their week, and a small Example tag does not undo
 * that. So every visible line of the examples speaks of a sample, never of "you": no "your", no Turkish second-person
 * possessive, no "this week", and the spoken label says first that it is an example and not the person's data.
 */
import en from '../../../../data/copy/en.json';
import tr from '../../../../data/copy/tr.json';

type Tree = { [key: string]: string | Tree };

function example(copy: unknown): Tree {
  return ((copy as Tree).subscription as Tree).example as Tree;
}

function visible(part: Tree): [string, string][] {
  return Object.entries(part).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[0] !== 'label' && entry[0] !== 'spoken');
}

describe('the paywall examples never speak as the person\'s own data', () => {
  test.each(['weight', 'set'])('English %s example: no "your", no "this week"', (name) => {
    for (const [key, words] of visible(example(en)[name] as Tree)) {
      expect([key, words]).not.toEqual([key, expect.stringMatching(/\byour\b|\bthis week\b/i)]);
    }
  });

  test.each(['weight', 'set'])('Turkish %s example: no second-person possessive, no "bu hafta"', (name) => {
    // kilon, antrenmanın, senin: the words a Turkish reader takes as their own.
    const own = /\bkilon\b|antrenmanın\b|\bsenin\b|\bbu hafta/i;
    for (const [key, words] of visible(example(tr)[name] as Tree)) {
      expect([key, words]).not.toEqual([key, expect.stringMatching(own)]);
    }
  });

  test('the spoken weight example says first that it is an example and not the person\'s data', () => {
    expect((example(en).weight as Tree).label).toMatch(/^Example, not your data:/);
    expect((example(tr).weight as Tree).label).toMatch(/^Örnek, senin verin değil:/);
  });
});
