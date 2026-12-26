'use strict';
// Replays every real lunch with the shipped rule. Runs in Node and in the browser.
const TL = typeof module !== 'undefined' ? require('./live.js') : Live;
const TN = typeof module !== 'undefined' ? require('./line.js') : Line;
const Trial = (() => {
  const START = Date.UTC(2011, 0, 1);
  const iso = n => new Date(START + n * 864e5).toISOString().slice(0, 10);
  const weekday = n => new Date(START + n * 864e5).getUTCDay();
  const middle = TL.middle;
  // The main test. Classes come in rushes and lulls, and the cook takes 2 minutes to answer a call.
  const KITCHEN = { tray: 10, cook: 15, oven: 6, minutes: 75 };
  const USUAL = { rush: .5, answer: 2, slow: 0, told: 'before', count: 'all' };
  // Some schools appear under two names, "BOCCAGE" and later "BOCCAGE E". If one of them is in the first half, the whole school is.
  const school = n => n.split('|')[0].replace(/ [EM]\.?$| \(.*\)$/, '').replace('GEORGE SAND', 'GEORGES SAND');
  // On 21 dates almost every canteen "ate" exactly what it had ordered: the lockdown of March 2020, a day in 2018, and every day after
  // the city made this file on 25 April 2022. Those rows repeat the order. Nobody was counted, so they are left out.
  function copied(data) {
    const day = {}, out = new Set();
    for (const name in data.canteens) {
      const a = data.canteens[name];
      let d = 0;
      for (let i = 0; i < a.length; i += 3) {
        d += a[i];
        const x = day[d] ??= [0, 0];
        x[0]++;
        if (a[i + 1] === a[i + 2])
          x[1]++;
      }
    }
    for (const d in day)
      if (day[d][0] >= 10 && day[d][1] > .9 * day[d][0])
        out.add(+d);
    return out;
  }

  // half: 'seen' canteens helped choose the settings, 'new' ones never did.
  function lunches(data) {
    const out = [];
    const city = {};
    const skip = copied(data);
    const seen = new Set(Object.keys(data.canteens).filter(n => TN.hash(n) % 2 === 0).map(school));
    for (const name in data.canteens) {
      const a = data.canteens[name], half = seen.has(school(name)) ? 'seen' : 'new', days = {}, all = [];
      let d = 0;
      for (let i = 0; i < a.length; i += 3) {
        d += a[i];
        if (skip.has(d))
          continue;
        const w = weekday(d), same = days[w] ??= [], meals = a[i + 1], n = a[i + 2];
        const row = { n, meals, d, off: null };
        if (all.length >= TL.RULE.least) {
          const rows = same.length >= TL.RULE.least ? same : all, past = TL.normal(rows);
          row.off = TL.off(n, TL.expect(past, meals));
          out.push({
            name,
            half,
            d,
            date: iso(d),
            meals,
            n,
            past,
            all,
            upto: all.length,
            lately: all.slice(-TL.RULE.lately).filter(r => r.off != null && d - r.d <= TL.RULE.near).map(r => r.off),
            usual: middle(past.map(r => r.n)),
          });
        }
        if (same.length >= 3) {
          const c = city[d] ??= [0, 0];
          c[0] += n;
          c[1] += middle(same.slice(-8).map(r => r.n));
        }
        same.push(row);
        all.push(row);
      }
    }
    // Strikes and closures across the whole city are announced ahead, so kitchens already plan for them.
    for (const x of out) {
      const c = city[x.d];
      x.strike = !!c && c[0] < .7 * c[1];
      x.year = +x.date.slice(0, 4) - (+x.date.slice(5, 7) < 8 ? 1 : 0);
      x.covid = x.date > '2020-03-15';
    }
    return out;
  }
  // The lunches of the test: the canteens kept apart, up to the day when Covid closed the schools. After that far more children stayed
  // home, which would make any way of holding food back look better than it is.
  const test = data => lunches(data).filter(x => x.half === 'new' && !x.strike && !x.covid);

  function sizes(x, o = {}) {
    const base = TN.school(x.name, x.usual), r = TN.rng(TN.hash(x.name) + 1);
    // o.last: the last class is this many times its usual size today.
    const today = o.last ? base.map((b, i) => i === base.length - 1 ? b * o.last : b) : base;
    // On every second day whole classes are away. o.present: never, so only the classes themselves get smaller.
    const away = !o.present && TN.hash(x.date + x.name) % 2 === 1;
    return {
      shares: o.unknown ? null : base.map(b => b * (1 + .05 * TN.gauss(r))),
      sizes: TN.classes(today, x.n, x.usual, TN.hash(x.name + x.date), away, o.noise),
    };
  }
  const hours = (x, kitchen) => ({
    meals: x.meals,
    tray: kitchen.tray,
    cook: kitchen.cook,
    oven: kitchen.oven,
    spare: kitchen.spare,
    open: 720,
    close: 720 + kitchen.minutes,
  });
  const start = (x, rule, kitchen = KITCHEN, o = {}, line = sizes(x, o)) => TN.lunch(hours(x, kitchen), TL.expect(x.past, x.meals, x.lately), line.sizes, {
    ...USUAL,
    ...o,
    rule,
    shares: line.shares,
    seed: TN.hash(x.date + x.name),
  });
  const one = (...a) => start(...a).run();
  const blank = () => ({
    lunches: 0,
    meals: 0,
    eaten: 0,
    all: { left: 0, short: 0 },
    low: { left: 0, short: 0 },
    eye: { left: 0, short: 0 },
    live: { left: 0, short: 0, days: 0, cold: 0, calls: 0, held: 0, waits: 0, waitMin: 0, kept: 0, rings: 0 },
    best: { left: 0, short: 0 },
    recount: { left: 0, short: 0, days: 0 },
    careful: { left: 0, short: 0, days: 0 },
    every: { left: 0, short: 0, days: 0 },
    few: { left: 0, short: 0, days: 0 },
    card: { left: 0, short: 0, days: 0 },
    once: { left: 0, short: 0 },
    back: { left: 0, short: 0 },
    count: { left: 0, short: 0 },
    counted: { left: 0, short: 0 },
  });

  function add(t, x, kitchen, o, rules = ['low', 'eye', 'back', 'once', 'live', 'every', 'recount', 'few', 'careful', 'card', 'best']) {
    // No bookings: cook for the busiest recent lunch.
    if (o.order === 'busiest')
      x = { ...x, meals: Math.max(...x.past.map(r => r.n)), past: x.past.map(r => ({ n: r.n })) };
    const line = sizes(x, o);
    t.lunches++;
    t.meals += x.meals;
    t.eaten += x.n;
    t.all.left += Math.max(0, x.meals - x.n);
    t.all.short += Math.max(0, x.n - x.meals);
    for (const rule of rules) {
      const r = one(x, rule, kitchen, o, line), q = t[rule];
      q.left += r.left;
      q.short += r.short;
      if ('days' in q)
        q.days += r.cold + r.calls ? 1 : 0; // trays were held back, so somebody has to count
      if (rule === 'live') {
        q.cold += r.cold;
        q.calls += r.calls;
        q.held += r.cold + r.calls;
        q.waits += r.waits;
        q.waitMin += r.waitMin;
        q.kept += r.cold ? 1 : 0;
        q.rings += r.rings;
      }
    }
    return t;
  }

  // The same day with other made-up classes and minutes: in how many of them did the food run out?
  function others(x, times, rules = ['low', 'eye', 'live']) {
    const base = TN.school(x.name, x.usual), out = { times };
    for (const r of rules)
      out[r] = 0;
    for (let i = 1; i <= times; i++) {
      const classes = TN.classes(base, x.n, x.usual, i, TN.hash(x.date + x.name) % 2 === 1);
      for (const rule of rules) {
        const o = { ...USUAL, rule, shares: base, seed: i * 7 + 3 };
        out[rule] += TN.lunch(hours(x, KITCHEN), TL.expect(x.past, x.meals, x.lately), classes, o).run().short > 0;
      }
    }
    return out;
  }

  // One lunch as fourteen numbers for the first page: trays held back, then meals left over and people without one for each way of cooking
  // (after the first way, WasteLens, also the trays that stayed cold).
  function brief(x) {
    const line = sizes(x);
    const s = start(x, 'live', KITCHEN, {}, line);
    const held = s.held;
    const w = s.run();
    const a = one(x, 'all', KITCHEN, {}, line);
    const l = one(x, 'low', KITCHEN, {}, line);
    const p = one(x, 'recount', KITCHEN, {}, line);
    const c = one(x, 'card', KITCHEN, {}, line);
    const e = one(x, 'eye', KITCHEN, {}, line);
    return [held, w.left, w.short, w.cold, a.left, a.short, l.left, l.short, p.left, p.short, c.left, c.short, e.left, e.short];
  }

  return { KITCHEN, USUAL, copied, lunches, test, sizes, hours, start, one, others, brief, blank, add, iso };
})();
if (typeof module !== 'undefined')
  module.exports = Trial;
