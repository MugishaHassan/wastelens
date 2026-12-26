'use strict';
// My kitchen: the screen. All decisions come from kitchen-core.js and live.js.
(() => {
  const { $, clock, num, many } = Stage;
  const KEY = 'wastelens.kitchen.3';
  const DAY = 864e5;
  const LEAST = 3; // no tray is hot in less than this many minutes
  const MOST = 5000; // the largest number of people or meals
  const MEALS = 'Meals must be a whole number from 1 to 5,000.';
  const SLEEPY = '<p class="paper">This phone may turn its screen off by itself, and then it cannot ring. Set the screen to stay on.</p>';
  // The practice kitchen on a quiet day: two classes are away. This is how many come from each of the others, 169 people.
  const PLAIN = {
    tray: 10, cook: 15, oven: 6, open: 720, close: 795, swing: Live.RULE.vary,
    groups: Array.from({ length: 10 }, (_, i) => ({ name: 'Class ' + (i + 1), size: 22 })),
  };
  const CAME = [22, 19, 24, 0, 18, 23, 21, 0, 22, 20];

  // set: the kitchen. log: past lunches. day: today's lunch.
  let store = { set: null, log: [], day: null };
  let real = null; // in practice: the store of the real kitchen
  let view = ''; // 'set' while the settings are open
  let stage = ''; // the phase that was drawn last
  let pick = null; // the group whose number is asked
  let strip = null; // the first number in the row of buttons
  let odd = null; // a number far above the usual one, until somebody confirms it
  let paper = false; // the paper card is open
  let rang = 0; // when it rang last
  let lock = null; // keeps the phone's screen on
  let tried = -1e9;
  let sleepy = false;
  let tapped = -1e4; // when a call was answered last
  let opened = -1e4; // when a group was tapped last
  let drawn = ''; // what the chart shows
  let kept = ''; // what was saved last
  let note = '';
  let doubt = null; // {id, n, text}: a typed number that looks wrong, until somebody says that it is right
  let early = 0; // minutes after which somebody said that a tray was hot, when that is not possible
  let mend = null; // the date of the past lunch that is being corrected
  let urged = 0; // when the real kitchen rang last while the settings or the practice were open
  let spot = { t: -1e4, x: 0, y: 0 }; // the last tap

  const two = n => String(n).padStart(2, '0');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const number = v => (v.trim() === '' ? NaN : +v);
  const count = n => Number.isInteger(n) && n >= 0 && n <= MOST;
  function today() {
    const d = new Date();
    return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-');
  }
  const nextWeek = date => new Date(Date.parse(date + 'T12:00:00Z') + 7 * DAY).toISOString().slice(0, 10);
  const spoken = date => Stage.dayName(date) + ' ' + new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const in100 = x => Math.max(1, Math.round(x * 100)) + ' in 100';

  // ---- The day ----

  try {
    store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {}

  // Only a change is written, so that a second window does not undo what was tapped in this one.
  function save() {
    const text = JSON.stringify(store);
    if (real || text === kept) return;
    try {
      localStorage.setItem(KEY, text);
      kept = text;
    } catch {
      note = 'This browser is not saving. Your numbers will be lost when you close it.';
    }
  }
  // A lunch from another day that was never saved is over.
  const old = () => !real && store.day?.open != null && store.day.date !== today();
  const ends = () => store.day?.close ?? store.set.close;
  // Everything is heated and nobody has tapped a number: then the hot meals left over are all that WasteLens needs.
  const blind = d => d.cold === 0 && d.left == null && !d.events.some(e => e.k === 'ate' && e.n != null);
  const wall = () => {
    const t = new Date();
    return t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60;
  };
  // Minutes since midnight. In practice one second is one minute, and the clock waits while a call is up.
  function minute() {
    const d = store.day;
    if (real) return d.open == null ? store.set.open - 1 : Math.min(ends(), d.clock);
    return old() ? ends() : wall();
  }
  function phase() {
    const d = store.day;
    if (!store.set || view === 'set') return 'set';
    if (d?.saved && d.date === today()) return 'saved';
    if (d?.open == null) return 'before';
    return d.over || minute() >= ends() ? 'after' : 'live';
  }
  const model = (now = minute()) => Kitchen.model(store.set, store.log, store.day, now);
  // What the cook did, not what WasteLens did.
  const own = e => e.k !== 'call' && e.k !== 'gone';

  // On a day when everything is heated, nobody has to say that the doors are open. That needs every load to be confirmed and hot in time.
  function opens() {
    const d = store.day, s = store.set;
    if (real || phase() !== 'before' || d?.date !== today() || d.off || nobody() || d.asking != null || d.cold !== 0 || minute() < s.open || (d.since ?? 0) >= s.open) return;
    const load = Kitchen.firstLoads(s, store.log, d, s.open);
    if (load.put < load.count || load.ready > s.open + Kitchen.SLACK) return;
    begin(s.open);
  }
  // Undo goes back no further than this minute.
  function begin(t) {
    const d = store.day;
    d.open = d.checked = t;
    d.base = d.events.length;
  }
  const nobody = () => Kitchen.progress(store.set, store.day.events).every(g => g.state === 'away');
  // The days on which this kitchen serves lunch.
  const serves = date => !store.set.days || store.set.days.includes(new Date(date + 'T12:00:00Z').getUTCDay());
  // What is still missing from the last lunch, if nobody saved it.
  function unsaved(was) {
    const s = store.set;
    if (!was || was.saved || was.off || was.date === today()) return was?.owed ?? null;
    const o = { date: was.date, meals: was.meals, here: Kitchen.present(s, was.events) };
    // It was run from the paper card, or nobody opened it here: the number of people can still be typed in.
    if (was.open == null) return was.paper || (was.since ?? 0) < s.close ? o : was.owed ?? null;
    // A day without a tap: the hot meals left over can still be typed in.
    if (blind(was)) return { ...o, rest: true };
    const e = Kitchen.finish(s, store.log, was);
    return { ...o, row: e.row, about: e.guessed.length > 0 && was.left == null };
  }
  function newDay() {
    const was = store.day;
    const last = store.log.filter(r => r.meals).at(-1);
    store.day = {
      date: today(),
      meals: was?.meals ?? last?.meals ?? store.set.groups.reduce((a, g) => a + g.size, 0),
      events: [],
      hot: null,
      since: wall(),
      owed: unsaved(was),
      ...serves(today()) ? {} : { off: true, free: true },
    };
  }
  // The usual number of people here. here: the share of them who are in today. skip: a past lunch that is not looked at.
  function usual(here = 1, skip) {
    const n = store.log.filter(r => r.date !== skip).slice(-Live.RULE.recent).map(r => r.n / (r.here ?? 1));
    return Math.round(here * (n.length ? Live.middle(n) : store.set.groups.reduce((a, g) => a + g.size, 0)));
  }
  const present = () => Kitchen.present(store.set, store.day.events) ?? 1;
  // True when a typed number has to be confirmed first. It is asked beside its field, and the button there comes back with the same number.
  function slip(f, n, wrong, text) {
    const sure = doubt?.sure && doubt.id === f.id && doubt.n === n;
    doubt = null;
    if (sure || !wrong) return false;
    f.defaultValue = f.value;
    doubt = { id: f.id, n, text };
    draw();
    return true;
  }
  const people = (f, n, u) => slip(f, n, Kitchen.far(n, u), `Is ${num(n)} right? Usually it is about ${num(u)}.`);
  const leftover = (f, n, all, u) => slip(f, n, Kitchen.far(all - n, u), `Is ${num(n)} right? Then only ${num(all - n)} people ate, and usually it is about ${num(u)}.`);
  // Saves a lunch of which only the number of people is known.
  function saveCount(n, { date, meals, here }) {
    const row = { date, n, meals, typed: true, ...here ? { here } : {} };
    store.log = store.log.filter(x => x.date !== date).concat(row).sort((a, b) => (a.date < b.date ? -1 : 1));
    return row;
  }
  // Writes down what the cook did. A number right after a tap belongs to that tap.
  function push(e) {
    const last = store.day.events.findLast(own);
    if (phase() === 'after') store.day.dry = null;
    if (e.k === 'ate' && last?.k === 'ate' && last.i === e.i) last.n = e.n;
    else store.day.events.push({ t: minute(), ...e });
    decide();
    save();
    draw();
  }
  // Someone who has just tapped a group gets a few seconds to add the number before WasteLens decides.
  function typing() {
    const e = store.day.events.findLast(own);
    return e?.k === 'ate' && e.n == null && e.i === pick && minute() - e.t < .2;
  }
  // Adds every call that has become due since the last look.
  function decide() {
    if (phase() !== 'live' || typing()) return;
    const d = store.day, now = minute();
    for (let i = 0; i < 9; i++) {
      const e = Kitchen.due(store.set, store.log, d, now);
      d.checked = now;
      if (!e) break;
      d.events.push(e);
    }
  }

  // ---- Practice ----

  // The first three groups are counted by hand, to learn how. The clock waits for the number.
  const taught = () => store.day.events.filter(e => e.k === 'ate').length > 2;
  function picking() {
    const g = pick == null ? null : Kitchen.progress(store.set, store.day.events)[pick];
    return g?.state === 'done' && g.n == null;
  }
  function practise() {
    const past = Kitchen.backdate([212, 205, 221, 198, 216, 209, 214, 203], today());
    const away = CAME.flatMap((n, i) => (n ? [] : [{ t: 0, k: 'away', i }]));
    const day = { date: today(), meals: 240, events: away, hot: null, quiet: quiet() };
    real = store;
    store = { set: structuredClone(PLAIN), log: past.map(r => ({ ...r, tapped: r.n, missed: 0 })), day };
    view = '';
    pick = doubt = mend = null;
    paper = false;
    draw(true);
    top();
  }
  function leave() {
    store = real;
    real = null;
    view = '';
    pick = doubt = mend = null;
    $('#scene').dataset.html = '';
    draw(true);
    top();
  }

  // ---- Sound and screen ----

  // The sound can be turned off for one lunch. The next day it is on again.
  const quiet = () => !!store.day?.quiet;
  const mute = () => quiet() || !Stage.heard();
  function ring() {
    if (!quiet()) Stage.ring();
  }
  // Rings every 20 seconds while something waits for the cook, in practice every 6.
  function nag() {
    if (Date.now() - rang <= (real ? 6e3 : 2e4)) return;
    rang = Date.now();
    ring();
  }
  // The settings or the practice are open, but the real day goes on. Says what the real kitchen needs now, or nothing.
  function needed() {
    if (!real && view !== 'set') return '';
    const was = [store, real, view];
    if (real) store = real;
    real = null;
    view = '';
    try {
      const d = store.day, now = minute();
      if (!store.set || !d || d.date !== today() || d.off || phase() !== 'before' || now >= store.set.close - 5) return '';
      if (now >= store.set.open) return 'Lunch has started in your kitchen';
      const load = Kitchen.firstLoads(store.set, store.log, d, now);
      return load.asked > load.put ? 'A load is due in your kitchen' : '';
    } finally {
      [store, real, view] = was;
    }
  }
  // Takes the panel over, and rings every 20 seconds.
  function urge(title, why, button) {
    if (Date.now() - urged > 2e4) {
      urged = Date.now();
      ring();
    }
    panel({ tone: 'hot', title, why }, [button]);
  }
  // Asks the phone to keep its screen on, at most once a minute.
  function wake() {
    if (lock || document.hidden || Date.now() - tried < 6e4) return;
    const no = () => { sleepy = !document.hidden; };
    tried = Date.now();
    if (!navigator.wakeLock) return no();
    navigator.wakeLock.request('screen').then(l => {
      lock = l;
      sleepy = false;
      l.addEventListener?.('release', () => { lock = null; });
    }).catch(no);
  }
  // The phone has to stay awake from an hour before the first load.
  function awake(p) {
    const d = store.day, now = minute();
    if (p === 'live') return true;
    return p === 'before' && d?.due != null && !d.off && now > d.due - 60 && now < store.set.close;
  }
  function tick() {
    const p = phase();
    if (p === 'set') return store.set ? draw() : undefined;
    if (!real && awake(p)) wake();
    if (p === 'live') {
      if (real && !model().up && !picking() && !needed()) store.day.clock++;
      decide();
      save();
    }
    draw();
  }

  // ---- Pieces of the screen ----

  // Says what is wrong right under the field, so that the cook sees both.
  function oops(text, field) {
    let p = $('#oops');
    if (!p) {
      if (!text) return;
      p = Object.assign(document.createElement('p'), { id: 'oops', className: 'oops' });
      p.setAttribute('role', 'alert');
      ($('#form .solid') ?? $('#scene').lastElementChild).before(p);
    }
    p.textContent = text;
    if (!field) return;
    const at = field.closest('label, li') ?? field;
    if (at.tagName === 'LI') at.append(p);
    else at.after(p);
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'oops');
    field.focus();
  }
  // The next instruction is always at the top.
  function top() {
    scrollTo({ top: 0, behavior: 'instant' });
    $('#say').focus({ preventScroll: true });
  }
  const btn = (action, text, look = '', more = '') => `<button data-do="${action}"${look && ` class="${look}"`}${more}>${text}</button>`;
  const stepper = (label, value) => `<div class="step"><span>${label}</span>
    <button data-do="hotless" aria-label="One tray fewer">−</button><output>${value}</output>
    <button data-do="hotmore" aria-label="One tray more">+</button></div>`;
  const field = (id, label, value = '', more = '') => {
    const ask = doubt?.id === id;
    return `<label>${label}<input type="number" id="${id}" min="0" max="${MOST}" inputmode="numeric" value="${ask ? doubt.n : value}"${more}></label>`
      + (ask ? `<p class="answers" role="alert">${doubt.text} ${btn('yes', `Yes, ${num(doubt.n)}`)}</p>` : '');
  };
  const choice = (name, value, label, is) => `<label><input type="radio" name="${name}" value="${value}"${is === value ? ' checked' : ''}> ${label}</label>`;

  // The coloured panel: one instruction, and the buttons that answer it.
  function panel({ tone, title, why }, buttons) {
    const acts = $('#acts'), html = buttons.filter(Boolean).join('');
    $('#call').className = 'call ' + tone;
    if ($('#say').textContent !== title) $('#say').textContent = title;
    $('#why').textContent = why;
    if (acts.dataset.html === html) return;
    const focused = document.activeElement?.dataset?.do;
    acts.innerHTML = html;
    acts.dataset.html = html;
    if (focused) $(`#acts [data-do="${focused}"]`)?.focus();
  }
  // How to find the field or button again that had the focus before the scene was drawn anew.
  function where(f) {
    if (f.dataset.group != null) return `[data-group="${f.dataset.group}"]`;
    if (f.dataset.do) return `[data-do="${f.dataset.do}"]` + (f.dataset.n ? `[data-n="${f.dataset.n}"]` : '');
    if (f.type === 'radio') return `[name="${f.name}"][value="${f.value}"]`;
    return f.id ? '#' + f.id : null;
  }
  // Everything below the panel. It is only drawn anew when it changes, and never while someone is typing.
  function scene(html, jump) {
    const box = $('#scene'), f = document.activeElement, inside = f && box.contains(f);
    if (box.dataset.html === html) return;
    if (inside && f.tagName === 'INPUT' && f.value !== f.defaultValue && !jump && html.includes(`id="${f.id}"`)) return;
    const again = inside && where(f);
    box.innerHTML = html;
    box.dataset.html = html;
    if (again) $(again, box)?.focus();
  }
  // One tile for each group.
  function tiles(groups, mode, now) {
    const here = groups.filter(g => g.state !== 'away');
    const slot = (ends() - store.day.open - 4) / here.length;
    const items = groups.map((g, i) => {
      // In practice the groups come by themselves.
      const just = real && mode === 'live' && g.state === 'todo' && now >= store.day.open + (here.indexOf(g) + 1) * slot;
      let text = just ? 'just ate: tap' : 'usually ' + g.size;
      if (g.state === 'away') text = 'away today';
      if (g.state === 'done') text = g.n == null ? 'ate, not counted' : g.n + ' ate';
      return `<li class="${just ? 'just' : g.state}">
        <button data-group="${i}" aria-pressed="${g.state === 'done'}"${pick === i ? ' data-on' : ''}><b>${esc(g.name)}</b><span>${text}</span></button></li>`;
    });
    return `<ol class="line taps">${items.join('')}</ol>`;
  }
  // The box for the group that was tapped: how many ate, or is it away?
  function sheet(groups, mode) {
    const g = groups[pick];
    if (pick == null || !g) return '';
    const name = `<b>${esc(g.name)}</b>`;
    if (g.state === 'away') return `<div class="sheet"><p>${name} is away today</p>${btn('back', 'They are here')}</div>`;
    if (mode === 'before') return `<div class="sheet"><p>${name}, usually ${g.size}</p>${btn('away', 'Away today')}</div>`;
    if (g.state === 'todo') return '';
    const from = strip ?? Math.max(0, g.size - 6);
    const hint = real && g.n == null ? CAME[pick] : null;
    const numbers = Array.from({ length: 10 }, (_, i) => from + i).map(n => `<button data-do="n" data-n="${n}"${hint === n ? ' class="hint"' : ''} aria-pressed="${g.n === n}">${n}</button>`);
    return `<div class="sheet">
      <p>${name}: ${hint == null ? 'how many ate?' : `the server counted ${hint} plates. Press that number.`}</p>
      <div class="picks">${from ? btn('less', 'Fewer') : ''}${numbers.join('')}${btn('more', 'More')}
        <input type="number" id="count" min="0" max="${MOST}" inputmode="numeric" placeholder="Other" aria-label="Another number"></div>
      ${odd ? `<p class="answers" role="alert">${num(odd)} in ${esc(g.name)}? Usually it is ${g.size}. ${btn('n', `Yes, ${num(odd)}`, '', ` data-n="${odd}"`)}</p>` : ''}
      <p>${btn('back', 'Not eaten yet', 'plain')} ${btn('away', 'Away today', 'plain')}</p></div>`;
  }
  // Before lunch: the trays that are hot already, in the oven, still to be heated, and sealed until they are called.
  function shelf(load, now) {
    const s = store.set, d = store.day, sizes = Stage.trays(d.meals, s.tray, d.cold);
    const hot = real ? load.hot : load.done - load.baking, baking = real ? 0 : load.baking;
    const done = Math.max(.06, Math.min(1, (now - (load.ready - s.cook)) / s.cook));
    Stage.paint($('#trays'), sizes, { ready: hot, oven: Array(baking).fill(done), next: load.hot - hot - baking, stock: sizes.slice(0, hot).reduce((a, b) => a + b, 0) });
    $('#trays').style.setProperty('--n', Math.min(38, sizes.length));
    $('#hot').textContent = num(d.meals - d.cold * s.tray);
    $('#hot').nextElementSibling.textContent = real ? 'hot meals ready' : 'meals to heat first';
    $('#cold').textContent = d.cold;
    $('#cold').nextElementSibling.textContent = d.cold === 1 ? 'tray stays cold' : 'trays stay cold';
    $('#ovens').innerHTML = $('#ovens').dataset.html = '';
  }
  // The trays, and one button for each load in the oven.
  function rack(m, now, over) {
    const sizes = Stage.trays(m.k.meals, m.k.tray, store.day.cold);
    const first = sizes.length - store.day.cold, cold = store.day.cold - m.loads.length;
    Stage.paint($('#trays'), sizes, {
      ready: first + m.loads.filter(l => l.isOut).length,
      oven: m.oven.map(l => Math.max(.06, Math.min(1, (now - l.from) / m.k.cook))),
      stock: m.stock,
      over,
    });
    $('#trays').style.setProperty('--n', Math.min(38, sizes.length));
    $('#hot').textContent = num(m.stock);
    $('#hot').nextElementSibling.textContent = (m.stock === 1 ? 'hot meal ' : 'hot meals ') + (over ? 'left over' : 'ready');
    $('#cold').textContent = cold;
    const trays = cold === 1 ? 'tray' : 'trays';
    $('#cold').nextElementSibling.textContent = over ? trays + ' kept cold' : 'cold ' + trays + ' left';

    // Trays that went in together come out together. The button stays long enough for a very slow oven.
    const loads = {};
    if (!over) m.loads.forEach((l, i) => {
      if (l.out == null && now < l.due + 45) (loads[l.from] ??= { due: l.due, trays: [] }).trays.push(i);
    });
    const html = Object.values(loads).map(l => btn('out', `${many(l.trays.length, 'tray')} due ${clock(l.due)}: tap when out and hot`, '', ` data-i="${l.trays}"`)).join(' ');
    if ($('#ovens').dataset.html === html) return;
    $('#ovens').innerHTML = html;
    $('#ovens').dataset.html = html;
  }
  function graph(m, now) {
    const d = store.day;
    $('#graph').hidden = !m.view;
    if (!m.view) return;
    const key = [Math.floor(now), d.events.length, m.ate, m.cold, d.date, d.left, innerWidth].join('|');
    if (key === drawn) return;
    drawn = key;
    const point = (t, q) => ({ t, low: q.view.low, likely: q.view.likely, high: q.view.high, cooked: q.cooked });
    const points = [];
    for (let t = Math.floor(d.open); t < now; t++) {
      const events = d.events.filter(e => e.t <= t);
      points.push(point(t, Kitchen.model(store.set, store.log, { ...d, events }, t)));
    }
    points.push(point(now, m));
    const truth = phase() === 'after' ? Kitchen.finish(store.set, store.log, d).ate : null;
    Stage.chart($('#chart'), { open: d.open, close: ends(), meals: d.meals, points, truth });
  }
  function records() {
    const rows = store.log.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);
    let html = note ? `<p class="oops">${note}</p>` : '';
    if (store.set && rows.length) {
      const sum = Kitchen.fates(store.log);
      const fates = Object.keys(Kitchen.FATES).filter(x => sum[x]).map(x => `${num(sum[x])} ${Kitchen.FATES[x]}`);
      const day = r => new Date(r.date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
      const line = r => (r.date === mend ? `<tr><td colspan="4"><div class="fields">${field('mend', `How many people ate on ${spoken(r.date)}?`, r.n)}</div>
        <p>${btn('mended', 'Done')} ${btn('unlog', 'Remove this lunch', 'plain')}</p></td></tr>`
        : `<tr><td>${day(r)}</td><td>${real ? r.n : btn('mend', num(r.n), 'plain', ` data-date="${r.date}" aria-label="${r.n} people on ${spoken(r.date)}. Correct this number"`)}</td>${r.typed ? '<td colspan="2">typed in</td>' : `<td>${r.left}</td><td>${r.cold}</td>`}</tr>`);
      html += `<h2>Past lunches</h2>
        ${sum.kept ? `<p>${many(sum.kept, 'meal was', 'meals were')} never heated${fates.length ? ': ' + fates.join(', ') : ''}.</p>` : ''}
        <div class="scroll" tabindex="0" role="region" aria-label="Past lunches"><table>
          <tr><th scope="col">Day</th><th scope="col">People</th><th scope="col">Left over</th><th scope="col">Kept cold</th></tr>${rows.map(line).join('')}</table></div>
        ${real ? '' : `<p>Is a number of people wrong? Tap it.</p><p>${btn('csv', 'Download all as a spreadsheet', 'plain')} ${btn('erase', 'Erase everything', 'plain')}</p>`}`;
    }
    if ($('#records').dataset.html === html) return;
    $('#records').innerHTML = html;
    $('#records').dataset.html = html;
  }

  // ---- The five screens ----

  function draw(jump) {
    if (store.set && old()) {
      newDay();
      save();
    }
    if (store.set) opens();
    const p = phase();
    if (p === 'after' && stage !== 'after') pick = null; // the number box closes with the lunch
    if (p !== stage && doubt?.id !== 'mend') doubt = null;
    if (p === 'before' && (!store.day || store.day.date !== today() || store.day.saved)) {
      newDay();
      save(); // tomorrow the page can ask about a day on which nobody tapped
    }
    const clockTime = new Date(), now = store.set ? minute() : clockTime.getHours() * 60 + clockTime.getMinutes();
    document.body.dataset.phase = p;
    document.body.classList.toggle('sheet', p === 'before' && paper);
    $('#counter').hidden = p === 'set' || p === 'saved';
    $('#graph').hidden = p !== 'live' && p !== 'after';
    $('#fuse').hidden = true;
    $('#now').textContent = clock(p === 'set' && real ? 719 : now);
    $('#closes').textContent = '';
    ({ set: settings, saved, before, live, after })[p](now, jump);
    const need = real && needed();
    if (need) urge(need, 'The practice can wait.', btn('leave', 'Go to my kitchen', 'main'));
    if (p !== stage && jump) top();
    stage = p;
    records();
  }
  const banner = () => (real ? `<p class="flag">Practice: one second is one minute, and the clock waits when you are called. Nothing is saved. ${btn('leave', 'Stop practising', 'plain')}</p>` : '');

  function settings() {
    const need = store.set && needed();
    if (need) urge(need, 'Save your changes or go back. Then WasteLens tells you what to do.', btn('cancel', 'Go back to my kitchen', 'main'));
    else if (store.set) panel({ tone: 'cold', title: 'Change your kitchen', why: 'Your past lunches stay as they are.' }, [btn('cancel', 'Keep it as it was')]);
    else panel({ tone: 'cold', title: 'Try it before you set it up', why: 'Practise with a sample kitchen first. The clock runs fast, and you tap each class as it eats.' }, [btn('practise', 'Practise now', 'main')]);
    if ($('#scene').dataset.html !== 'form') form();
  }

  function saved(now, jump) {
    const s = store.set, r = store.day.saved, next = nextWeek(r.date), name = Stage.dayName(next);
    const plan = Kitchen.plan(s, store.log, { date: next, meals: r.meals, events: [] });
    const lack = Live.RULE.least - store.log.length;
    const first = many(Math.ceil(plan.first / s.tray), 'tray');
    const w = { tone: 'cold', title: 'Saved', why: `If ${num(r.meals)} meals are ordered next ${name}, heat ${first} before the doors open${plan.cold ? ' and keep the rest sealed' : ''}.` };
    if (plan.cold) w.title = `Saved. Next ${name}, keep ${plan.cold} cold.`;
    if (r.dry) {
      w.title = `Saved. Order more next ${name}.`;
      w.why = `${many(r.dry, 'person', 'people')} got no lunch. If ${num(r.meals)} meals are ordered again, heat every tray.`;
    }
    if (lack > 0) {
      w.title = `Saved. ${many(lack, 'more lunch', 'more lunches')} to go.`;
      w.why = 'WasteLens needs 5 past lunches before it holds trays back.';
    }
    panel(w, [btn('again', r.date === today() ? 'Do today again' : 'Plan today')]); // a lunch from another day can be saved late
    const fate = r.fate ? ` and will be ${Kitchen.FATES[r.fate]}` : '';
    const trays = r.cold ? `${many(r.cold, 'tray')} stayed cold${fate}` : 'Every tray was heated';
    const usual = r.dry ? ` ${many(r.dry, 'person', 'people')} got no lunch.`
      : r.cold || r.typed ? '' : ' Most days end like this. The saving comes on quiet days.';
    scene(`<h2>${spoken(r.date)}</h2>
      <p>${many(r.n, 'person', 'people')} came and ${num(r.meals)} meals were ordered.${r.typed ? '' : ` ${trays}, and ${many(r.left, 'hot meal was', 'hot meals were')} left over.${usual}`}</p>
      <p>${btn('change', 'Change my kitchen', 'plain')}</p>`, jump);
  }

  function before(now, jump) {
    const s = store.set, d = store.day, groups = Kitchen.progress(s, d.events);
    const plan = Kitchen.plan(s, store.log, d), all = Math.ceil(d.meals / s.tray);
    d.cold = d.hot == null ? plan.cold : all - d.hot;
    d.alone = Kitchen.alone(s, store.log, d);
    const load = Kitchen.firstLoads(s, store.log, d, now), hot = load.hot;
    d.due = load.start;
    const behind = !real && load.behind && now < s.close;
    $('#closes').textContent = d.off ? '' : 'Doors open at ' + clock(s.open);
    if (d.off && !real) {
      panel({ tone: 'cold', title: 'No lunch today', why: d.free ? `You serve no lunch on ${Stage.dayName(d.date)}s. WasteLens calls nothing until the next one.` : 'WasteLens calls nothing until tomorrow.' }, [btn('on', 'There is lunch after all', 'main')]);
      scene(`${owed()}<p>${btn('change', 'Change my kitchen', 'plain')} ${btn('practise', 'Practise', 'plain')}</p>`, jump);
      $('#counter').hidden = true;
      return;
    }

    const sameDay = store.log.filter(r => r.date < d.date && Stage.dayName(r.date) === Stage.dayName(d.date)).length;
    const who = plan.past.length && sameDay >= Live.RULE.least ? Stage.dayName(d.date) + 's' : 'lunches';
    const w = Stage.first({ ...s, meals: d.meals, told: d.expect }, plan.past, plan, who, groups.filter(g => g.state === 'away').length);
    // The cook wants something else than the plan, so the end of the text is about that.
    if (d.hot != null && d.cold !== plan.cold) {
      w.title = d.cold ? `Heat ${many(hot, 'tray')}. Keep ${d.cold} cold.` : hot === 1 ? 'Heat the tray' : `Heat all ${many(hot, 'tray')}`;
      w.why = !plan.past.length ? `WasteLens does not know your lunches yet, so it calls the cold ${d.cold === 1 ? 'tray' : 'trays'} as soon as the doors open.`
        : `${w.fed} ${d.cold ? `You keep ${d.cold} cold, so tap each group during lunch.` : 'You heat everything, so nobody has to tap during lunch.'}`;
    }
    w.why += ' ' + (real ? 'In this practice they are hot already.' : loading(load, behind));

    // Lunch time has come, and nobody has said that the doors are open. After lunch only the number of people is asked.
    const forgot = !real && now >= s.open && now < s.close - 5;
    const missed = !real && now >= s.close - 5;
    const none = !real && nobody();
    const calls = !real && load.asked > load.put && !none;
    // An hour before lunch at the earliest. In the practice at any time.
    const open = (real || now >= s.open - 60) && btn('open', 'Open the doors', 'main'), off = btn('off', 'No lunch today');
    if (d.typed != null || doubt?.id === 'meals') {
      if (calls && now < s.open) call('load ' + load.asked, true);
      panel({ tone: 'cold', title: 'How many meals today?', why: doubt ? 'Answer the question beside the number first.' : MEALS }, []);
    } else if (d.asking != null) {
      const rest = load.baking ? `${many(load.baking, 'tray is', 'trays are')} still in the oven. Do not count ${load.baking === 1 ? 'it' : 'them'} yet.` : 'WasteLens calls the others when they are needed.';
      panel({ tone: 'cold', title: 'How many trays are hot?', why: 'Count only the trays that are ready to serve now. ' + rest },
        [stepper('Hot now', d.asking), now < s.open ? open : btn('open', 'That is right', 'main'), d.asking !== d.wanted && btn('planned', `All ${d.wanted} are hot`), btn('shut', 'Go back')]);
    } else if (none && !missed) {
      panel({ tone: 'cold', title: 'Is there no lunch today?', why: 'Every group is away, so no tray has to be heated. If a group is here after all, tap it below.' }, [btn('off', 'No lunch today', 'main')]);
    } else if (missed) {
      panel({ tone: 'cold', title: 'Lunch is over', why: 'Nobody opened this lunch here. If people ate, write down how many. WasteLens learns from that too.' }, [btn('off', 'There was no lunch')]);
    } else if (forgot && (d.since ?? 0) >= s.open) {
      panel({ tone: 'hot', title: 'Has lunch started?', why: `It is ${clock(now)}, and your doors open at ${clock(s.open)}. WasteLens asks next how many trays are hot.` }, [btn('open', 'Yes, it has started', 'main'), off]);
    } else if (forgot && !d.cold) {
      call('doors', true);
      const then = plan.past.length ? 'nobody has to tap today.' : 'tap each group today, because WasteLens is still learning.';
      if (load.put === load.count) {
        const one = load.baking === 1;
        panel({ tone: 'hot', title: `${many(load.baking, 'tray is', 'trays are')} hot at ${clock(load.ready)}`, why: `The last load is still in the oven. ${hot > load.baking ? 'All the others are hot. ' : ''}Once ${one ? 'it is' : 'they are'} out, ${then}` },
          [btn('open', 'Open the doors', 'main'), btn('planned', 'All are hot now'), btn('recount', 'That is wrong')]);
      } else {
        const lost = load.count - load.put;
        panel({ tone: 'hot', title: hot === 1 ? 'Is the tray hot?' : `Are all ${num(hot)} trays hot?`, why: `${lost === load.count ? 'No load was' : lost === 1 ? 'The last load was not' : `The last ${lost} loads were not`} confirmed here. If everything is hot, ${then}` },
          [btn('planned', hot === 1 ? 'Yes, it is hot' : 'Yes, all are hot', 'main'), btn('open', 'No'), off]);
      }
    } else if (forgot) {
      call('doors');
      panel({ tone: 'hot', title: 'Are the doors open?', why: 'WasteLens watches the line only after you press this. Until then it calls no tray. Then tap the groups that have eaten.' },
        [btn('open', 'The doors are open', 'main'), off]);
    } else if (calls) {
      call('load ' + load.asked, true);
      const due = load.next + (load.asked - load.put - 1) * s.cook, late = now - due > Kitchen.SLACK, it = load.trays === 1 ? 'It' : 'They', n = ` data-n="${load.asked}"`;
      panel(loadCall(load, behind), [
        late && btn('since', `${it} ${load.trays === 1 ? 'is' : 'are'} in since ${clock(due)}`, 'main', n),
        late ? btn('loaded', `${it} went in just now`, '', n) : btn('loaded', `${it} ${load.trays === 1 ? 'is' : 'are'} in`, 'main', n),
        load.asked - load.put > 1 && btn('since', `Only the first ${num((load.asked - 1) * s.oven)}`, '', ` data-n="${load.asked - 1}"`),
        now >= s.open - 20 && open,
      ]);
    } else {
      panel(w, [stepper('Trays you heat first', hot), open, d.before && btn('unload', 'Undo'), !real && d.cold > 0 && mute() && btn('loud', 'Turn the sound on')]);
    }
    scene(beforeScene(groups, now, missed), jump);
    shelf(load, now);
  }
  // Shows itself once. Rings until it is answered, or only once if nothing goes wrong without an answer.
  function call(what, once) {
    if (!once) nag();
    if (store.day.shown === what) return;
    if (once) ring();
    store.day.shown = what;
    scrollTo({ top: 0 });
  }
  // When the trays for the start have to go in.
  function loading(load, behind) {
    if (load.put >= load.count) return 'All of them are in.';
    if (load.start < 0) return `This oven cannot heat ${num(load.hot)} trays in one morning. Check the kitchen you typed in.`;
    if (load.put) return `Load ${load.put + 1} of ${load.count} goes in at ${clock(load.next)}.${tooLate(load)}`;
    if (!behind) return load.count > 1 ? `Put the first of ${load.count} loads in at ${clock(load.start)}.` : `Put ${load.hot === 1 ? 'it' : 'them'} in at ${clock(load.start)}.`;
    if (load.can >= load.hot) return `The first load was due at ${clock(load.start)}. There is still time if it goes in now.`;
    return `The first load was due at ${clock(load.start)}. If nothing is in yet, ${load.can ? `only ${many(load.can, 'tray')} can` : 'no tray will'} be hot when the doors open.`;
  }
  const tooLate = load => (load.can < load.hot ? ` The oven started late, so ${load.can ? `only ${many(load.can, 'tray')} can` : 'no tray will'} be hot when the doors open.` : '');
  function loadCall(load, behind) {
    const d = store.day;
    const one = load.asked - load.put === 1, cold = d.cold ? `, and ${num(d.cold)} ${d.cold === 1 ? 'stays' : 'stay'} cold` : '';
    return {
      tone: 'hot',
      title: one ? `Put ${many(load.trays, 'tray')} in now` : `Are the first ${num(load.put * store.set.oven + load.trays)} trays in?`,
      why: behind && !load.put && one ? loading(load, true)
        : load.can < load.hot ? `This is load ${load.asked} of ${load.count}.${tooLate(load)}`
        : `This is load ${load.asked} of ${load.count}. ${many(load.hot, 'tray')} ${load.hot === 1 ? 'is' : 'are'} heated before the doors open${cold}.`,
    };
  }
  // The number that is missing from an earlier day.
  function owed() {
    const o = store.day.owed;
    if (!o) return '';
    const day = Stage.dayName(o.date), r = o.row, about = o.about ? 'about ' : '';
    const ask = field('owed', r ? 'Is that wrong? Then type how many people ate' : `How many ${o.rest ? 'hot meals were left over' : 'people ate'} on ${spoken(o.date)}?`);
    if (!r) return `<div class="fields">${ask}</div><p>${btn('nolunch', `There was no lunch on ${day}`, 'plain')}</p>`;
    return `<div class="paper"><p><b>${day}'s lunch was not saved.</b> From your taps, ${about}${many(r.n, 'person', 'people')} came and ${about}${many(r.left, 'hot meal was', 'hot meals were')} left over.</p>
      <p>${btn('keepold', 'Save it like that')} ${btn('drop', 'Throw it away', 'plain')}</p><div class="fields">${ask}</div></div>`;
  }
  function beforeScene(groups, now, missed) {
    const s = store.set, d = store.day;
    const part = d.meals % s.tray;
    const alone = d.alone ? `<p class="paper">Write this on paper: <b>if this phone stops, ${d.cold > s.oven ? `start all ${d.cold} cold trays at ${clock(d.alone)}, ${num(s.oven)} at a time` : `put ${d.cold === 1 ? 'the cold tray' : d.cold === 2 ? 'both cold trays' : `all ${d.cold} cold trays`} in at ${clock(d.alone)}`}.</b></p>` : '';
    const timer = d.timing == null ? btn('time', 'Time a tray now', 'plain')
      : `${btn('timed', `Tap when the tray is hot (${Math.max(0, Math.floor(now - d.timing))} min)`)} ${btn('untimed', 'Stop timing', 'plain')}${early ? ` <span class="oops" role="alert">No tray is hot in ${many(early, 'minute')}. Tap again when it is.</span>` : ''}`;
    const kitchen = `${d.cold && !paper ? `<p>${btn('card', 'No phone in the kitchen? Use the paper card', 'plain')}</p>` : ''}
      <p>A tray takes ${s.cook} minutes, as you set it. If that is wrong, people can go without. ${timer}</p>
      <p>${btn('change', 'Change my kitchen', 'plain')} ${btn('practise', 'Practise first', 'plain')} ${btn('off', 'No lunch today', 'plain')}</p>`;
    if (missed) return `${owed()}<h2>Today</h2><div class="fields">${field('ate', 'How many people ate?')}</div>
      <p>Was a group away? Tap it first.</p>${tiles(groups, 'before', now)}${sheet(groups, 'before')}
      <p>${btn('change', 'Change my kitchen', 'plain')} ${btn('practise', 'Practise', 'plain')}</p>`;
    return `${banner()}${owed()}<h2>Today</h2>
      <div class="fields">${field('meals', 'Meals for today', esc(d.typed ?? d.meals))}${real ? '' : field('expect', 'Did the school count this morning? People expected today', d.expect ?? '', ' placeholder="not counted"')}</div>
      <p id="oops" class="oops" role="alert"></p>
      <p>Is a group away? Tap it.</p>${tiles(groups, 'before', now)}${sheet(groups, 'before')}${alone}
      <ul class="rules">
        <li>Leave the cold trays in the fridge until they are called.</li>
        ${part && d.cold ? `<li>One tray is not full: it holds ${many(part, 'meal')}. Heat that one first, with the others.</li>` : ''}
        <li>Check the temperature of every tray, as your food rules ask.</li>
        <li>Heat special diets as you always do, and leave them out of these numbers.</li>
        <li>Keep this page open, the screen on and the phone close to you. It rings when a tray is due. If you lock the phone or open another app, it may not ring.</li>
        <li>Trust your eyes. If the food looks low and WasteLens has not called, heat a tray anyway.</li>
        <li>Nobody has measured WasteLens in a school kitchen yet, so keep your usual backup meals.</li>
      </ul>
      ${sleepy && !real ? SLEEPY : ''}${paper ? card() : ''}${real ? '' : kitchen}
      ${real || mute() ? '' : `<p>${btn('sound', 'Turn the sound off for today', 'plain')}</p>`}`;
  }
  // The words on the paper card. In French too, for canteens like those whose lunches were replayed.
  const CARD = {
    en: {
      title: date => 'Paper card for ' + spoken(date),
      heat: (n, cold) => `Heat ${many(n, 'tray')} before the doors open. Keep ${num(cold)} cold.`,
      soon: n => `This oven is slow. Put the first ${n === 1 ? 'cold tray' : n + ' cold trays'} in when the doors open.`,
      write: 'After each group, write down how many people have eaten so far, second helpings too.',
      rule: 'Is it more than the number under a tray? Then that tray goes in. Wait with the others.',
      last: t => `After ${clock(t)} no tray goes in any more.`,
      after: 'After', total: 'Eaten so far', tray: 'Cold tray', limit: Stage.limit,
      again: 'Print a new card for every lunch. The card cannot ring, and it does not notice when the groups change places.',
    },
    fr: {
      title: date => 'Fiche papier du ' + new Date(date + 'T12:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
      heat: (n, cold) => `Réchauffez ${n} ${n === 1 ? 'bac' : 'bacs'} avant l’ouverture. Gardez-en ${cold} au froid.`,
      soon: n => `Ce four est lent. Enfournez ${n === 1 ? 'le premier bac froid' : `les ${n} premiers bacs froids`} à l’ouverture.`,
      write: 'Après chaque groupe, notez le total des repas servis depuis le début, rations supplémentaires comprises.',
      rule: 'Ce total dépasse le nombre écrit sous un bac ? Enfournez ce bac. Attendez pour les autres.',
      last: t => `Après ${clock(t).replace(':', ' h ')}, n’enfournez plus rien.`,
      after: 'Après', total: 'Total servi', tray: 'Bac froid',
      limit: n => n == null ? 'trop tard' : n === Infinity ? 'au froid' : n < 0 ? 'tout de suite' : 'plus de ' + n,
      again: 'Imprimez une nouvelle fiche pour chaque repas. La fiche ne sonne pas, et elle ne voit pas si les groupes changent d’ordre.',
    },
  };
  // For a kitchen without a phone: one line for each group, one column for each cold tray.
  function card() {
    const s = store.set, d = store.day, c = Kitchen.card(s, store.log, d), say = CARD[s.french ? 'fr' : 'en'];
    if (!c.rows.length) return '';
    if (c.start === c.cold) return `<section class="card"><h2>No paper card for this oven</h2>
      <p>A tray needs so long here that the cold trays must go in when the doors open. Put them in then, or use the phone.</p>
      <p>${btn('nocard', 'Close', 'plain')}</p></section>`;
    const heads = c.rows[0].limits.map((_, i) => `<th scope="col">${say.tray} ${i + 1}</th>`).slice(c.start);
    const WIDE = 6; // the columns that fit on a printed page
    const soon = c.start ? `<li>${say.soon(c.start)}</li>` : '';
    const limit = x => `<td>${say.limit(x)}</td>`;
    const table = from => {
      const cut = list => list.slice(from, from + WIDE).join(''), blank = !from;
      const lines = c.rows.map(r => `<tr><th scope="row">${esc(r.name)}</th>${blank ? '<td class="blank"></td>' : ''}${cut(r.limits.slice(c.start).map(limit))}</tr>`);
      return `<table><tr><th scope="col">${say.after}</th>${blank ? `<th scope="col">${say.total}</th>` : ''}${cut(heads)}</tr>${lines.join('')}</table>`;
    };
    const tables = heads.map((_, i) => (i % WIDE ? '' : table(i))).join('');
    return `<section class="card"><div lang="${s.french ? 'fr' : 'en'}"><h2>${say.title(d.date)}</h2>
      <ol>
        <li>${say.heat(Math.ceil(c.first / s.tray), c.cold)}</li>${soon}
        <li>${say.write}</li>
        <li>${say.rule}</li>
        <li>${say.last(c.last)}</li>
      </ol>
      <div class="scroll" tabindex="0" role="region" aria-label="Paper card">${tables}</div>
      <p class="small">${say.again}</p></div>
      <div class="fields noprint">${field('ate', 'After lunch: how many people ate?')}</div>
      <p class="noprint">${btn('print', 'Print the card')} ${btn('french', s.french ? 'In English' : 'In French', 'plain')} ${btn('nocard', 'Close the card', 'plain')}</p></section>`;
  }

  function live(now, jump) {
    const d = store.day, m = model(now), c = m.call, up = m.up && c.n;
    const w = Stage.words(m.k, c, m.cold), late = m.late.length;
    // Everything is heated and nobody has tapped: all that WasteLens knows was already said before lunch.
    const calm = m.counts.length > 0 && blind(d);
    if (calm) w.warn = false;
    $('#closes').textContent = 'Last group at ' + clock(ends());
    if (!m.counts.length) Object.assign(w, fresh(m));
    if (c.no) w.why = `You said not now. WasteLens asks again in ${Kitchen.AGAIN} minutes, or when the next group has eaten.`;
    else if (!m.counts.length) w.by = null;
    else if (up && now - m.up.t >= 2) w.why += ` Waiting for you since ${clock(m.up.t)}.`;
    else if (calm) {
      w.tone = 'cold';
      w.title = 'Nobody has to tap today';
      w.why = 'Every tray is hot. After lunch, count the hot meals that are left over.';
    } else if (late && m.cold && !up && !real) w.why += ` By now ${many(late, 'more group has', 'more groups have')} probably eaten. Tap ${late === 1 ? 'it' : 'them'}.`;
    const deaf = mute() && m.cold > 0;
    // For a while after the doors opened, the answer about the hot trays can still be changed.
    const reopen = !real && now < d.open + 15 && !d.events.slice(d.base ?? 0).some(own);
    if (deaf) w.why += ' The sound is off, so this screen cannot call you.';

    const hot = m.loads.map((l, i) => ({ ...l, i })).filter(l => l.out == null && now >= l.due && now < l.due + 20);
    const first = hot.filter(l => l.from === hot[0].from);
    if (m.doubt && !up) panel({ tone: 'cold', title: 'Was the oven slow?', why: `You tapped after ${m.took} minutes, and a tray takes ${store.set.cook}. With a slow oven WasteLens calls the next trays earlier.` },
      [btn('slow', 'Yes, it is slow', 'main'), btn('quick', 'No, I tapped late')]);
    else panel(w, [
      hot.length && !up && btn('out', first.length === 1 ? 'The tray is out and hot' : `The ${first.length} trays are out and hot`, 'main', ` data-i="${first.map(l => l.i)}"`),
      deaf && btn('loud', 'Turn the sound on', up || hot.length ? '' : 'main'),
      up && btn('in', `${many(c.n, 'tray is', 'trays are')} in`, 'main', ` data-n="${c.n}"`)
        + (m.up.n < c.n ? btn('in', `Only ${m.up.n} ${m.up.n === 1 ? 'is' : 'are'} in`, '', ` data-n="${m.up.n}"`) : '') + btn('no', 'Not now'),
      !up && m.room && btn('one', 'Heat one anyway'),
      d.events.slice(d.base ?? 0).some(own) && btn('undo', 'Undo'),
      calm && reopen && btn('recount', 'Not every tray is hot'),
    ]);
    if (w.by && !c.no) fuse(now, w.by);

    // A call rings until it is answered. A tray that should be hot rings once, and so does the warning that food may run out.
    if (up) nag();
    else rang = 0;
    if (hot.length && d.told !== hot[0].from) {
      d.told = hot[0].from;
      if (!up) ring();
    }
    if (w.warn && !d.warned) {
      d.warned = true;
      if (!up) ring();
    }
    const adds = m.k.lost >= .005 && m.cold > 0 ? ` Some meals are never tapped, so WasteLens adds ${Math.max(1, Math.round(m.k.lost * 100))} for every 100.` : '';
    const alone = m.cold > 0 && d.alone ? ` ${d.moved ? 'The time on your paper has changed: if' : 'If'} this phone stops, put the cold trays in at ${clock(d.alone)}${m.cold > m.k.oven ? `, ${num(m.k.oven)} at a time` : ''}, or at once if it is later.` : '';
    const need = m.cold > 0 || !m.counts.length;
    scene(`${banner()}<h2>${need ? 'Tap each group when it has eaten' : 'Tap only if you want to'}</h2>${tiles(m.groups, 'live', now)}${sheet(m.groups, 'live')}
      <p class="small">${need ? 'Count every meal served, second helpings too.' : 'Taps still teach WasteLens how big each group is, and it can warn you when food may run out.'}${adds}${alone}</p>${sleepy && !real ? SLEEPY : ''}
      <p>${btn('over', 'Lunch is over', 'plain')} ${btn('later', 'Lunch runs 10 minutes late', 'plain')} ${ends() > store.set.close ? btn('sooner', 'Back to ' + clock(sooner()), 'plain') : ''}
        ${!calm && reopen ? btn('recount', 'Not every tray was hot', 'plain') : ''}
        ${quiet() ? btn('loud', 'Turn the sound on', 'plain') : btn('sound', 'Turn the sound off for today', 'plain')} ${btn('ring', 'Test the sound', 'plain')}</p>`, jump);
    rack(m, now);
    graph(m, now);
  }
  // One step back after "Lunch runs 10 minutes late".
  const sooner = () => Math.max(store.set.close, ends() - 10);
  // A kitchen without past lunches. Cold trays are only there because it started late.
  function fresh(m) {
    const c = m.call, rest = m.cold - c.n;
    if (c.n) return { tone: 'hot', title: `Heat ${many(c.n, 'tray')} now`, why: 'WasteLens does not know your lunches yet, so it keeps nothing cold.' + (rest ? ` ${many(rest, 'more goes', 'more go')} in as soon as the oven has room.` : '') };
    if (m.cold && c.say === 'wait') return { tone: 'cold', title: 'The oven is full', why: `${many(m.cold, 'cold tray goes', 'cold trays go')} in as soon as there is room. Tap when the trays are out.` };
    if (m.cold) return { tone: 'cold', title: `${many(m.cold, 'tray stays', 'trays stay')} cold`, why: 'It is too late to heat more before lunch ends. Tap each group as it eats.' };
    return { tone: 'cold', title: 'Just count today', why: 'WasteLens needs 5 past lunches before it holds trays back. Tap each group as it eats.' };
  }
  // The bar that runs out towards the last safe minute.
  function fuse(now, by) {
    const f = $('#fuse'), from = Math.max(store.day.open, ...store.day.events.filter(e => e.k === 'in').map(e => e.t));
    f.hidden = false;
    $('i', f).style.width = Math.max(0, Math.min(100, (by - now) / Math.max(1, by - from) * 100)) + '%';
  }

  function after(now, jump) {
    const s = store.set, d = store.day, m = model(ends()), e = Kitchen.finish(s, store.log, d);
    const name = Stage.dayName(d.date);
    $('#closes').textContent = 'Lunch is over';
    const empty = blind(d);
    const about = e.guessed.length > 0 && d.left == null;
    let why = `${about ? 'About ' : ''}${many(e.ate, 'person', 'people')} ate. ${about ? 'About ' : ''}${many(e.left, 'hot meal is', 'hot meals are')} left over.`;
    if (e.cold) why += ` With every tray heated it would be ${num(e.left + e.cold * s.tray)}.`;
    if (empty) why = 'Count them, and write the number below. That is all WasteLens needs from today.';
    if (e.dry) why += ` ${many(e.dry, 'person', 'people')} got no lunch.`;
    if (!real && !empty) why += ` Check the numbers, then save them. They set the plan for next ${name}.`;
    const title = e.cold ? `${many(e.cold, 'tray')} stayed cold` : empty ? 'How many hot meals are left?' : 'Every tray was heated';
    const more = minute() < ends() + 60 && btn('resume', 'Lunch is not over');
    panel({ tone: e.dry ? 'hot' : 'cold', title, why }, real
      ? [btn('practise', 'Practise again', 'main'), btn('leave', 'Set up my kitchen')]
      : [btn('save', 'Save this lunch', 'main'), more]);

    const numbers = `<div class="fields">${field('left', 'Hot meals left over', d.left ?? '', empty ? '' : ` placeholder="${e.left}?"`)}${field('dry', 'People who came but got no lunch', e.dry)}</div>
      <p class="small">${counted(e)}</p><p id="oops" class="oops" role="alert"></p>
      ${e.cook > s.cook ? `<fieldset class="ask" id="keep"><legend>A tray took ${e.cook} minutes today, not ${s.cook}</legend>
        ${choice('keep', 'yes', `The oven was slow. Plan with ${e.cook} from now on.`, d.keep)}${choice('keep', 'no', `I tapped too late. Stay with ${s.cook}.`, d.keep)}</fieldset>` : ''}`;
    const who = `<h2>${empty ? 'Who ate, if you know' : 'Who ate'}</h2>${tiles(m.groups, 'after', now)}${sheet(m.groups, 'after')}`;
    scene(`${banner()}${empty && !real ? numbers + who : who + (real ? '' : numbers)}${e.cold ? fate(e, name) : ''}
      ${e.cold || e.left ? `<p class="small">${e.cold ? 'Keep the cold trays in the fridge, and check their date. ' : ''}${e.left ? 'For hot leftovers, follow your own food rules.' : ''}</p>` : ''}`, jump);
    rack({ ...m, oven: [], loads: m.loads.map(l => ({ ...l, isOut: true })), stock: e.left }, now, true);
    graph(m, ends());
    if (empty) $('#counter').hidden = $('#graph').hidden = true;
  }
  // What happens to the trays that were never heated?
  function fate(e, name) {
    const d = store.day, meals = `${num(e.cold * store.set.tray)} meals`;
    const answer = d.fate === 'thrown' ? `${meals} were wasted, but not the work of heating them. Order fewer next ${name}, or find somebody who can take them.`
      : `${meals} that were never heated can still be eaten.`;
    return `<fieldset class="ask"><legend>${many(e.cold, 'tray')} stayed cold. What happens to ${e.cold === 1 ? 'it' : 'them'}?</legend>
      ${choice('fate', 'later', 'Serve another day', d.fate)}${choice('fate', 'given', 'Give away', d.fate)}${choice('fate', 'thrown', 'Throw away', d.fate)}
      ${d.fate ? `<p>${answer}</p>` : ''}</fieldset>`;
  }
  // What the counted leftovers say about the taps.
  function counted(e) {
    const guess = e.guessed.length, left = store.day.left;
    if (blind(store.day)) return '';
    if (guess) {
      const usual = `${many(guess, 'group was', 'groups were')} not counted, so ${guess === 1 ? 'its' : 'their'} usual size is in these numbers.`;
      return left == null ? usual + ' If you count the hot meals left over, the total is right all the same.' : usual;
    }
    if (left == null) return 'Count the hot meals that are left, and write the number here. Taps alone miss second helpings and dropped plates.';
    if (!e.told) return '';
    if (e.mixed) return `Are the ${many(e.cold, 'cold tray')} in that number? Only meals that were hot belong here.</p><p class="answers">${btn('unmix', 'Yes, take them out')} ${btn('sure', 'No, all of these were hot')}`;
    const missed = e.row.missed, log = store.log.filter(r => r.date !== store.day.date).concat(e.row), learned = Kitchen.learned(log);
    let text = 'Every meal that is gone was tapped.';
    if (missed > 0) text = `${many(missed, 'meal is', 'meals are')} gone that nobody tapped.`;
    if (missed < 0) text = `${many(-missed, 'tap', 'taps')} too many.`;
    if (learned == null) return `${text} WasteLens adds ${Math.round(Live.RULE.lost * 100)} for every 100 taps. Count the leftovers after ${many(Kitchen.ENOUGH - log.filter(r => r.tapped > 0).length, 'more lunch', 'more lunches')}, and it uses your own number instead.`;
    return learned < .005 ? text : `${text} From now on WasteLens adds ${Math.max(1, Math.round(learned * 100))} for every 100 taps.`;
  }

  // ---- Setting up ----

  const groupRow = (g, i) => `<li><input type="text" name="gname" value="${esc(g.name)}" aria-label="Name of group ${i + 1}">
    <input type="number" name="gsize" min="1" max="2000" value="${g.size}" inputmode="numeric" aria-label="Usual number in group ${i + 1}"><button type="button" data-do="ungroup" aria-label="Remove group ${i + 1}">Remove</button></li>`;
  // The list as it stands in the form, or as it should be.
  function groupRows(groups) {
    const box = $('#rows'), many = $('#form').elements.many;
    if (groups) box.innerHTML = groups.map(groupRow).join('');
    if (groups && many) many.value = groups.length;
    return [...box.children].map(li => ({ name: li.querySelector('[name=gname]').value, size: li.querySelector('[name=gsize]').value }));
  }
  // "Class 7", if there is no such group yet.
  function unused(list) {
    let n = list.length + 1;
    while (list.some(g => g.name.trim() === 'Class ' + n)) n++;
    return 'Class ' + n;
  }
  // Two numbers make the whole list. Names and numbers that somebody typed by hand stay.
  function spread(f) {
    const n = number(f.elements.many.value), size = f.elements.each.value;
    if (!Number.isInteger(n) || n < 1 || n > 80 || !(number(size) > 0)) return;
    const list = groupRows().slice(0, n).map(g => g.size === f.dataset.each ? { ...g, size } : g);
    while (list.length < n) list.push({ name: unused(list), size });
    f.dataset.each = size;
    groupRows(list);
  }

  function form() {
    const s = store.set || PLAIN, fresh = !store.set;
    const whole = (name, label, least, most, value) => `<label>${label}<input type="number" name="${name}" min="${least}" max="${most}" value="${value}" inputmode="numeric"></label>`;
    const time = (name, label, value) => `<label>${label}<input type="time" name="${name}" value="${clock(value)}"></label>`;
    const rows = `<p class="small">In the order they come to eat. WasteLens corrects the numbers after every lunch. You can also paste a list, with a line such as "Class 1, 22" for each group.</p>
      <ol id="rows">${s.groups.map(groupRow).join('')}</ol><button type="button" data-do="addgroup">Add a group</button>`;
    // On a Saturday or a Sunday most kitchens know their Mondays better.
    const free = [0, 6].includes(new Date().getDay());
    const ask = free ? new Date(Date.parse(today() + 'T12:00:00Z') + (new Date().getDay() ? 2 : 1) * DAY).toISOString().slice(0, 10) : today();
    const open = s.days ?? (fresh ? [1, 2, 3, 4, 5, new Date().getDay()] : [0, 1, 2, 3, 4, 5, 6]);
    const days = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]]
      .map(([name, n]) => `<label><input type="checkbox" name="days" value="${n}"${open.includes(n) ? ' checked' : ''}> ${name}</label>`).join('');
    const weeks = Kitchen.backdate(Array(Live.RULE.recent).fill(0), ask).reverse().map(r => `<label>${new Date(r.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}<input type="number" name="past" data-date="${r.date}" min="1" max="${MOST}" inputmode="numeric"></label>`).join('');
    $('#scene').dataset.html = 'form';
    $('#scene').innerHTML = `<form id="form" novalidate data-each="${s.groups[0].size}"><h2>${fresh ? 'Or set up your own kitchen' : 'Your kitchen'}</h2>
      <div class="fields three">${whole('tray', 'People one tray feeds', 1, 500, s.tray)}${whole('cook', 'Minutes to heat a tray', 1, 240, s.cook)}
        ${whole('oven', 'Trays the oven takes', 1, 60, s.oven)}${whole('spare', 'Minutes to spare', 0, 30, s.spare ?? Live.RULE.spare)}
        ${time('open', 'Doors open', s.open)}${time('close', 'Last group is served at', s.close)}</div>
      <p class="small">Minutes to spare: how much earlier than the last moment WasteLens calls a tray. The last group is served earlier than the room closes. A tray can also be a pot of rice: how many people it feeds, and how long it cooks. If a meal has a main dish and a hot side in separate trays, count the two as one tray, and heat both when it calls.</p>
      ${fresh ? `<div class="fields three">${whole('many', 'Groups that come to eat', 1, 80, s.groups.length)}${whole('each', 'People in a group, about', 1, 2000, s.groups[0].size)}</div>
      <details id="names"><summary>Give each group its own name and number</summary>${rows}</details>
      <fieldset class="weeks"><legend>How many people came on your last ${Stage.dayName(ask)}s? Fill in at least ${Live.RULE.least}. If you don't know, leave them all empty.</legend>${weeks}</fieldset>` : `<h3>Your groups</h3>${rows}`}
      <fieldset class="weekdays"><legend>Days with lunch</legend>${days}</fieldset>
      <label class="tickline"><input type="checkbox" name="daily"${s.daily ? ' checked' : ''}> Count at every lunch. This saves more food, but you tap nearly every day. Without it, WasteLens asks you only on quiet days.</label>
      <p id="oops" class="oops" role="alert"></p><button class="solid">Save my kitchen</button></form>`;
  }
  function minutes(text) {
    const m = /^(\d{1,2}):(\d\d)$/.exec(text);
    return m ? +m[1] * 60 + +m[2] : NaN;
  }
  function submit(f) {
    const v = name => f.elements[name].value.trim(), bad = (name, text) => oops(text, f.elements[name]);
    for (const e of f.elements) e.removeAttribute('aria-invalid');
    oops('');
    const s = { tray: +v('tray'), cook: +v('cook'), oven: +v('oven'), spare: number(v('spare')), open: minutes(v('open')), close: minutes(v('close')) };
    const whole = (n, least, most) => Number.isInteger(n) && n >= least && n <= most;
    if (!whole(s.tray, 1, 500)) return bad('tray', 'People one tray feeds must be a whole number from 1 to 500.');
    if (!whole(s.cook, 1, 240)) return bad('cook', 'Minutes to heat a tray must be a whole number from 1 to 240.');
    if (!whole(s.oven, 1, 60)) return bad('oven', 'Trays the oven takes must be a whole number from 1 to 60.');
    if (!whole(s.spare, 0, 30)) return bad('spare', 'Spare minutes must be a whole number from 0 to 30.');
    if (Number.isNaN(s.open)) return bad('open', 'Write when the doors open, like 12:00.');
    if (Number.isNaN(s.close)) return bad('close', 'Write when the last group is served, like 13:15.');
    if (!(s.close - s.open >= 15)) return bad('close', 'The last group must be served at least 15 minutes after the doors open.');
    if (f.elements.daily.checked) s.daily = true;
    const days = [...f.querySelectorAll('[name=days]:checked')].map(e => +e.value);
    if (!days.length) return oops('Tick at least one day with lunch.', $('[name=days]'));
    if (days.length < 7) s.days = days;
    if (store.set?.french) s.french = true;
    if (f.elements.many && !whole(+v('many'), 1, 80)) return bad('many', 'Groups that come to eat must be a whole number from 1 to 80.');
    if (f.elements.each && !whole(+v('each'), 1, 2000)) return bad('each', 'People in a group must be a whole number from 1 to 2,000.');
    s.groups = groupRows().map((g, i) => ({ name: g.name.trim() || 'Group ' + (i + 1), size: number(g.size) }));
    const wrong = s.groups.findIndex(g => !whole(g.size, 1, 2000));
    if (wrong >= 0) {
      if (f.elements.many) $('#names').open = true;
      return oops(`How many people are usually in ${s.groups[wrong].name}? Write a whole number from 1 to 2,000.`, $('#rows').children[wrong].querySelector('[name=gsize]'));
    }
    if (!whole(s.groups.length, 1, 80)) return oops('Add between 1 and 80 groups.', $('[data-do=addgroup]'));
    const boxes = [...f.querySelectorAll('[name=past]')], filled = boxes.filter(e => e.value.trim() || e.validity.badInput);
    if (filled.length) {
      const wrong = filled.find(e => !whole(number(e.value), 1, MOST));
      if (wrong) return oops(`Write a whole number from 1 to ${num(MOST)}, or leave this box empty.`, wrong);
      if (filled.length < Live.RULE.least) return oops(`Fill in at least ${Live.RULE.least} of these, or leave them all empty.`, boxes.find(e => !e.value));
      const past = filled.map(e => +e.value), usual = Live.middle(past), far = filled.find(e => Kitchen.far(+e.value, usual));
      if (far && f.dataset.odd !== past.join()) {
        f.dataset.odd = past.join();
        return oops(`Is ${num(+far.value)} right? The others are about ${num(usual)}. If it is right, save again.`, far);
      }
      store.log = filled.map(e => ({ date: e.dataset.date, n: +e.value, typed: true })).reverse();
    }
    const was = store.set, d = store.day;
    // What WasteLens learned about the groups stays true if they are still the same groups.
    if (was && s.groups.every((g, i) => was.groups[i]?.name === g.name)) s.swing = was.swing;
    store.set = s;
    if (!was || d?.date !== today()) store.day = null;
    else if (!d.saved) {
      store.day = Kitchen.move(d, was, s);
      const free = !serves(today());
      if (free || d.free) Object.assign(store.day, { off: free, free });
    }
    view = '';
    pick = null;
    save();
    draw(true);
    top();
  }

  // ---- What the cook types ----

  // Meals for today. A number that makes no sense stops the lunch from opening.
  function meals() {
    const f = $('#meals'), n = +f.value, d = store.day;
    if (!count(n) || !n) {
      d.typed = f.value;
      draw();
      oops(MEALS, $('#meals'));
      return false;
    }
    const m = store.log.map(r => r.meals).filter(Boolean).slice(-Live.RULE.recent), u = m.length ? Live.middle(m) : usual();
    if (slip(f, n, n !== d.meals && Kitchen.far(n, u), `Is ${num(n)} right? On other days it was about ${num(u)}.`)) return false;
    if (n !== d.meals || d.typed != null) {
      d.meals = n;
      d.hot = d.asking = null;
      delete d.typed;
      f.removeAttribute('aria-invalid');
      oops('');
    }
    return true;
  }
  const changed = {
    meals(f) {
      if (!meals()) return;
      f.defaultValue = f.value;
      save();
      draw();
    },
    // How many people the school expects today, if somebody counted. An empty box means that nobody did.
    expect(f, n) {
      const none = f.value.trim() === '';
      if (!none && (!count(n) || !n || people(f, n, usual(present())))) return;
      f.defaultValue = f.value;
      store.day.expect = none ? null : n;
      store.day.hot = null;
      save();
      draw();
    },
    // Any number for a group, for those that are far from their usual size.
    count(f, n) {
      const i = pick;
      if (i == null || !count(n)) return;
      f.defaultValue = f.value;
      if (Kitchen.odd(n, Kitchen.progress(store.set, store.day.events)[i].size)) {
        odd = n;
        return draw();
      }
      pick = strip = odd = null;
      push({ k: 'ate', i, n });
      $(`[data-group="${i}"]`)?.focus({ preventScroll: true });
    },
    // The paper card: how many ate today, or on the day before.
    ate(f, n) {
      const d = store.day;
      if (!count(n) || !n || people(f, n, usual(present()))) return;
      f.defaultValue = f.value;
      paper = false;
      store.day = { date: d.date, meals: d.meals, events: [], owed: d.owed, saved: saveCount(n, { ...d, here: Kitchen.present(store.set, d.events) }) };
      save();
      draw();
    },
    owed(f, n) {
      const d = store.day, { rest, meals } = d.owed;
      if (n === 0 && !rest) return actions.nolunch();
      if (!count(n) || rest && n >= meals) return;
      if (rest ? leftover(f, n, meals, usual(d.owed.here)) : people(f, n, usual(d.owed.here))) return;
      f.defaultValue = f.value;
      saveCount(rest ? meals - n : n, d.owed);
      d.owed = d.hot = null;
      save();
      draw();
    },
    left(f, n) {
      if (n < 0) {
        f.value = f.defaultValue;
        return oops('Write 0 or more.', f);
      }
      const most = Kitchen.finish(store.set, store.log, store.day).heated;
      if (n > most) {
        f.value = f.defaultValue;
        return oops(`Only ${num(most)} meals were heated, so no more than ${num(most)} can be left.`, f);
      }
      if (leftover(f, n, most, usual(present()))) return;
      // The taps and the leftovers cannot both be right. When the cold trays may have been counted too, that is asked further down.
      const e = Kitchen.finish(store.set, store.log, { ...store.day, left: n, sure: false }), gone = most - n;
      const wrong = e.told && !e.mixed && e.came - gone >= Math.max(8, .08 * e.came);
      if (slip(f, n, wrong, `Is ${num(n)} right? You tapped ${num(e.came)} people, but then only ${num(gone)} meals are gone.`)) return;
      store.day.sure = false;
      answer(f, 'left', Number.isNaN(n) ? null : n);
    },
    dry(f, n) {
      if (n < 0) {
        f.value = f.defaultValue;
        return oops('Write 0 or more.', f);
      }
      const u = usual(present());
      if (count(n) && !slip(f, n, n > 20 && n > u / 4, `Did ${num(n)} people get no lunch? Usually about ${num(u)} eat here.`)) answer(f, 'dry', n);
    },
    // A past lunch that was saved with a wrong number.
    mend(f, n) {
      if (!count(n) || !n || people(f, n, usual(1, mend))) return;
      store.log = Kitchen.correct(store.log, mend, n);
      const row = store.log.find(r => r.date === mend);
      if (store.day?.saved?.date === mend) store.day.saved = row;
      mend = null;
      save();
      draw();
    },
  };
  function answer(f, name, value) {
    if (value != null && typeof value === 'number' && !count(value)) return;
    store.day[name] = value;
    f.defaultValue = f.value;
    save();
    draw();
  }

  // ---- What the cook taps ----

  function tapGroup(i) {
    const g = Kitchen.progress(store.set, store.day.events)[i];
    strip = odd = null;
    pick = pick === i && g.state !== 'todo' ? null : i;
    // Once the practice has shown how, it writes the number itself. Then the sheet must not cover the other groups.
    const n = real && taught() ? CAME[i] : null;
    if (phase() !== 'before' && g.state === 'todo') {
      if (n != null) pick = null;
      return push({ k: 'ate', i, n });
    }
    decide();
    draw();
  }
  function openDoors(all) {
    const s = store.set, d = store.day, trays = Math.ceil(d.meals / s.tray);
    if (!meals()) return;
    draw();
    if (real) d.clock = s.open;
    let t = s.open;
    if (!real) {
      t = minute();
      if (t > s.close - 5 || t < s.open - 60) return oops(`It is ${clock(t)}, and your lunch runs from ${clock(s.open)} to ${clock(s.close)}. Come back then, change your times, or practise first.`);
      // Not every load was in, or not for long enough: ask what is hot, instead of guessing. The first answer is what was confirmed.
      const load = Kitchen.firstLoads(s, store.log, d, t);
      const baking = load.ready > t + Kitchen.SLACK ? load.baking : 0;
      if (all) d.asking = load.hot;
      // Every load was confirmed and only the last one is still in the oven: there is nothing to ask.
      else if (d.asking == null && baking && load.put === load.count) d.asking = load.done - baking;
      if (d.asking == null && (load.put < load.count || baking)) {
        d.wanted = load.hot;
        d.asking = load.done - baking;
        if (!load.put && load.behind) d.asking = Math.min(load.hot, Kitchen.plan(s, store.log, d).hotBy(d.since, t));
        save();
        return draw();
      }
      if (d.asking != null) {
        // A load that is still in the oven is not hot, but nobody has to call it either.
        const inside = Math.max(0, Math.min(baking, load.done - d.asking));
        const was = d.alone;
        d.cold = trays - d.asking;
        d.asking = null;
        if (inside) d.events.push({ t: d.loadedAt, k: 'in', n: inside });
        d.alone = Kitchen.alone(s, store.log, { ...d, cold: d.cold - inside });
        d.moved = was != null && was !== d.alone;
      }
      wake();
    }
    begin(Math.floor(t));
    pick = null;
    save();
    draw(true);
  }
  function moreTrays(by) {
    const d = store.day, all = Math.ceil(d.meals / store.set.tray);
    if (d.asking != null) d.asking = Math.max(0, Math.min(all, d.asking + by));
    else d.hot = Math.max(1, Math.min(all, all - d.cold + by));
    save();
    draw();
  }
  function undo() {
    const events = store.day.events, base = store.day.base ?? 0;
    while (events.length > base && !own(events.at(-1))) events.pop();
    const last = events.length > base ? events.pop() : null;
    while (last?.k === 'out' && events.at(-1)?.k === 'out' && events.at(-1).t === last.t) events.pop(); // a whole load
    store.day.checked = minute();
    pick = null;
    decide();
    save();
    draw();
  }
  function saveLunch() {
    const s = store.set, d = store.day;
    if (doubt && doubt.id !== 'mend') return oops(`Say first whether ${num(doubt.n)} is right.`, $('[data-do=yes]'));
    for (const id of ['left', 'dry']) {
      const f = $('#' + id), n = number(f.value);
      if (f.value !== f.defaultValue && count(n)) d[id] = n;
    }
    if (blind(d)) return oops('Write how many hot meals are left over. Without that number, this lunch teaches nothing.', $('#left'));
    const r = Kitchen.finish(s, store.log, d);
    if (r.cook > s.cook && !d.keep) return oops(`Say first why a tray took ${r.cook} minutes.`, $('#keep input'));
    store.log = store.log.filter(x => x.date !== d.date).concat(r.row);
    if (d.keep === 'yes') s.cook = r.cook;
    Object.assign(s, Kitchen.sizes(s, d));
    store.day = { date: today(), meals: d.meals, events: [], saved: r.row };
    pick = null;
    lock?.release();
    lock = null;
    save();
    draw(true);
  }
  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff' + Kitchen.csv(store.log)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wastelens-lunches.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  // Loads that are in: n of them, the last one on time or just now.
  function confirm(n, onTime) {
    const s = store.set, d = store.day, now = minute(), load = Kitchen.firstLoads(s, store.log, d, now);
    const due = load.next + (n - load.put - 1) * s.cook;
    set({ before: { loaded: d.loaded, loadedAt: d.loadedAt }, loaded: n, loadedAt: onTime || now - due <= Kitchen.SLACK ? due : now });
  }
  // Back to the question how many trays are hot, also when the doors were opened a moment ago.
  function recount() {
    const s = store.set, d = store.day;
    if (d.open != null) {
      d.events = d.events.slice(0, d.base).filter(e => e.k !== 'in');
      d.open = d.moved = null;
      d.shown = 'doors';
    }
    d.cold = d.hot == null ? Kitchen.plan(s, store.log, d).cold : Math.ceil(d.meals / s.tray) - d.hot;
    const load = Kitchen.firstLoads(s, store.log, d, minute());
    d.wanted = load.hot;
    d.asking = (load.count - 1) * s.oven; // the first answer: all but the last load
    pick = null;
    save();
    draw(true);
  }
  // Some buttons ask twice, because they cannot be undone.
  function twice(b, question) {
    if (b.dataset.sure) return true;
    b.dataset.sure = 1;
    b.textContent = question;
    return false;
  }
  // Each button does one of these. set() changes today's lunch and draws it.
  const set = change => {
    Object.assign(store.day, change);
    save();
    draw();
  };
  const actions = {
    practise,
    leave,
    addgroup() {
      const list = groupRows();
      groupRows([...list, { name: unused(list), size: list.at(-1)?.size || 22 }]);
      $('#rows').lastElementChild.querySelector('input').select();
    },
    ungroup(b) {
      const at = [...$('#rows').children].indexOf(b.closest('li'));
      groupRows(groupRows().filter((_, i) => i !== at));
      $('[data-do=addgroup]').focus();
    },
    change() { view = 'set'; $('#scene').dataset.html = ''; draw(true); top(); },
    cancel() { view = ''; draw(true); top(); },
    again(b) {
      if (store.day.saved.date === today() && !twice(b, 'This replaces what you saved today. Press again.')) return;
      newDay();
      save();
      draw(true);
    },
    // Before lunch
    open: () => openDoors(false),
    planned: () => openDoors(true),
    shut: () => set({ asking: null }),
    hotless: () => moreTrays(-1),
    hotmore: () => moreTrays(1),
    // A tap within two minutes counts as on time. Later the cook says when the trays went in.
    loaded: b => confirm(+b.dataset.n, false),
    since: b => confirm(+b.dataset.n, true),
    unload: () => set({ loaded: store.day.before.loaded, loadedAt: store.day.before.loadedAt, before: null, shown: null }),
    off() { set({ off: true, free: false }); top(); },
    on() { set({ off: false, free: false, shown: null }); top(); },
    nolunch: () => set({ owed: null, hot: null }),
    // The last lunch, as it was tapped.
    keepold() {
      const { row } = store.day.owed;
      store.log = store.log.filter(x => x.date !== row.date).concat(row).sort((a, b) => (a.date < b.date ? -1 : 1));
      set({ owed: null, hot: null });
    },
    recount: () => recount(),
    time() { early = 0; set({ timing: minute() }); },
    untimed() { early = 0; set({ timing: null }); },
    timed() {
      // Two quick taps, or a tray that was forgotten, must not teach a wrong time.
      const took = Math.ceil(minute() - store.day.timing);
      early = took < LEAST ? Math.max(1, took) : 0;
      if (early) return draw();
      if (took <= 240) {
        store.set.cook = took;
        store.day.hot = null;
      }
      set({ timing: null });
    },
    card() { paper = true; set({ paper: true }); $('.card h2')?.scrollIntoView({ block: 'nearest' }); },
    nocard() { paper = false; set({ paper: false }); },
    french() {
      store.set.french = !store.set.french;
      save();
      draw();
    },
    print: () => print(),
    // The groups
    away() { if (phase() === 'before') store.day.hot = null; push({ k: 'away', i: pick }); },
    back() {
      const i = pick, g = Kitchen.progress(store.set, store.day.events)[i];
      if (phase() === 'before') store.day.hot = null;
      if (g.state === 'done') pick = null;
      push({ k: 'back', i });
    },
    n(b) {
      const i = pick;
      push({ k: 'ate', i, n: +b.dataset.n });
      pick = strip = odd = null;
      draw();
      $(`[data-group="${i}"]`)?.focus({ preventScroll: true });
    },
    less: () => slide(-10),
    more: () => slide(10),
    // During lunch
    in: b => push({ k: 'in', n: +b.dataset.n }),
    no: () => push({ k: 'no' }),
    one: () => push({ k: 'in', n: 1 }),
    out(b) {
      const [first, ...rest] = b.dataset.i.split(',').map(Number), t = minute();
      // No tray is hot so soon. Without this, cold trays would count as hot meals after a slip of the finger.
      const age = Math.max(0, Math.floor(t - model(t).loads[first].from));
      if (age < Math.max(LEAST, store.set.cook / 3) && !twice(b, `Hot after ${many(age, 'minute')}? Tap again if it is`)) return;
      for (const i of rest) store.day.events.push({ t, k: 'out', i });
      push({ k: 'out', i: first });
    },
    undo,
    slow: () => set({ slow: true, keep: 'yes' }),
    quick: () => set({ slow: false, keep: 'no' }),
    over() { pick = null; store.day.over = true; save(); draw(true); },
    later() { store.day.close = Math.min(store.set.close + 120, ends() + 10); decide(); set({}); },
    sooner() { store.day.close = sooner(); decide(); set({}); },
    resume() {
      if (minute() >= ends()) store.day.close = Math.ceil(minute()) + 10;
      store.day.over = false;
      store.day.checked = minute();
      decide();
      save();
      draw(true);
    },
    sound: () => set({ quiet: true }),
    // A number that looked wrong is right.
    yes() {
      const f = $('#' + doubt.id);
      doubt.sure = true;
      changed[f.id](f, doubt.n);
    },
    // Past lunches
    mend(b) { doubt = null; mend = b.dataset.date; draw(); $('#mend')?.focus(); },
    mended() { doubt = mend = null; draw(); },
    unlog(b) {
      if (!twice(b, 'Press again to remove it')) return;
      store.log = store.log.filter(r => r.date !== mend);
      if (store.day?.saved?.date === mend) newDay();
      doubt = mend = null;
      save();
      draw(true);
    },
    loud() { store.day.quiet = false; Stage.unlock(); Stage.ring(); set({}); },
    ring: () => Stage.ring(),
    // After lunch
    unmix: () => set({ left: Math.max(0, store.day.left - Kitchen.finish(store.set, store.log, store.day).cold * store.set.tray) }),
    sure: () => set({ sure: true }),
    save: saveLunch,
    csv: download,
    drop(b) {
      if (twice(b, 'Press again to throw it away')) actions.nolunch();
    },
    erase(b) {
      if (!twice(b, 'Press again to erase your kitchen and every past lunch')) return;
      try { localStorage.removeItem(KEY); } catch {}
      store = { set: null, log: [], day: null };
      view = '';
      pick = null;
      $('#scene').dataset.html = '';
      draw(true);
    },
  };
  function slide(by) {
    const size = Kitchen.progress(store.set, store.day.events)[pick].size;
    strip = Math.max(0, (strip ?? Math.max(0, size - 6)) + by);
    draw();
  }

  document.addEventListener('submit', e => {
    e.preventDefault();
    submit(e.target);
  });
  document.addEventListener('change', e => {
    const f = e.target;
    if (f.name === 'keep' || f.name === 'fate') answer(f, f.name, f.value);
    else if (f.name === 'many' || f.name === 'each') spread(f.form);
    else if (Object.hasOwn(changed, f.id)) changed[f.id](f, Math.round(number(f.value)));
  });
  // A list of groups copied from somewhere else fills all the rows.
  document.addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text').trim() ?? '';
    if (e.target.name !== 'gname' || !text.includes('\n')) return;
    e.preventDefault();
    let read = Kitchen.readGroups(text);
    if (read.fixed) read = Kitchen.readGroups(read.fixed);
    if (read.groups?.length) {
      oops('');
      groupRows(read.groups);
    }
    else oops(`Write "${read.line.slice(0, 30)}" as a name, a comma and the usual number, like: Class 1, 22`, e.target);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    // The page changes under the thumb after a tap. A second tap that comes too fast was meant for what was there before: on the panel
    // any tap, elsewhere one on the same spot. Buttons that count up and down may be tapped fast.
    const soon = e.timeStamp - tapped < 700;
    if (['less', 'more'].includes(b.dataset.do) && e.timeStamp - opened < 700) return; // the box has just opened under the finger
    if (!['hotless', 'hotmore', 'less', 'more'].includes(b.dataset.do)) {
      if (!b.form && e.detail && e.timeStamp - spot.t < 700 && Math.hypot(e.clientX - spot.x, e.clientY - spot.y) < 40) return;
      spot = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    }
    if (b.dataset.group != null) {
      if (soon) return;
      opened = e.timeStamp;
      return tapGroup(+b.dataset.group);
    }
    if (!b.dataset.do) return;
    if (store.day && !quiet()) Stage.unlock();
    if (b.closest('#acts')) {
      if (soon) return;
      if (!['hotless', 'hotmore'].includes(b.dataset.do)) tapped = e.timeStamp;
    }
    actions[b.dataset.do](b);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tried = -1e9;
    if (!real && phase() === 'live') wake();
    if (phase() === 'set') return;
    decide();
    save();
    draw();
  });
  // The same kitchen open in a second window: both show what was tapped last.
  addEventListener('storage', e => {
    if (e.key !== KEY || real) return;
    try {
      store = { set: null, log: [], day: null, ...JSON.parse(e.newValue || '{}') };
      kept = e.newValue || '';
    } catch {
      return;
    }
    draw();
  });
  addEventListener('resize', () => draw());
  setInterval(tick, 1000);
  if (phase() === 'live') wake();
  decide();
  draw();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
