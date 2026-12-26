'use strict';
// The WasteLens rule. Heat a tray as soon as it is almost certain to be needed. Keep the others cold.
// Each class that eats changes the odds. A tray still in doubt waits until the last safe minute,
// and goes in if it will probably feed someone.
const Live = (() => {
  // Chosen on one Finnish school and half of the Nantes canteens. The other half is only for marking.
  const RULE = Object.freeze({
    recent: 8, // earlier lunches to learn from, same weekday when possible
    least: 5, // with fewer lunches than this, heat everything as usual. The same number is needed to look at one weekday only
    lately: 3, // the last lunches on any weekday count too: illness, sun and school trips last for days
    twice: 2, // each of those counts as much as two lunches on the same weekday
    near: 12, // but only if it was at most this many days ago
    odds: .3, // and never as more than this far from the usual number
    strange: .5, // a lunch with less than this share of the usual people was a strike or a trip, not a quiet day
    order: .05, // ignore a change in the meals ordered up to this size
    spread: .09, // how far today may drift from a recent lunch
    odd: .1, // share of lunches that look like nothing recent: a trip, a virus, a match
    vary: .12, // how much a class differs from its usual size on the day
    watch: .4, // on a day when even the last tray is more likely than this to be needed, heat everything and leave the cook alone
    care: 20, // rather heat this many meals for nothing than send one person away
    certain: .85, // heat a tray without waiting once it is this likely to be needed
    pair: 3, // three or more at a time, so that the cook is not called for every single tray
    sure: .9, // plan for a fairly busy lunch when working out when food runs out
    slack: .25, // plan for every tray to take this much longer than it should
    answer: 2, // plan for the cook to need these minutes to answer a call
    spare: 3, // and keep these minutes in hand, unless the kitchen asks for more
    batch: 6, // trays due within these minutes of each other go in together
    told: .07, // how far the school's own count of the morning may be off
    doubt: .05, // and how likely it is that the count is simply wrong
    lost: .03, // share of the meals served that nobody taps, until a kitchen's own leftovers show how many it is there
    quiet: .02, // below this chance of needing more, stop
    ahead: 1.5, // the paper card looks this many groups ahead
    most: .4
  }); // never hold back more than this share of the meals
  const REACH = 1.5; // the line is never this many times as long as usual
  const day = d => new Date(d + 'T12:00:00Z').getUTCDay();
  const middle = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const normal = rows => {
    const least = RULE.strange * middle(rows.slice(-RULE.recent).map(r => r.n));
    return rows.filter(r => r.n >= least).slice(-RULE.recent);
  };

  function recent(log, date) {
    const prior = log.filter(r => r.date < date).sort((a, b) => a.date < b.date ? -1 : 1);
    if (prior.length < RULE.least)
      return [];
    const same = prior.filter(r => day(r.date) === day(date));
    return normal(same.length >= RULE.least ? same : prior);
  }

  // How far the last lunches were from what was expected of them: -.1 is a tenth quieter. off: that number for one lunch.
  const off = (n, usual) => Math.max(-RULE.odds, Math.min(RULE.odds, n / middle(usual) - 1));
  function lately(log, date) {
    const from = Date.parse(date) - RULE.near * 864e5;
    return log.filter(r => r.date < date && Date.parse(r.date) >= from).sort((a, b) => a.date < b.date ? -1 : 1).slice(-RULE.lately)
      .map(r => [r, recent(log, r.date)]).filter(([, past]) => past.length).map(([r, past]) => off(r.n, expect(past, r.meals)));
  }

  // How many to expect after each of those lunches. More meals ordered than on that day means more people are coming, so its count
  // grows with the order. Never the other way round. Where nobody wrote the old order down, it was at most a fifth above the busiest day.
  // days: how far off the last lunches were. After quiet days today is often quiet too, but a normal day is always possible. So they do
  // not move the forecast. They are added to it, as lunches like the last ones.
  function expect(rows, meals, days = []) {
    const top = 1.2 * Math.max(0, ...rows.map(r => r.n));
    const counts = rows.map(r => Math.round(r.n * Math.max(1, (meals || 0) / (r.meals || top) / (1 + RULE.order))));
    const more = rows.length ? days.map(x => Math.round(middle(counts) * (1 + x))) : [];
    return [...counts, ...Array(RULE.twice).fill(more).flat()];
  }
  const forecast = (log, date, meals) => expect(recent(log, date), meals, lately(log, date));

  // How likely each final count is before anyone arrives. here: share of the school that is in today.
  // told: how many people the school expects, if somebody counted this morning. It already knows who is away.
  function prior(counts, here = 1, told = 0) {
    const c = counts.map(x => x * here);
    const mid = c.reduce((a, b) => a + b, 0) / c.length;
    const width = Math.max(4, mid * RULE.spread);
    const step = Math.max(1, Math.round(mid / 100));
    const lo = Math.floor(Math.max(0, Math.min(mid * .3, Math.min(...c) - 3 * width, told ? told * .8 : Infinity)));
    const hi = Math.ceil(Math.max(Math.max(...c) + 3 * width, told * 1.2));
    const size = Math.floor((hi - lo) / step) + 1;
    const n = new Float64Array(size);
    const w = new Float64Array(size);
    const flat = RULE.odd * c.length * width * 2.5066 / (hi - lo + 1);
    for (let i = 0; i < size; i++) {
      n[i] = lo + i * step;
      let v = flat;
      for (const x of c) {
        const z = (n[i] - x) / width;
        v += (1 - RULE.odd) * Math.exp(-.5 * z * z);
      }
      const z = told ? (n[i] - told) / (told * RULE.told) : 0;
      w[i] = told ? v * (RULE.doubt + Math.exp(-.5 * z * z)) : v;
    }
    return { n, w };
  }

  // Update that with the line so far. seen: people served. share: part of today's crowd that has been through.
  function look(p, { seen = 0, share = 0, groups = 1, vary = RULE.vary } = {}) {
    const w = new Float64Array(p.n.length);
    let total = 0;
    for (let i = 0; i < w.length; i++) {
      const n = p.n[i];
      if (n < seen)
        continue;
      let v = p.w[i];
      if (share > 0) {
        const s = n * share * (1 - share) * (1 + n / groups * vary * vary) + 2, d = seen - n * share;
        v *= Math.exp(-.5 * d * d / s) / Math.sqrt(s);
      }
      w[i] = v;
      total += v;
    }
    // More people than any count we planned for: everyone still to come follows the pace so far.
    if (!(total > 0)) {
      const n = Math.max(seen, share > 0 ? Math.round(seen / share) : seen);
      return { n: Float64Array.of(n), w: Float64Array.of(1), low: n, likely: n, high: n, busy: n };
    }
    const q = [.1, .5, .9, RULE.sure], out = [];
    let sum = 0, j = 0;
    for (let i = 0; i < w.length; i++) {
      w[i] /= total;
      sum += w[i];
      while (j < 4 && sum >= q[j] - 1e-12)
        out[j++] = p.n[i];
    }
    while (j < 4)
      out[j++] = p.n[p.n.length - 1];
    return { n: p.n, w, low: out[0], likely: out[1], high: out[2], busy: out[3] };
  }

  // The chance that more than x people eat.
  const chance = (v, x) => {
    let q = 0;
    for (let i = 0; i < v.n.length; i++)
      if (v.n[i] > x)
        q += v.w[i];
    return q;
  };

  // Cold trays worth heating: the people each will probably feed, times care, against the meals it will probably waste.
  function wanted(v, supply, tray, most) {
    let k = 0;
    for (; k < most; k++) {
      const base = supply + k * tray;
      let g = 0;
      for (let i = 0; i < v.n.length; i++) {
        const eat = Math.max(0, Math.min(tray, v.n[i] - base));
        g += v.w[i] * (RULE.care * eat - (tray - eat));
      }
      if (g <= 0)
        break;
    }
    return k;
  }
  const slow = k => k.cook * (1 + RULE.slack) + RULE.answer;
  const spare = k => k.spare ?? RULE.spare;
  const loads = (k, from) => Math.max(0, Math.floor((k.close - spare(k) - from) / slow(k) + 1e-9));
  // If nobody can watch the line, because the phone broke or was forgotten, all cold trays go in at one minute that the cook wrote down
  // before lunch. It leaves time for every load, and it is early enough for the busiest of the recent lunches.
  function alone(k, cold, counts) {
    if (!cold || !counts.length)
      return null;
    const first = k.meals - cold * k.tray;
    const most = Math.max(...counts);
    const end = k.close - spare(k) - Math.ceil(cold / k.oven) * slow(k);
    const out = most > first ? k.open + (k.close - k.open) * first / most : Infinity; // when the hot food runs out
    return Math.max(k.open, Math.floor(Math.min(end, out - slow(k) - spare(k))));
  }

  // Most days the order fits, and holding trays back could save a few meals at most. Then nothing is held back, and nobody has to watch
  // the line. A kitchen that watches it every day passes watch = 1.
  function plan(k, counts, here = 1, watch = RULE.watch) {
    if (!counts.length)
      return { first: k.meals, cold: 0, why: 'new' };
    const v = look(prior(counts, here, k.told));
    const slots = loads(k, k.open);
    const most = Math.min(slots * k.oven, Math.floor(k.meals * RULE.most / k.tray));
    let cold = 0;
    if (chance(v, k.meals - k.tray) < watch)
      while (cold < most && chance(v, k.meals - (cold + 1) * k.tray) < RULE.certain)
        cold++;
    // tight: more people may come than there are meals. Heating cannot help then.
    return { first: k.meals - cold * k.tray, cold, tight: chance(v, k.meals) >= .5, why: cold ? 'line' : !slots ? 'slow' : !most ? 'big' : 'sure' };
  }

  // Each cold tray has its own last safe minute. s: now, seen, share (part that has eaten), cooked (trays in the oven included),
  // cold trays left, ready (finish times of the trays in the oven)
  function call(k, v, s, next = 1) {
    const oven = s.ready.filter(t => t > s.now).sort((a, b) => a - b);
    const free = oven.length < k.oven ? s.now : oven[oven.length - k.oven];
    const need = chance(v, s.cooked);
    const base = { need, want: 0, n: 0, by: null, out: null, low: v.low, high: v.high, cooked: s.cooked };
    if (!s.cold)
      return { ...base, say: 'none' };
    const fits = Math.floor((k.close - 1 - free) / k.cook) * k.oven;
    if (fits <= 0)
      return { ...base, say: 'late' };
    if (need < RULE.quiet)
      return { ...base, say: 'stop' };
    // On a busy day, the minute when the food runs out if j more trays are heated.
    const out = j => {
      const have = s.cooked + j * k.tray;
      return v.busy > have && s.share < 1
        ? s.now + (k.close - s.now) * Math.max(0, have - s.seen) / (v.busy - s.seen)
        : null;
    };
    const want = wanted(v, s.cooked, k.tray, Math.min(s.cold, fits)), end = k.close - spare(k);
    if (!want)
      return { ...base, say: 'wait', out: out(0) };
    const by = j => {
      const o = out(j);
      return Math.min(end - Math.ceil((want - j + oven.length) / k.oven) * slow(k), o == null ? Infinity : o - slow(k) - spare(k));
    };
    let n = 0, e = 0;
    const most = k.oven - oven.length;
    if (by(0) < s.now + next)
      while (n < want && n < most && by(n) < s.now + next + RULE.batch)
        n++;
    // Almost certain to be needed: waiting would save nothing, and an oven that stops later can no longer spoil it.
    while (e < want && e < most && chance(v, s.cooked + e * k.tray) >= RULE.certain)
      e++;
    if (e > n && (e >= Math.min(RULE.pair, want) || e === most))
      n = e;
    const o = out(0);
    const empty = o != null && o - slow(k) - spare(k) <= end - Math.ceil((want + oven.length) / k.oven) * slow(k);
    return {
      ...base,
      say: n ? 'start' : 'wait',
      want,
      n,
      due: by(0) < s.now + next,
      by: Math.max(by(0), free),
      out: o,
      empty,
    };
  }

  // What the cook is asked to do now. A call stays up until it is answered. Only two things take it away:
  // it is too late for a tray to be ready, or the line has shown that no more food is needed.
  // up: the call already on the screen, {n, t}, or null. The answer adds n, the trays to put in now.
  function ask(k, v, s, up) {
    const c = call(k, v, s), room = Math.min(s.cold, k.oven - s.ready.filter(t => t > s.now).length);
    if (up && room > 0 && c.say !== 'late' && c.say !== 'stop')
      return {
        ...c,
        say: 'start',
        want: Math.max(c.want, up.n),
        n: Math.min(Math.max(up.n, c.n), room),
        since: up.t,
      };
    return c.n ? { ...c, since: s.now } : c;
  }

  // classes: {size, state:'todo'|'done'|'away', n: people counted, or null when a class ate and nobody counted}
  // share: part of today's crowd that was counted. through: part that has eaten, counted or not.
  // A class that should have been by now, but was not tapped, counts as eaten and not counted. late: which ones.
  function progress(classes, k, now) {
    const late = [];
    let come = 0, been = 0;
    for (const c of classes)
      if (c.state !== 'away') {
        come++;
        if (c.state === 'done')
          been++;
      }
    if (k) {
      const due = Math.floor(come * Math.min(1, Math.max(0, (now - k.open) / Math.max(1, k.close - k.open - 4)))) - 1;
      for (let i = 0; i < classes.length && been + late.length < due; i++)
        if (classes[i].state === 'todo')
          late.push(i);
    }
    let all = 0, here = 0, through = 0, known = 0, seen = 0;
    classes.forEach((c, i) => {
      all += c.size;
      if (c.state === 'away')
        return;
      here += c.size;
      if (c.state === 'done' || late.includes(i))
        through += c.size;
      if (c.state === 'done' && c.n != null) {
        known += c.size;
        seen += c.n;
      }
    });
    const part = x => here ? Math.min(1, x / here) : 1;
    return {
      seen,
      groups: Math.max(1, come),
      here: all ? here / all : 1,
      share: part(known),
      through: part(through),
      late,
    };
  }

  // One look at the lunch. My kitchen, the replay and the test on real canteens all decide with this.
  // s: now, cooked, cold, ready. up: the call already on the screen, or null. k.lost: meals served for each one tapped, less one.
  // k.vary: how much the groups of this kitchen swing, where that is known.
  let last = {};
  function now(k, counts, classes, s, up) {
    const q = progress(classes, k, s.now);
    const p = { ...q, seen: q.seen * (1 + (k.lost || 0)), vary: k.vary };
    const key = counts.join() + '|' + p.here + '|' + (k.told || 0);
    if (last.key !== key)
      last = { key, prior: prior(counts, p.here, k.told) };
    const view = look(last.prior, p);
    const gone = p.seen + (p.through - p.share) * view.likely; // counted, and a fair share of today's likely total for the rest
    return { p, view, call: ask(k, view, { ...s, seen: gone, share: p.through }, up) };
  }

  // The same rule on paper, for a kitchen without a phone. For every group and every cold tray: how many people may have eaten by then
  // before that tray has to go in. It is worked out before lunch, as if the groups came evenly, and looks a little further ahead than the
  // next group, because nobody can see the clock on paper. cold: the trays kept cold, if the cook changed the plan.
  // A limit is a number of people, null when it is too late for that tray, or Infinity when no line could be that long yet.
  function card(k, counts, classes, cold, margin = RULE.ahead) {
    const here = classes.filter(c => c.state !== 'away');
    const all = classes.reduce((a, c) => a + c.size, 0);
    const sum = here.reduce((a, c) => a + c.size, 0);
    const p = counts.length ? plan(k, counts, all ? sum / all : 1) : { first: k.meals, cold: 0 };
    if (cold != null) {
      p.cold = cold;
      p.first = k.meals - cold * k.tray;
    }
    if (!p.cold || !counts.length || !sum)
      return { ...p, rows: [] };
    const before = prior(counts, sum / all, k.told), gap = (k.close - k.open - 4) / here.length;
    // On paper nobody can decide before the first group has eaten. A tray that will probably be needed, and cannot wait that long,
    // goes in when the doors open.
    const early = j => ({ now: k.open, seen: 0, share: 0, cooked: p.first + j * k.tray, cold: p.cold - j, ready: [] });
    let start = 0;
    while (start < p.cold && call(k, look(before), early(start), gap * margin).n > 0)
      start++;
    const usual = look(before).likely;
    let been = 0;
    const rows = here.map((c, i) => {
      been += c.size;
      const now = k.open + (i + 1) * gap, share = been / sum, limits = [];
      for (let j = 0; j < p.cold; j++) {
        const goes = n => {
          const seen = n * (1 + (k.lost || 0));
          const v = look(before, { seen, share, groups: here.length, vary: k.vary });
          return call(k, v, {
            now,
            seen,
            share,
            cooked: p.first + j * k.tray,
            cold: p.cold - j,
            ready: [],
          }, gap * margin).n > 0;
        };
        let low = 0, high = 2 * k.meals;
        if (!goes(high)) {
          limits.push(null);
          continue;
        }
        while (low < high) {
          const m = (low + high) >> 1;
          if (goes(m))
            high = m;
          else
            low = m + 1;
        }
        limits.push(low - 1);
      }
      return { name: c.name, size: c.size, limits, most: REACH * share * usual };
    });
    // People who have eaten stay counted, so a tray that would go in one group later may as well go in now. Then no column ever falls.
    for (let j = 0; j < p.cold; j++) {
      let next = Infinity;
      for (let i = rows.length - 1; i >= 0; i--)
        if (rows[i].limits[j] != null) {
          next = Math.min(next, rows[i].limits[j]);
          rows[i].limits[j] = next > rows[i].most ? Infinity : next;
        }
    }
    return { ...p, start, rows };
  }
  return {
    RULE,
    middle,
    normal,
    recent,
    off,
    lately,
    expect,
    forecast,
    prior,
    look,
    chance,
    wanted,
    alone,
    plan,
    call,
    ask,
    progress,
    now,
    card,
  };
})();
if (typeof module !== 'undefined')
  module.exports = Live;
