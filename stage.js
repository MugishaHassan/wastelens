'use strict';
// What the replay, the challenge and My kitchen share: the words on the call panel, the trays and the forecast.
const StageLive = typeof module !== 'undefined' ? require('./live.js') : Live;
const Stage = (() => {
  const WARN = .5;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const $ = (s, e = document) => e.querySelector(s);
  const clock = m => {
    m = Math.floor(m + 1e-9);
    return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  const num = n => Math.round(n).toLocaleString('en');
  const many = (n, one, more = one + 's') => num(n) + ' ' + (n === 1 ? one : more);
  const dayName = d => DAYS[new Date(d + 'T12:00:00Z').getUTCDay()];
  const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // "AGENETS|M/E" is how the city writes it: school, then nursery (M), primary (E) or both.
  const school = s => {
    const [a, b] = s.split('|');
    const name = a.toLowerCase()
      .replace(/(^|[\s/'-])(\p{L})/gu, (m, x, y) => x + y.toUpperCase())
      .replace(/(?<=\S )(De|Du|Des|D')(?=[ \p{L}])/gu, m => m.toLowerCase())
      .replace('Reformes', 'Réformes');
    return name + ({ M: ', nursery', E: ', primary' }[b] || '');
  };

  // The first call, before the doors open.
  // past: earlier lunches, {n, meals}. away: how many groups are away. more: today's order is bigger than theirs, so more people are expected.
  // ready: the doors are about to open, and the first trays are hot already.
  function first(k, past, p, who = 'lunches', away = 0, group = ['group', 'groups'], ready = false) {
    const hot = Math.ceil(p.first / k.tray);
    const counts = past.map(r => r.n);
    const low = Math.min(...counts);
    const high = Math.max(...counts);
    const more = past.length && Math.min(...StageLive.expect(past, k.meals)) > low;
    const gone = (away ? ` ${many(away, ...group)} ${away === 1 ? 'is' : 'are'} away today.` : '') + (k.told ? ` The school expects ${num(k.told)} today.` : '');
    const fed = `Your last ${counts.length} ${who} fed ${num(low)} to ${num(high)} people${more ? ', and more meals are ordered today' : ''}.${gone}`;
    // The last lunches on any day count too. Without this, the plan would look too low for the numbers beside it.
    const calm = (p.lately || []).filter(x => x <= -.15).length;
    const lull = calm ? ` ${calm === 1 ? 'One of your last lunches was' : 'Your last lunches were'} quieter than usual, and today may be too.` : '';
    // The first trays may be fewer than ever came. That is no mistake: the others can still go in during lunch.
    const less = !away && p.first < low;
    if (p.cold)
      return {
        fed,
        tone: 'cold',
        title: ready ? `${many(hot, 'tray')} hot. Keep ${num(p.cold)} cold.` : `Heat ${many(hot, 'tray')}. Keep ${num(p.cold)} cold.`,
        why: `${fed}${lull} ${less ? `The ${p.cold === 1 ? 'cold tray' : num(p.cold) + ' cold trays'} can still go in once you see how many come.`
          : `So only ${hot === 1 ? '1 tray is' : `${num(hot)} trays are`} almost sure to be needed.`}`,
      };
    const why = {
      new: 'WasteLens holds nothing back until it knows 5 past lunches.',
      slow: 'A tray takes too long to heat once this lunch has started.',
      big: 'There are too few trays to hold one back.',
    };
    const all = hot === 1 ? ['The tray is hot', 'Heat the tray'] : [`All ${many(hot, 'tray')} are hot`, `Heat all ${many(hot, 'tray')}`];
    return { fed: past.length ? fed : '', tone: 'hot', title: all[ready ? 0 : 1], why: why[p.why] ?? fed + ' So every tray may be needed'
      + (p.tight ? ', and that may not be enough. Get your backup meals ready.' : '. Nobody has to tap during lunch.') };
  }

  // The call during lunch. c comes from Live.ask.
  function words(k, c, cold) {
    if (c.say === 'start') {
      let why = `This is the last safe minute. A tray needs ${k.cook} minutes and lunch ends at ${clock(k.close)}.`;
      if (!c.due)
        why = `${num(c.low)} to ${num(c.high)} people will probably eat, and ${num(c.cooked)} meals are heated. There is no reason to wait.`;
      else if (c.empty)
        why = `On a busy day the hot food runs out at ${clock(c.out)}, and a tray needs ${k.cook} minutes.`;
      else if (c.want > k.oven)
        why = `Up to ${c.want} more trays may be needed and the oven takes ${k.oven} at a time, so the first ones go in now.`;
      if (c.want > c.n && c.want <= k.oven)
        why += ` ${num(c.want - c.n)} more may follow.`;
      return { tone: 'hot', title: `Heat ${many(c.n, 'tray')} now`, why };
    }
    if (c.say === 'stop')
      return {
        tone: 'cold',
        title: `Keep the last ${cold === 1 ? 'tray' : cold} cold`,
        why: 'Enough is hot for everyone still to come.',
        done: true,
      };
    // Nothing can be heated any more, and it is probably not enough. Said at one chance in five, half of these warnings were wrong.
    if (c.need >= WARN && (c.say === 'late' || c.say === 'none'))
      return {
        tone: 'hot',
        warn: true,
        title: 'Food may run out',
        why: (c.say === 'late' ? 'It is too late to heat another tray.' : `Every tray is in, and more than ${num(k.meals)} people may come.`)
          + ' Get your backup meals ready, or serve smaller portions.',
        done: true,
      };
    if (c.say === 'late')
      return {
        tone: 'cold',
        title: `${many(cold, 'tray')} ${cold === 1 ? 'stays' : 'stay'} cold`,
        why: 'Too late to heat more before lunch ends.',
        done: true,
      };
    if (c.say === 'none')
      return { tone: 'cold', title: 'All trays are in', why: 'You can stop tapping. Nothing is left to decide.', done: true };
    return c.want
      ? {
        tone: 'cold',
        title: 'Wait',
        why: `If the line stays like this, ${c.want === 1 ? '1 more tray goes' : `the first of ${c.want} more trays goes`} in by ${clock(c.by)}.`,
        by: c.by,
      }
      : { tone: 'cold', title: 'Wait', why: 'What is hot looks like enough. The next class will tell.' };
  }

  // One field of the paper card.
  const limit = n => n == null ? 'too late' : n === Infinity ? 'keep cold' : n < 0 ? 'now' : `over ${num(n)}`;

  // Every tray of the day, in the order they are used. The odd-sized one is heated first.
  function trays(meals, tray, held) {
    const first = meals - held * tray, n = Math.ceil(first / tray);
    return Array.from({ length: n + held }, (_, i) => i === n - 1 && first % tray ? first % tray : tray);
  }

  // f: {ready: trays that are hot or eaten, oven: [progress 0..1], stock: hot meals on the counter, over}
  function paint(ol, sizes, f) {
    if (ol.childElementCount !== sizes.length)
      ol.innerHTML = sizes.map(() => '<li><i></i></li>').join('');
    let served = sizes.slice(0, f.ready).reduce((a, b) => a + b, 0) - f.stock;
    sizes.forEach((size, i) => {
      const li = ol.children[i];
      let state, fill = 1;
      if (i < f.ready) {
        const eaten = Math.min(size, Math.max(0, served));
        served -= eaten;
        fill = (size - eaten) / size;
        state = fill <= 0 ? 'empty' : f.over ? 'left' : 'hot';
      } else if (i < f.ready + f.oven.length) {
        state = 'oven';
        fill = f.oven[i - f.ready];
      }
      else
        state = i < f.ready + f.oven.length + (f.next || 0) ? 'next' : 'cold'; // next: will be heated before lunch
      if (li.className !== state)
        li.className = state;
      li.firstChild.style.setProperty('--fill', Math.round(fill * 100) + '%');
    });
  }

  // How many will eat (a range that narrows as classes come) against how many meals are hot or in the oven.
  function chart(box, { open, close, meals, points, truth, at }) {
    const W = Math.max(300, box.clientWidth || 720);
    const H = W < 520 ? 210 : 240;
    const L = 40;
    const R = W < 520 ? 142 : 158;
    const T = 14;
    const B = 26;
    const known = points.filter(p => p.high != null);
    const lows = known.map(p => p.low);
    const top = Math.ceil(Math.max(meals, ...known.map(p => p.high)) / 50) * 50;
    const base = Math.max(0, Math.floor((Math.min(points[0].cooked, ...lows) - 10) / 50) * 50);
    const x = t => L + (W - L - R) * (t - open) / (close - open);
    const y = v => T + (H - T - B) * (1 - (v - base) / (top - base));
    const f = v => v.toFixed(1);
    const path = (a, g) => a.map((p, i) => (i ? 'L' : 'M') + f(x(p.t)) + ' ' + f(y(g(p)))).join('');
    const gap = (top - base) / 50 > 5 ? 100 : 50, ticks = [];
    for (let v = Math.ceil(base / gap) * gap; v <= top; v += gap)
      ticks.push(v);
    const hours = [];
    for (let t = Math.ceil(open / 15) * 15; t <= close; t += W < 520 ? 30 : 15)
      hours.push(t);
    let step = '';
    points.forEach((p, i) => {
      step += i ? `H${f(x(p.t))}V${f(y(p.cooked))}` : `M${f(x(p.t))} ${f(y(p.cooked))}`;
    });
    const last = points[points.length - 1], end = x(last.t), view = known[known.length - 1];
    const names = [{ v: meals, n: `${num(meals)} ordered`, c: 'ref' }, { v: last.cooked, n: `${num(last.cooked)} heated`, c: 'hot' }];
    if (truth != null)
      names.push({ v: truth, n: `${num(truth)} ate`, c: 'ink' });
    else if (view)
      names.push({ v: view.likely, n: `${num(view.low)} to ${num(view.high)} will eat`, c: 'ink' });
    names.sort((a, b) => b.v - a.v);
    names.forEach((n, i) => {
      n.y = Math.max(y(n.v), i ? names[i - 1].y + 16 : T);
    });
    for (let i = names.length - 1, m = H - B; i >= 0; i--) {
      names[i].y = Math.min(names[i].y, m);
      m = names[i].y - 16;
    }
    const line = (name, d) => `<path class="${name}" d="${d}"/>`;
    const text = (name, x, y, words, side = 'start') => `<text class="${name}" x="${f(x)}" y="${f(y)}" text-anchor="${side}">${words}</text>`;
    const back = known.slice().reverse().map(p => 'L' + f(x(p.t)) + ' ' + f(y(p.low))).join('');
    const label = n => {
      const e = n.c === 'ref' ? W - R : end;
      return line('lead', `M${f(e + 7)} ${f(y(n.v))}L${f(e + 10)} ${f(n.y)}`)
        + `<rect class="key ${n.c}" x="${f(e + 14)}" y="${f(n.y - 1.5)}" width="10" height="3"/>`
        + text('name', e + 29, n.y + 4, n.n);
    };
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${ticks.map(v => line('grid', `M${L} ${f(y(v))}H${W - R}`) + text('tick', L - 8, y(v) + 4, v, 'end')).join('')}
      ${hours.map(t => text('tick', x(t), H - 6, clock(t), 'middle')).join('')}
      ${line('ref', `M${L} ${f(y(meals))}H${W - R}`)}
      ${known.length > 1 ? line('band', path(known, p => p.high) + back + 'Z') + line('likely', path(known, p => p.likely)) : ''}
      ${line('heated', step)}
      ${at != null ? line('cross', `M${f(x(at))} ${T}V${H - B}`) : ''}
      ${truth != null ? `<circle class="truth" cx="${f(end)}" cy="${f(y(truth))}" r="5"/>` : ''}
      ${names.map(label).join('')}
    </svg>`;
    return { time: px => Math.round(open + (px - L) / (W - L - R) * (close - open)) };
  }

  // Three beeps and a buzz, for a cook with full hands.
  let audio;
  const unlock = () => {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
    }
    catch {}
  };

  function ring() {
    try {
      unlock();
      for (let i = 0; i < 3; i++) {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .32;
        o.type = 'square';
        o.frequency.value = i === 2 ? 1175 : 880;
        g.gain.setValueAtTime(.0001, t);
        g.gain.exponentialRampToValueAtTime(.25, t + .02);
        g.gain.exponentialRampToValueAtTime(.0001, t + .24);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + .26);
      }
    }
    catch {}
    // Browsers refuse this until somebody has touched the page.
    if (navigator.userActivation?.hasBeenActive ?? true)
      navigator.vibrate?.([250, 120, 250, 120, 500]);
  }

  // A browser stays silent until somebody has touched the page.
  const heard = () => audio?.state === 'running';
  return { $, clock, num, many, dayName, longDate, school, first, words, limit, trays, paint, chart, ring, unlock, heard };
})();
if (typeof module !== 'undefined')
  module.exports = Stage;
