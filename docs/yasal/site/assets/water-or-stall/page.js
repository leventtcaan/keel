/*
 * The water-or-stall page: reads the form, asks engine.js, shows the answer. Every text and number comes from the page's
 * own data block (#wos-data, built by tools/water_or_stall/build.py from data/copy and data/parameters); none is written
 * here (K2). Nothing typed leaves the page: no request, no storage, no analytics.
 */
(function () {
  'use strict';

  const data = JSON.parse(document.getElementById('wos-data').textContent);
  const S = data.strings;
  const rules = data.rules;
  const engine = window.WaterOrStall;
  const lang = data.lang;
  const $ = (id) => document.getElementById(id);
  const form = $('wos-form');
  const result = $('wos-result');
  const errors = $('wos-errors');

  function fill(template, values) {
    return template.replace(/\{(\w+)\}/g, (all, key) => (key in values ? values[key] : all));
  }

  function todayIso() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  }

  function longDate(iso) {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(engine.dayOf(iso) * 86400000));
  }

  function shortDate(iso) {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(engine.dayOf(iso) * 86400000));
  }

  function unit() {
    return form.elements.unit.value;
  }

  /**
   * A weight the rules read, in the chosen unit, to the hundredths the rules compare (stored_kg_decimals): a margin of 0.58
   * shown as 0.6 would not be the margin the page explains. Signed when asked.
   */
  function weight(kg, signed) {
    const value = unit() === 'lb' ? kg / engine.KG_PER_LB : kg;
    const decimals = rules.page.stored_kg_decimals;
    const text = new Intl.NumberFormat(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals,
      signDisplay: signed ? 'exceptZero' : 'auto' }).format(value);
    return text + ' ' + S.form.units[unit()];
  }

  function text(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function showErrors(error) {
    errors.replaceChildren(text('h2', 'wos-errors-title', S.errors.heading),
      text('p', null, fill(S.errors[error.key], { line: error.line, date: error.date ? longDate(error.date) : '' })));
    errors.hidden = false;
    result.hidden = true;
    errors.focus();
  }

  function verdictCopy(read) {
    switch (read.verdict) {
      case 'not_yet': return S.app['not_yet.' + read.rule];
      case 'moving': return S.app['moving.toward_goal'];
      case 'one_flat_week': return S.app['one_flat_week.wait_one_more_week'];
      case 'real_change': return S.result.real_change[read.direction];
      case 'holding': return S.result.holding;
      case 'moved': return S.result.moved[read.direction];
      default: throw new Error('No words for ' + read.verdict);
    }
  }

  function ruleSentence(rule) {
    if (rule === 'weight_steady') return S.result.ruleSteady;
    if (rule === 'weight_moved') return S.result.ruleMoved;
    return S.app['rule.' + rule];
  }

  function sources(rule, phase) {
    const cited = rules.rules[rule].sources;
    const list = cited[phase] || cited.any;
    return list.map((s) => S.tags[s.tag] + ': ' + S.docs[s.doc] + ' (' + s.doc + ' ' + s.anchor + ')');
  }

  /** Weekly means as a line, the noise band around the first week, today's week as the "you are here" dot (ADR-094). */
  function chart(weeks, marginKg) {
    const ns = 'http://www.w3.org/2000/svg';
    const W = 320;
    const H = 140;
    const pad = 18;
    const first = weeks[0].meanKg;
    const values = weeks.map((w) => w.meanKg).concat([first - marginKg, first + marginKg]);
    const lo = Math.min.apply(null, values);
    const hi = Math.max.apply(null, values);
    const span = hi - lo || 1;
    const x = (i) => pad + (i * (W - 2 * pad)) / Math.max(weeks.length - 1, 1);
    const y = (kg) => pad + ((hi - kg) * (H - 2 * pad)) / span;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'wos-chart');
    svg.setAttribute('aria-hidden', 'true');
    const el = (name, attrs) => {
      const node = document.createElementNS(ns, name);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.appendChild(node);
      return node;
    };
    el('rect', { x: pad, y: y(first + marginKg), width: W - 2 * pad, height: y(first - marginKg) - y(first + marginKg), class: 'wos-band', rx: 6 });
    el('polyline', { points: weeks.map((w, i) => x(i) + ',' + y(w.meanKg)).join(' '), class: 'wos-line' });
    weeks.forEach((w, i) => el('circle', { cx: x(i), cy: y(w.meanKg), r: i === weeks.length - 1 ? 6 : 4,
      class: i === weeks.length - 1 ? 'wos-here' : 'wos-dot' }));
    return svg;
  }

  function weeksTable(weeks) {
    const table = text('table', 'wos-weeks');
    const caption = text('caption', null, S.result.weeks);
    const head = document.createElement('thead');
    const row = document.createElement('tr');
    [S.result.weekEnding, S.result.average, S.result.weighIns].forEach((label) => {
      const th = text('th', null, label);
      th.scope = 'col';
      row.appendChild(th);
    });
    head.appendChild(row);
    const body = document.createElement('tbody');
    weeks.forEach((w) => {
      const tr = document.createElement('tr');
      tr.append(text('td', null, shortDate(w.ends)), text('td', 'wos-num', weight(w.meanKg)), text('td', 'wos-num', String(w.weighIns)));
      body.appendChild(tr);
    });
    table.append(caption, head, body);
    return table;
  }

  function render(read, phase) {
    const copy = verdictCopy(read);
    const parts = [text('h2', 'wos-result-label', S.result.heading)];
    const title = text('p', 'wos-verdict', copy.title);
    title.id = 'wos-verdict';
    title.tabIndex = -1;
    parts.push(title, text('p', 'wos-verdict-body', copy.body));
    if (read.nextReview) parts.push(text('p', 'wos-look-again', fill(S.result.lookAgain, { date: longDate(read.nextReview) })));
    if (read.weeks) {
      const figure = text('figure', 'wos-figure');
      figure.append(chart(read.weeks, read.marginCg / 100), weeksTable(read.weeks));
      parts.push(figure);
      const first = read.weeks[0].meanKg;
      const last = read.weeks[read.weeks.length - 1].meanKg;
      const facts = text('ul', 'wos-facts');
      facts.append(text('li', null, fill(S.result.change, { change: weight(last - first, true) })),
        text('li', null, fill(S.result.margin, { margin: weight(read.marginCg / 100) })),
        text('li', null, fill(S.result.window, { days: String(read.windowDays) })));
      parts.push(facts);
    }
    const why = text('div', 'wos-why');
    why.append(text('h3', null, S.result.rule), text('p', null, ruleSentence(read.rule)), text('h3', null, S.result.sources));
    const list = text('ul', 'wos-sources');
    sources(read.rule, phase).forEach((line) => list.appendChild(text('li', null, line)));
    why.appendChild(list);
    parts.push(why);
    result.replaceChildren.apply(result, parts);
    result.hidden = false;
    errors.hidden = true;
    title.focus();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const today = todayIso();
    const parsed = engine.parseLines(form.elements.weights.value, form.elements.firstDay.value || null, unit(), today,
      rules.page.stored_kg_decimals);
    if (parsed.error) return showErrors(parsed.error);
    const planStart = form.elements.planStart.value || undefined;
    if (planStart && (engine.typedDate(planStart) === null || planStart > today)) return showErrors({ key: 'planStart' });
    const phase = form.elements.phase.value;
    const read = engine.read(rules, { today, sex: form.elements.sex.value, phase, planStart, weighIns: parsed.weighIns });
    render(read, phase);
  });

  $('wos-example').addEventListener('click', () => {
    const example = data.example;
    form.elements.phase.value = example.phase;
    form.elements.sex.value = example.sex;
    const first = engine.dayOf(todayIso()) - (example.kg.length - 1);
    form.elements.firstDay.value = engine.isoOf(first);
    const decimals = rules.page.stored_kg_decimals;
    form.elements.weights.value = example.kg.map((kg) => {
      const value = unit() === 'lb' ? Number(kg) / engine.KG_PER_LB : Number(kg);
      return String(Number(value.toFixed(decimals)));
    }).join('\n');
    form.elements.planStart.value = '';
  });

  $('wos-clear').addEventListener('click', () => {
    form.elements.weights.value = '';
    form.elements.firstDay.value = '';
    form.elements.planStart.value = '';
    result.hidden = true;
    errors.hidden = true;
  });

  form.elements.firstDay.max = todayIso();
  form.elements.planStart.max = todayIso();
})();
