'use strict';
// My kitchen without the screen: turns the settings, past lunches and today's taps into the next instruction.
const KL = typeof module !== 'undefined' ? require('./live.js') : Live;
const Kitchen = (() => {
  const AGAIN = 3; // minutes after "Not now" before WasteLens asks again
  const FORGOT = 5; // minutes after a tray was due before it counts as out, even if nobody tapped
  const SLACK = 2; // minutes that a load may be late and still count as on time
  const SHY = .3; // how much the groups may differ from the typed sizes, until lunches have been counted
  // Today's kitchen. The doors may open late, and the last group may be moved.
  const hours = (set, day) => ({
    meals: day.meals,
    tray: set.tray,
    cook: set.cook,
    oven: set.oven,
    spare: set.spare,
    open: day.open ?? set.open,
    close: day.close ?? set.close,
    vary: set.swing ?? SHY,
  });

  // How many may come, after the past lunches. It is worked out once for each day, because the screen asks for it every second.
  // A lunch with groups away is planned from as if everybody had been there, so that it does not lower the plan for a full day.
  const full = log => log.map(r => r.here ? { ...r, n: Math.round(r.n / r.here) } : r);
  const known = new WeakMap();
  function counts(log, day) {
    const key = [log.length, day.date, day.meals].join();
    if (known.get(log)?.key !== key)
      known.set(log, { key, counts: KL.forecast(full(log), day.date, day.meals) });
    return known.get(log).counts;
  }

  // day.expect: how many people the school expects today, if somebody counted this morning. When its counts are usually too high or too
  // low, that is put right.
  function expected(log, day) {
    if (!day.expect)
      return undefined;
    const r = log.filter(x => x.expect > 0 && x.n > 0).slice(-KL.RULE.recent).map(x => x.n / x.expect);
    return Math.round(day.expect * (r.length < ENOUGH ? 1 : Math.max(.7, Math.min(1.3, KL.middle(r)))));
  }

  const plan = (set, log, day) => {
    const p = KL.progress(progress(set, day.events));
    const past = KL.recent(log, day.date);
    const k = { ...hours(set, day), told: expected(log, day) };
    // set.daily: the cook wants to count at every lunch, not only when it looks quiet.
    const r = KL.plan(k, counts(log, day), p.here, set.daily ? 1 : undefined);
    // When the first load must go in, so that every tray heated before lunch is hot when the doors open.
    // hotBy: trays that can be hot by a minute if the first load goes in at another one.
    return {
      past,
      lately: KL.lately(full(log), day.date),
      here: p.here,
      ...r,
      start: trays => k.open - Math.ceil(trays / k.oven) * k.cook,
      hotBy: (from, to) => Math.max(0, Math.floor((to - from) / k.cook + 1e-9)) * k.oven,
    };
  };

  // The trays for the start go in load after load. asked: the loads that should be in by now. put: those that somebody confirmed; the
  // last of them went in at day.loadedAt. Somebody who comes too late (behind) starts from that minute, and after a late load the next
  // ones are late too. can: the trays that can still be hot when the doors open. baking: those that are in the oven now.
  function firstLoads(set, log, day, now) {
    const p = plan(set, log, day);
    const hot = Math.ceil(day.meals / set.tray) - day.cold;
    const count = Math.ceil(hot / set.oven);
    const start = p.start(hot);
    const behind = (day.since ?? 0) > start;
    const put = Math.min(day.loaded ?? 0, count);
    const trays = loads => Math.min(hot, loads * set.oven);
    const next = Math.max((behind ? day.since : start) + put * set.cook, put ? (day.loadedAt ?? 0) + set.cook : 0);
    const asked = Math.min(count, put + Math.max(0, Math.floor((now - next) / set.cook + 1e-9) + 1));
    const ready = put ? (day.loadedAt ?? 0) + set.cook : 0; // when the last load is hot
    const more = Math.max(0, p.hotBy(Math.max(now, next), set.open + SLACK));
    return {
      hot,
      count,
      start,
      behind,
      put,
      asked,
      trays: trays(asked) - trays(put),
      next,
      ready,
      done: trays(put),
      baking: put && ready > now ? trays(put) - trays(put - 1) : 0,
      can: Math.min(hot, trays(ready > set.open + SLACK ? put - 1 : put) + more),
    };
  }

  // The minute for all cold trays if the phone stops. day.cold: the trays held back.
  const alone = (set, log, day) => KL.alone(hours(set, day), day.cold, counts(log, day));
  // Meals served that nobody tapped, for each one tapped: second helpings, dropped plates, missed children. Learned from the last lunches
  // at which every group was counted and somebody also counted the hot meals left over. null: not known yet.
  const ENOUGH = 3;
  function learned(log) {
    const r = log.filter(x => x.tapped > 0).sort((a, b) => a.date < b.date ? -1 : 1).slice(-KL.RULE.recent);
    if (r.length < ENOUGH)
      return null;
    return Math.min(.15, r.reduce((a, x) => a + Math.max(0, x.missed), 0) / r.reduce((a, x) => a + x.tapped, 0));
  }

  // The share of the usual people who are here, or undefined when no group is away.
  function present(set, events) {
    const g = progress(set, events), all = g.reduce((a, x) => a + x.size, 0);
    const here = g.reduce((a, x) => a + (x.state === 'away' ? 0 : x.size), 0) / all;
    return here > 0 && here < 1 ? Math.round(here * 1000) / 1000 : undefined;
  }

  // n is null when a group ate and nobody counted.
  function progress(set, events) {
    const g = set.groups.map(x => ({ name: x.name, size: x.size, state: 'todo', n: 0 }));
    for (const e of events) {
      if (e.k === 'ate')
        Object.assign(g[e.i], { state: 'done', n: e.n });
      if (e.k === 'away')
        Object.assign(g[e.i], { state: 'away', n: 0 });
      if (e.k === 'back')
        Object.assign(g[e.i], { state: 'todo', n: 0 });
    }
    return g;
  }

  // day: {date, meals, open, cold: trays held back when the doors opened, events}. now: minutes since midnight.
  function model(set, log, day, now) {
    const k = { ...hours(set, day), lost: learned(log) ?? KL.RULE.lost, told: expected(log, day) };
    const groups = progress(set, day.events);
    const loads = [];
    let up = null, no = null;
    for (const e of day.events) {
      if (e.k === 'in')
        for (let i = 0; i < e.n; i++)
          loads.push({ from: e.t, out: null });
      if (e.k === 'out' && loads[e.i])
        loads[e.i].out = e.t;
      if (e.k === 'call')
        up = { n: e.n, t: e.t };
      if (e.k === 'in' || e.k === 'no' || e.k === 'gone')
        up = null;
      if (e.k === 'no')
        no = e.t;
      else if (e.k === 'ate' || e.k === 'in' || e.k === 'away')
        no = null;
    }
    // A tray that took longer than planned teaches the rest of today's calls, up to twice as long. But a tray that was tapped more than
    // a few minutes late may only have been forgotten. It counts in full after somebody has said that the oven is slow (day.slow).
    const times = loads.filter(l => l.out != null).map(l => Math.floor(l.out - l.from));
    const took = Math.max(0, ...times), late = k.cook + FORGOT;
    const doubt = took > late && day.slow == null;
    const learnt = day.slow ? took : Math.max(0, ...times.map(t => t <= late ? t : doubt ? late : 0));
    k.cook = Math.max(k.cook, Math.min(2 * k.cook, learnt));
    const isOut = l => l.out != null || now >= l.from + k.cook + FORGOT;
    const oven = loads.filter(l => !isOut(l));
    const cold = day.cold - loads.length;
    const cooked = k.meals - cold * k.tray;
    const past = counts(log, day);
    const out = {
      k,
      took,
      doubt,
      groups,
      loads: loads.map(l => ({ ...l, isOut: isOut(l), due: l.from + k.cook })),
      oven,
      cold,
      cooked,
      ready: cooked - oven.length * k.tray,
      counts: past,
      up,
      room: cold > 0 && oven.length < k.oven && now + k.cook <= k.close - 1,
    };
    // After "Not now" WasteLens is quiet for a few minutes.
    const calm = c => no != null && now < no + AGAIN && c.n && !up ? { ...c, say: 'wait', n: 0, no: true } : c;
    if (!past.length) {
      // A new kitchen keeps nothing cold on purpose. If trays are cold all the same, it started late, and they all go in.
      const n = out.room ? Math.min(cold, k.oven - oven.length) : 0;
      const p = KL.progress(groups, k, now);
      const ate = groups.reduce((a, g) => a + (g.state === 'done' ? g.n ?? g.size : 0), 0);
      return {
        ...out,
        late: p.late,
        here: p.here,
        ate,
        stock: Math.max(0, out.ready - ate),
        view: null,
        call: calm({ say: n ? 'start' : !cold ? 'none' : now + k.cook > k.close - 1 ? 'late' : 'wait', want: cold, n }),
      };
    }
    const { p, view, call } = KL.now(k, past, groups, {
      now,
      cooked,
      cold,
      ready: oven.map(l => Math.max(now + 1, l.from + k.cook)),
    }, up);
    const ate = Math.round(p.seen + (p.through - p.share) * view.likely);
    return {
      ...out,
      late: p.late,
      here: p.here,
      ate,
      stock: Math.max(0, out.ready - ate),
      view,
      call: calm(call),
    };
  }

  // What changed on its own since the last look: a call that is due, or one that has gone. A phone can sleep, so every minute is checked.
  function due(set, log, day, now) {
    const m = model(set, log, day, now);
    if (m.up)
      return m.call.n ? null : { t: now, k: 'gone' };
    for (let t = Math.max(day.open, day.checked ?? day.open, ...day.events.map(e => e.t));; t = Math.min(now, Math.floor(t) + 1)) {
      const n = model(set, log, day, t).call.n;
      if (n)
        return { t, k: 'call', n };
      if (t >= now)
        return null;
    }
  }

  // What to write down after lunch. A group that nobody counted is taken at its usual size.
  // day.left: the hot meals left over, if somebody counted them.
  function finish(set, log, day) {
    const m = model(set, log, day, hours(set, day).close);
    const guessed = m.groups.filter(g => g.state === 'todo' || g.state === 'done' && g.n == null);
    const came = m.groups.reduce((a, g) => a + (g.state === 'away' ? 0 : g.state === 'done' ? g.n ?? g.size : g.size), 0);
    const left = day.left ?? Math.max(0, m.cooked - Math.round(came * (1 + (learned(log) ?? 0))));
    const ate = m.cooked - left;
    const here = present(set, day.events);
    // Nobody is said to have gone without on a guess, or while hot food was left.
    const known = m.groups.reduce((a, g) => a + (g.state === 'done' ? g.n ?? 0 : 0), 0);
    const dry = day.dry ?? (left ? 0 : Math.max(0, known - m.cooked));
    const told = day.left != null && !guessed.length && !dry && came > 0;
    // Fewer meals gone than were tapped, by about as many as the cold trays hold: the cold trays were probably counted too.
    const mixed = told && !day.sure && m.cold > 0 && came - ate >= .5 * m.cold * set.tray && left >= m.cold * set.tray;
    return {
      ate,
      dry,
      guessed,
      came,
      told,
      mixed,
      cold: m.cold,
      left,
      heated: m.cooked,
      cook: Math.max(set.cook, m.took),
      row: {
        date: day.date,
        n: Math.max(ate, told ? came : 0) + dry,
        meals: day.meals,
        left,
        cold: m.cold,
        ...told && !mixed ? { tapped: came, missed: ate - came } : {},
        kept: m.cold * set.tray,
        ...here ? { here } : {},
        ...dry ? { dry } : {},
        ...day.expect ? { expect: day.expect } : {},
        ...m.cold && day.fate ? { fate: day.fate } : {},
      },
    };
  }

  // After a lunch the usual size of each group moves a third of the way to what was counted. swing: how much the groups differed from
  // their usual share of the day. While a kitchen is new, WasteLens is more careful, because typed sizes are guesses.
  function sizes(set, day) {
    const g = progress(set, day.events).map((x, i) => ({ ...x, i })).filter(x => x.state === 'done' && x.n != null);
    const here = g.reduce((a, x) => a + x.size, 0);
    const came = g.reduce((a, x) => a + x.n, 0);
    if (!came)
      return { groups: set.groups, swing: set.swing };
    const groups = set.groups.map(x => ({ ...x }));
    for (const x of g)
      groups[x.i].size = Math.max(1, Math.round((2 * x.size + x.n) / 3));
    if (g.length < 3)
      return { groups, swing: set.swing };
    const off = Math.sqrt(g.reduce((a, x) => a + (x.n * here / (came * x.size) - 1) ** 2, 0) / g.length);
    return { groups, swing: Math.min(.4, Math.max(KL.RULE.vary, (2 * (set.swing ?? SHY) + off) / 3)) };
  }

  // The paper card for a kitchen without a phone: the rule of Live.card, for today's groups and the trays that are kept cold.
  // When the cook heats more or fewer trays first than planned, the card starts from there.
  function card(set, log, day) {
    const k = { ...hours(set, day), lost: learned(log) ?? KL.RULE.lost, told: expected(log, day) };
    const c = KL.card(k, counts(log, day), progress(set, day.events), day.cold);
    return { ...c, last: Math.floor(k.close - (k.spare ?? KL.RULE.spare) - k.cook) };
  }

  // The same day in a changed kitchen: the meals stay, and so does everything that somebody said about today. A group that is away stays
  // away, also when only its name was corrected.
  function move(day, was, set) {
    const same = set.groups.length === was.groups.length;
    const find = (x, i) => {
      const at = set.groups.findIndex(g => g.name === x.name);
      return at < 0 && same ? i : at;
    };
    const events = progress(was, day.events)
      .map((x, i) => x.state === 'away' ? find(x, i) : -1)
      .filter(i => i >= 0)
      .map(i => ({ t: day.since ?? 0, k: 'away', i }));
    const kept = {};
    for (const key of ['expect', 'off', 'free', 'quiet', 'owed', 'paper'])
      if (day[key])
        kept[key] = day[key];
    if (was.tray === set.tray && was.oven === set.oven && day.loaded)
      Object.assign(kept, { loaded: day.loaded, loadedAt: day.loadedAt });
    return { date: day.date, meals: day.meals, since: day.since, events, hot: null, ...kept };
  }

  // Earlier lunches typed in at the start: newest last, same weekday, one week apart.
  function backdate(counts, date) {
    const t = Date.parse(date + 'T12:00:00Z');
    return counts.map((n, i) => ({ date: new Date(t - (counts.length - i) * 7 * 864e5).toISOString().slice(0, 10), n, typed: true }));
  }

  // "Class 1, 22" on each line. Returns {groups}, or {line}: the first line that cannot be read, or {fixed}: the text with commas put in,
  // which somebody has to look at first.
  function readGroups(text) {
    const groups = [];
    const bare = /^(.*\S)\s+(\d{1,4})$/, comma = /^(.*?)\s*[,;:\t]\s*(\d{1,4})$/;
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    // "Class 1", "Class 2", "Class 3" are names without a number of people. No number there is larger than the list is long.
    const loose = lines.filter(l => !comma.test(l));
    if (loose.length && loose.every(l => bare.test(l)) && loose.some(l => +bare.exec(l)[2] > lines.length))
      return { fixed: lines.map(l => comma.test(l) ? l : l.replace(bare, '$1, $2')).join('\n') };
    for (const line of lines) {
      const m = comma.exec(line);
      if (!m || !+m[2])
        return { line };
      groups.push({ name: m[1] || 'Group ' + (groups.length + 1), size: +m[2] });
    }
    return { groups };
  }

  // What became of the meals that were never heated, over all saved lunches.
  const FATES = { later: 'served another day', given: 'given away', thrown: 'thrown away' };
  function fates(log) {
    const t = { kept: 0, later: 0, given: 0, thrown: 0, unknown: 0 };
    for (const r of log)
      if (r.kept) {
        t.kept += r.kept;
        t[r.fate ?? 'unknown'] += r.kept;
      }
    return t;
  }

  function csv(log) {
    const head = 'date,meals ordered,people who came,hot meals left over,trays kept cold,cold trays were';
    const line = r => [r.date, r.meals ?? '', r.n, r.left ?? '', r.cold ?? '', FATES[r.fate] ?? ''].join();
    return [head, ...log.map(line)].join('\r\n') + '\r\n';
  }

  // A number that is far above the usual one may be a slip of the finger.
  const odd = (n, usual) => n > 3 * usual && n > usual + 20;
  // So may a number of people that is far below it, unless it was a strike or a trip.
  const far = (n, usual) => odd(n, usual) || n < KL.RULE.strange * usual;

  // The past lunches after one number of people was corrected. The hot meals left over change with it, and what the taps said that day
  // no longer counts.
  function correct(log, date, n) {
    return log.map(r => {
      if (r.date !== date)
        return r;
      const { tapped, missed, ...rest } = r;
      return { ...rest, n, ...r.left == null ? {} : { left: Math.max(0, r.left + r.n - n) } };
    });
  }

  return {
    FORGOT,
    SLACK,
    AGAIN,
    SHY,
    FATES,
    ENOUGH,
    hours,
    plan,
    firstLoads,
    alone,
    present,
    odd,
    far,
    correct,
    learned,
    progress,
    model,
    due,
    finish,
    sizes,
    card,
    move,
    backdate,
    readGroups,
    fates,
    csv,
  };
})();
if (typeof module !== 'undefined')
  module.exports = Kitchen;
