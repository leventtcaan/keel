/*
 * The water-or-stall page's reader: a port of the Next Call engine's weight rules (backend/src/main/java/app/keel/engine:
 * DataSufficiency, DecisionWindow, NoiseMargin, WeeklySpine, and DecisionPipeline's dense-weeks check for a cut). Every number
 * comes from rules.json, built from data/parameters by tools/water_or_stall/build.py; none is written here (K2).
 * The backend engine and this port answer the same fixtures (tools/water_or_stall/fixtures.json): WaterOrStallParityTests
 * and apps/mobile/src/__tests__/water-or-stall.test.ts.
 *
 * Weights are whole hundredths of a kilogram (what the server keeps, stored_kg_decimals), and weekly means are compared as
 * exact fractions, so no rounding of a mean moves an answer. The engine rounds a mean to 16 digits (DECIMAL64); the two can
 * differ only on a change equal to a margin to the 16th digit.
 *
 * Runs as a plain script in the browser (window.WaterOrStall) and as a CommonJS module in tests. Reads nothing but its
 * arguments: no clock, no storage, no network.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WaterOrStall = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAYS_PER_WEEK = 7;
  const MS_PER_DAY = 86400000;
  // Exact by definition (the 1959 international yard and pound agreement), not tunable: ADR-029 §2.
  const KG_PER_LB = 0.45359237;

  // ---- dates: whole days since 1970-01-01, UTC, so no time zone or daylight saving shifts a day ----

  function dayOf(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) throw new Error('Not a date: ' + iso);
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const back = new Date(ms);
    if (back.getUTCFullYear() !== +m[1] || back.getUTCMonth() !== +m[2] - 1 || back.getUTCDate() !== +m[3]) {
      throw new Error('Not a date: ' + iso);
    }
    return Math.round(ms / MS_PER_DAY);
  }

  function isoOf(day) {
    return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
  }

  // ---- parameters ----

  function params(rules, sex) {
    const p = {};
    for (const [key, entry] of Object.entries(rules.parameters)) {
      p[key] = 'value' in entry ? entry.value : entry[sex];
    }
    return p;
  }

  /** Hundredths of a kilogram, half up, as BigDecimal.valueOf(double).setScale(2, HALF_UP) reads a double. */
  function hundredthsHalfUp(value) {
    // Both Java (Double.toString since JDK 19) and JavaScript print the shortest decimal that reads back as the same double.
    const text = String(value);
    if (!/^\d+(\.\d+)?$/.test(text)) throw new Error('Unexpected number ' + text);
    const [whole, fraction = ''] = text.split('.');
    const digits = (fraction + '000').slice(0, 3);
    let hundredths = Number(whole) * 100 + Number(digits.slice(0, 2));
    if (Number(digits[2]) >= 5) hundredths += 1;
    return hundredths;
  }

  /** NoiseMargin.of: the noise on the difference of two weekly means, from their weigh-ins; hundredths of a kg. */
  function noiseMargin(firstWeekWeighIns, lastWeekWeighIns, p) {
    const full = p.min_weighins_per_week;
    const first = Math.min(Math.max(firstWeekWeighIns, 1), full);
    const last = Math.min(Math.max(lastWeekWeighIns, 1), full);
    const factor = Math.sqrt((1 / first + 1 / last) / (2.0 / full));
    return hundredthsHalfUp(p.flat_margin_kg * factor);
  }

  // ---- the weigh-ins ----

  /** Weigh-ins as {day, cg}, sorted, one a day (WeightSeries). */
  function series(weighIns) {
    const sorted = weighIns
      .map((w) => ({ day: dayOf(w.date), cg: toHundredths(w.kg) }))
      .sort((a, b) => a.day - b.day);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].day === sorted[i - 1].day) throw new Error('Two weigh-ins on ' + isoOf(sorted[i].day) + '; keep one per day');
    }
    for (const w of sorted) if (!(w.cg > 0)) throw new Error('A weigh-in must be above 0 kg on ' + isoOf(w.day));
    return sorted;
  }

  function toHundredths(kg) {
    const text = typeof kg === 'number' ? String(kg) : kg;
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!m) throw new Error('A weight is kept to 2 decimals, was ' + kg);
    return Number(m[1]) * 100 + Number(((m[2] || '') + '00').slice(0, 2));
  }

  function between(weights, from, to) {
    return weights.filter((w) => w.day >= from && w.day <= to);
  }

  /** DecisionWindow.weekCounts: weigh-ins in each week, the latest first. */
  function weekCounts(weights, today, weeks) {
    const counts = [];
    for (let week = 0; week < weeks; week++) {
      const end = today - week * DAYS_PER_WEEK;
      counts.push(between(weights, end - (DAYS_PER_WEEK - 1), end).length);
    }
    return counts;
  }

  /** WeeklySpine.windowMeans: the window's weeks, oldest first; a mean is the fraction sum / n, or null without weigh-ins. */
  function windowMeans(weights, today, windowDays) {
    const weeks = [];
    for (let week = windowDays / DAYS_PER_WEEK - 1; week >= 0; week--) {
      const end = today - week * DAYS_PER_WEEK;
      const inWeek = between(weights, end - (DAYS_PER_WEEK - 1), end);
      weeks.push({ ends: end, n: inWeek.length, sum: inWeek.reduce((s, w) => s + w.cg, 0) });
    }
    return weeks;
  }

  // ---- exact comparisons of fractions ----

  /** Sign of (a.sum/a.n − b.sum/b.n) − limit (limit in hundredths), times the given multiple of the left side. */
  function compareStep(from, to, cut, times, limit) {
    // step = (cut ? from − to : to − from); compare times·step with limit, all over from.n·to.n.
    const diff = cut ? from.sum * to.n - to.sum * from.n : to.sum * from.n - from.sum * to.n;
    return Math.sign(times * diff - limit * from.n * to.n);
  }

  function absWithin(a, b, limit) {
    return Math.abs(a.sum * b.n - b.sum * a.n) <= limit * a.n * b.n;
  }

  // ---- DataSufficiency and DecisionWindow ----

  /** DecisionWindow.sufficientWeeks: the smallest window in weeks that can carry a call today, or null. */
  function sufficientWeeks(baseWeeks, planStart, today, weights, p) {
    const most = Math.max(baseWeeks, p.decision_window_max_weeks);
    for (let weeks = baseWeeks; weeks <= most; weeks++) {
      if (today < planStart + weeks * DAYS_PER_WEEK - 1) return null; // a longer window reaches further back than the plan
      const counts = weekCounts(weights, today, weeks);
      if (counts.some((c) => c < p.min_weighins_floor_per_week)) continue;
      const margin = noiseMargin(counts[weeks - 1], counts[0], p);
      // margin ≤ detectable · (weeks − 1), in hundredths; detectable is a kg number with two decimals.
      if (margin <= Math.round(p.detectable_rate_kg_per_week * 100) * (weeks - 1)) return weeks;
    }
    return null;
  }

  /** DataSufficiency.firstGap: the first check that fails today, or null. */
  function firstGap(today, planStart, weights, p) {
    if (weights.length === 0 || today < weights[0].day + p.no_interpretation_days - 1) return 'data_insufficient';
    const window = p.decision_window_days;
    if (today < planStart + window - 1) return 'window_not_full';
    return sufficientWeeks(window / DAYS_PER_WEEK, planStart, today, weights, p) === null ? 'data_insufficient' : null;
  }

  /**
   * DataSufficiency.earliestEnoughDay: the first day from which every check passes, on that day and every later one, if the
   * user weighs in every morning from tomorrow. Found by trying each day, as the engine does.
   */
  function earliestEnoughDay(today, planStart, weights, p) {
    const daysToPlanStart = Math.max(0, planStart - today);
    const horizon = daysToPlanStart + Math.max(p.no_interpretation_days,
      DAYS_PER_WEEK * Math.max(Math.floor(p.decision_window_days / DAYS_PER_WEEK), p.decision_window_max_weeks));
    const lastCg = weights.length === 0 ? 100 : weights[weights.length - 1].cg;
    const growing = weights.slice();
    let lastShort = today;
    for (let ahead = 1; ahead <= horizon; ahead++) {
      const day = today + ahead;
      growing.push({ day, cg: lastCg }); // only the dates matter to these checks
      if (firstGap(day, planStart, growing, p) !== null) lastShort = day;
    }
    if (lastShort === today + horizon) throw new Error('No day within ' + horizon + ' days makes the data sufficient');
    return lastShort + 1;
  }

  function windowDays(today, planStart, weights, p) {
    const base = p.decision_window_days / DAYS_PER_WEEK;
    const weeks = sufficientWeeks(base, planStart, today, weights, p);
    return DAYS_PER_WEEK * (weeks === null ? base : weeks);
  }

  // ---- WeeklySpine ----

  function spineWindow(weights, today, days, p, cut) {
    const weeks = windowMeans(weights, today, days);
    const counts = weekCounts(weights, today, weeks.length);
    const margin = noiseMargin(counts[counts.length - 1], counts[0], p);
    const n = weeks.length;
    const first = weeks[0];
    const latest = weeks[n - 1];
    const towardGoal = (from) => {
      if (compareStep(from, latest, cut, 1, margin) > 0) return 1;
      if (compareStep(from, latest, !cut, 1, margin) > 0) return -1;
      return 0;
    };
    // A step reaches the per-week share of the margin (margin / (n − 1)): (n − 1)·step ≥ margin.
    const reachesPerWeek = (from, to) => compareStep(from, to, cut, n - 1, margin) >= 0;
    const stepSign = (from, to) => compareStep(from, to, cut, 1, 0);
    let flatWeeks = 0;
    for (let week = n - 2; week >= 0 && absWithin(weeks[week], latest, margin); week--) flatWeeks++;
    return {
      weeks, margin, cut,
      towardGoal: towardGoal(first),
      wrongWay: towardGoal(first) < 0 || towardGoal(weeks[n - 2]) < 0,
      movingThisWeek: n >= 3 && reachesPerWeek(weeks[n - 2], latest) && stepSign(weeks[n - 3], weeks[n - 2]) >= 0 && stepSign(first, latest) > 0,
      movedLastWeek: n >= 3 && reachesPerWeek(weeks[n - 3], weeks[n - 2]),
      flatWeeks,
    };
  }

  /** WeeklySpine.steady (K-603): within flat_margin_kg from the first week to the latest, either way. */
  function steady(weeks, p) {
    return absWithin(weeks[0], weeks[weeks.length - 1], Math.round(p.flat_margin_kg * 100));
  }

  // ---- the page's read ----

  /**
   * input: {today, sex: 'male'|'female', phase: 'cut'|'bulk'|'maintain', planStart?, weighIns: [{date, kg}]}, dates
   * YYYY-MM-DD, kg with at most 2 decimals. The plan starts on the first weigh-in unless given.
   *
   * The answer as the engine would give it for a plan that was followed with training holding (the page reads the scale only):
   * verdict 'not_yet' | 'moving' | 'one_flat_week' | 'real_change' | 'holding' | 'moved'; rule, the engine's rule id;
   * nextReview for 'not_yet'; direction 'flat' | 'away' for a real change, 'up' | 'down' for 'moved'; the weeks read.
   */
  function read(rules, input) {
    const p = params(rules, input.sex);
    const weights = series(input.weighIns);
    const today = dayOf(input.today);
    if (weights.length > 0 && weights[weights.length - 1].day > today) throw new Error('A weigh-in after today');
    const planStart = input.planStart ? dayOf(input.planStart) : weights.length > 0 ? weights[0].day : today;
    const cut = input.phase === 'cut';
    const base = { windowDays: windowDays(today, planStart, weights, p) };

    const gap = firstGap(today, planStart, weights, p);
    if (gap !== null) {
      return Object.assign(base, { verdict: 'not_yet', rule: gap, nextReview: isoOf(earliestEnoughDay(today, planStart, weights, p)) });
    }
    const window = spineWindow(weights, today, base.windowDays, p, cut);
    Object.assign(base, { weeks: describeWeeks(window.weeks), marginCg: window.margin });

    if (input.phase === 'maintain') {
      const held = steady(window.weeks, p);
      const first = window.weeks[0];
      const last = window.weeks[window.weeks.length - 1];
      return Object.assign(base, held ? { verdict: 'holding', rule: 'weight_steady', marginCg: Math.round(p.flat_margin_kg * 100) }
        : { verdict: 'moved', rule: 'weight_moved', marginCg: Math.round(p.flat_margin_kg * 100),
          direction: last.sum * first.n > first.sum * last.n ? 'up' : 'down' });
    }

    // Toward the goal over the window, or on a cut the window cannot tell from flat, moving this week (ADR-027 #0). A cut
    // slower than its pace floor is still moving; the app then judges the pace with the plan's own data (K-1205).
    if (window.towardGoal > 0 || (cut && !window.wrongWay && window.movingThisWeek)) {
      return Object.assign(base, { verdict: 'moving', rule: 'toward_goal' });
    }
    // One flat week is not a plateau (G2 K-64); a bulk waits until bulk_stall_weeks without gain (G3 K-10). The waist is
    // not known here, so it is never the reason not to wait.
    const stillEarly = cut ? window.flatWeeks <= p.flat_wait_weeks || window.movedLastWeek : window.flatWeeks < p.bulk_stall_weeks;
    if (!window.wrongWay && stillEarly) return Object.assign(base, { verdict: 'one_flat_week', rule: 'wait_one_more_week' });
    // A cut's step down needs min_weighins_per_week in each of the last two weeks (DecisionPipeline, K-1204).
    if (cut) {
      const counts = weekCounts(weights, today, 2);
      if (counts[0] < p.min_weighins_per_week || counts[1] < p.min_weighins_per_week) {
        return Object.assign(base, { verdict: 'not_yet', rule: 'data_insufficient', nextReview: isoOf(today + DAYS_PER_WEEK) });
      }
    }
    return Object.assign(base, { verdict: 'real_change', rule: cut ? 'stall_window' : 'bulk_stall', direction: window.wrongWay ? 'away' : 'flat' });
  }

  function describeWeeks(weeks) {
    return weeks.map((w) => ({ ends: isoOf(w.ends), weighIns: w.n, meanKg: w.sum / w.n / 100 }));
  }

  // ---- what a person types ----

  /** A typed weight, in kg kept to 2 decimals (stored_kg_decimals: lb is rounded here, once); null if it is not a number. */
  function typedKg(text, unit, storedDecimals) {
    const m = /^(\d+)(?:[.,](\d+))?$/.exec(text.trim());
    if (!m) return null;
    const value = Number(m[1] + '.' + (m[2] || '0'));
    const kg = unit === 'lb' ? value * KG_PER_LB : value;
    const factor = Math.pow(10, storedDecimals);
    return (Math.round(kg * factor * (1 + Number.EPSILON)) / factor).toFixed(storedDecimals);
  }

  /** YYYY-MM-DD or DD.MM.YYYY to YYYY-MM-DD; null otherwise. */
  function typedDate(text) {
    let iso = null;
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    if (m) iso = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text);
    if (m) iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    if (iso === null) return null;
    try {
      dayOf(iso);
      return iso;
    } catch (e) {
      return null;
    }
  }

  /**
   * The weigh-ins in the box: one line a morning from firstDay; an empty line is a morning without one; a line may start
   * with its own date, and the lines after it follow from that date. Of two weights on one day the first is kept (a day's
   * first weigh-in, ADR-053). Returns {weighIns} or {error: {key, line, date}}.
   */
  function parseLines(text, firstDay, unit, today, storedDecimals) {
    const lines = text.replace(/\r/g, '').split('\n');
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();
    const todayDay = dayOf(today);
    let day = firstDay ? dayOf(firstDay) : null;
    let previous = null;
    const seen = new Set();
    const weighIns = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      const number = i + 1;
      if (line === '') {
        if (day !== null) day += 1;
        continue;
      }
      const parts = line.split(/[\s;\t]+|,\s+/).filter((part) => part !== '');
      let weightText = parts[0];
      if (parts.length >= 2) {
        const date = typedDate(parts[0]);
        if (date === null || parts.length > 3 || (parts.length === 3 && !/^(kg|lbs?)$/i.test(parts[2]))) return { error: { key: 'line', line: number } };
        day = dayOf(date);
        weightText = parts[1];
      } else if (/^(kg|lbs?)$/i.test(parts[0])) {
        return { error: { key: 'line', line: number } };
      }
      if (day === null) return { error: { key: 'firstDay', line: number } };
      const kg = typedKg(weightText.replace(/(kg|lbs?)$/i, ''), unit, storedDecimals);
      if (kg === null) return { error: { key: 'line', line: number } };
      if (Number(kg) <= 0) return { error: { key: 'weight', line: number } };
      if (day > todayDay) return { error: { key: 'future', line: number, date: isoOf(day) } };
      if (previous !== null && day < previous) return { error: { key: 'order', line: number, date: isoOf(day) } };
      if (!seen.has(day)) {
        seen.add(day);
        weighIns.push({ date: isoOf(day), kg });
      }
      previous = day;
      day += 1;
    }
    if (weighIns.length === 0) return { error: { key: 'none' } };
    return { weighIns };
  }

  return { read, parseLines, typedKg, typedDate, noiseMargin: (a, b, rules) => noiseMargin(a, b, params(rules, 'male')) / 100,
    dayOf, isoOf, KG_PER_LB };
});
