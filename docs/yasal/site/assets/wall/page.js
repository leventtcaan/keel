/*
 * The wall page: deals a line onto the note, lets its words be chosen, copies it. The sentences and the words shown come from
 * the page's data block (#wall-data, built by tools/wall_page/build.py). Nothing is sent, stored or counted.
 */
(function () {
  'use strict';

  const data = JSON.parse(document.getElementById('wall-data').textContent);
  const { sentence, withPattern, withWord, another } = window.WallSentence;
  const $ = (id) => document.getElementById(id);
  const note = $('wall-note');
  const line = $('wall-line');
  const status = $('wall-status');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MOST_TILT = 2.2; // degrees, either way
  let chosen = null;
  let side = 1;

  function show(next) {
    chosen = next;
    const pattern = data.patterns.find((p) => p.id === chosen.pattern);
    line.textContent = sentence(pattern, data.words.find((w) => w.id === chosen.word), data.lang);
    status.textContent = '';
    for (const input of document.querySelectorAll('#wall-choose input')) input.checked = input.value === chosen[input.name];
  }

  /** The next note lands tilted the other way, so two in a row never look like one. */
  function deal() {
    side = -side;
    const tilt = side * MOST_TILT * (0.4 + 0.6 * Math.random());
    note.style.setProperty('--tilt', `${tilt}deg`);
    show(another(data, chosen));
    if (still.matches || !note.animate) return;
    note.animate(
      [{ transform: `translateY(-14px) rotate(${tilt + side * 4}deg)`, opacity: 0 }, { transform: `rotate(${tilt}deg)`, opacity: 1 }],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
  }

  function chips(box, name, items, pick) {
    for (const item of items) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      const text = document.createElement('span');
      Object.assign(input, { type: 'radio', name, value: item.id });
      input.addEventListener('change', () => show(pick(data, chosen, item.id)));
      text.textContent = item.text;
      label.append(input, text);
      box.append(label);
    }
  }

  /** For a browser without the clipboard, or one that refuses it: the line itself, selected; left selected if that fails too. */
  function copySelected() {
    const selection = window.getSelection();
    selection.selectAllChildren(line);
    const done = document.execCommand('copy');
    if (done) selection.removeAllRanges();
    return done;
  }

  async function copy() {
    let done = false;
    try {
      await navigator.clipboard.writeText(line.textContent);
      done = true;
    } catch {
      done = copySelected();
    }
    status.textContent = done ? data.strings.copied : data.strings.copyFailed;
  }

  chips($('wall-words'), 'word', data.words, withWord);
  chips($('wall-patterns'), 'pattern', data.patterns.map((p) => ({ id: p.id, text: sentence(p, undefined, data.lang) })), withPattern);
  $('wall-another').addEventListener('click', deal);
  $('wall-copy').addEventListener('click', copy);
  $('wall-controls').hidden = false;
  deal();
})();
