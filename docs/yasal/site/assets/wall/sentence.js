/*
 * How a line of the wall is written and dealt: the app's own rules (apps/mobile/src/wall/sentence.ts), for the browser.
 * apps/mobile/src/__tests__/wall-page.test.ts holds the two to the same answers, for every sentence in both languages.
 */
(function (root) {
  'use strict';

  const PLACE = '{word}';
  const PLACE_CAPITAL = '{Word}';

  /** The sentence with its word in place; with none chosen, the place is left open ("…"). */
  function sentence(pattern, word, locale) {
    if (!pattern.takesWord) return pattern.text;
    if (word === undefined) return pattern.text.replace(PLACE, '…').replace(PLACE_CAPITAL, '…').replace('….', '…');
    const [first = '', ...others] = [...word.text];
    return pattern.text.replace(PLACE, word.text).replace(PLACE_CAPITAL, first.toLocaleUpperCase(locale) + others.join(''));
  }

  function one(from, random) {
    return from[Math.floor(random() * from.length)];
  }

  /** The sentence picked, whole: it keeps the word chosen where it takes one, or is dealt one. */
  function withPattern(choices, now, id, random = Math.random) {
    const pattern = choices.patterns.find((p) => p.id === id);
    if (pattern === undefined) return now;
    if (!pattern.takesWord) return { pattern: id, word: undefined };
    return { pattern: id, word: now.word ?? one(choices.words, random).id };
  }

  /** The word picked. Only here, not in the app: where the sentence takes no word, one that does is dealt. */
  function withWord(choices, now, id, random = Math.random) {
    const takes = choices.patterns.filter((p) => p.takesWord);
    return { pattern: takes.some((p) => p.id === now.pattern) ? now.pattern : one(takes, random).id, word: id };
  }

  /** Another sentence than the one showing, by chance, whole as it stands. */
  function another(choices, now, random = Math.random) {
    const pattern = one(choices.patterns.filter((p) => p.id !== now?.pattern), random);
    if (!pattern.takesWord) return { pattern: pattern.id, word: undefined };
    return { pattern: pattern.id, word: one(choices.words.filter((w) => w.id !== now?.word), random).id };
  }

  root.WallSentence = { sentence, withPattern, withWord, another };
})(self);
