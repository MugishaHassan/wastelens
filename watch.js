'use strict';
// The front page: replay a real lunch, or run it yourself.
(() => {
  const { $, clock, num, many } = Stage;
  const K = { ...Trial.KITCHEN, open: 720, close: 720 + Trial.KITCHEN.minutes };
  const WAYS = { all: 'Heat everything first', low: 'Heat more when it looks low', live: 'WasteLens', you: 'You' };
  const HERE = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' };
  const date = (d, how) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', how);
  const table = (heads, rows) => `<tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}`;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const FIRST = REPLAY.lunches.find(l => l.date === REPLAY.first);
  let x; // the lunch: one row of the city's file
  let k; // its kitchen
  let line; // the made-up classes, and how many of each eat
  let film; // the same lunch cooked in each way, minute by minute
  let at = 0; // the minute on the screen
  let timer = 0;
  let slowly = false;
  let mine = null; // the lunch that the visitor runs
  let plot;
  // Everything the page shows about one minute.
  const snap = s => ({
    now: s.now,
    done: s.done,
    came: s.came,
    stock: s.stock,
    queue: s.queue.length,
    cold: s.cold,
    cooked: s.cooked,
    ready: Math.ceil(s.first / K.tray) + s.ovens.filter(o => o.out).length,
    oven: s.ovens.filter(o => !o.out).map(o => Math.max(.06, Math.min(1, (s.now - o.from) / K.cook))),
    say: s.say,
    began: s.began,
    over: s.over,
    low: s.view?.low,
    likely: s.view?.likely,
    high: s.view?.high,
  });
  function shoot(rule) {
    const s = Trial.start(x, rule, K, {}, line);
    if (rule === 'live')
      s.see();
    const frames = [snap(s)];
    while (!s.over) {
      s.step();
      frames.push(snap(s));
    }
    return { frames, end: s.result(), held: s.held };
  }

  // A call starts here: it was not on the screen a minute ago.
  const standing = f => f.say?.say === 'start' && !f.began;
  const called = i => {
    const F = film.live.frames;
    return i > 0 && standing(F[i]) && !standing(F[i - 1]);
  };

  function load(lunch) {
    stop();
    x = lunch;
    k = { ...K, meals: x.meals };
    line = Trial.sizes(x);
    film = {};
    for (const r of ['all', 'low', 'live'])
      film[r] = shoot(r);
    const base = line.shares, sum = base.reduce((a, b) => a + b, 0);
    line.usual = base.map(b => Math.round(b / sum * x.usual));
    const here = base.reduce((a, b, i) => a + (line.sizes[i] ? b : 0), 0) / sum;
    const p = Live.plan(k, Live.expect(x.past, x.meals, x.lately), here);
    const away = line.sizes.filter(n => !n).length;
    film.first = Stage.first(k, x.past, p, Stage.dayName(x.date) + 's', away, ['class', 'classes'], true);
    film.first.why = film.first.why.replace('Your last', 'The last').replace('your last', 'the last');
    $('#where').textContent = Stage.school(x.name) + ', ' + Stage.longDate(x.date);
    $('#facts').textContent = `${num(x.meals)} chilled meals, ${K.tray} to a tray. The oven takes ${K.oven} trays and needs ${K.cook} minutes.`;
    const o = REPLAY.others;
    $('#others').textContent = x.name === REPLAY.name && x.date === REPLAY.first
      ? ` In ${num(o.times)} other made-up lines for this day, heating more when it looks low ran out ${num(o.low)} times.`
        + ` With two trays in reserve it ran out ${num(o.eye)} times, and WasteLens ${o.live ? many(o.live, 'time') : 'never'}.`
      : '';
    // Which classes stayed away is a guess too, and here it decides the day.
    if (away && !mine) {
      const blind = Live.plan(k, Live.expect(x.past, x.meals, x.lately), 1);
      $('#others').textContent += ` That ${many(away, 'class', 'classes')} stayed away is also our guess, and WasteLens is told before lunch.`
        + (p.cold && !blind.cold ? ' Without that, it would have heated everything.' : '');
    }
    const i = x.name === REPLAY.name ? rows.findIndex(r => r.d.date === x.date) : -1;
    if (i >= 0)
      $('#facts').textContent += rows[i].held && !mine ? ' This is a quiet day. On most days WasteLens says before lunch: heat everything, nothing to tap.' : '';
    $('#line').innerHTML = line.sizes.map((n, i) => `<li><b>Class ${i + 1}</b><span></span></li>`).join('');
    const last = film.live.frames.length - 1;
    $('#marks').innerHTML = film.live.frames.map((f, i) => called(i) ? `<i style="left:${i / last * 100}%"></i>` : '').join('');
    $('#slide').max = last;
    paper();
    if (i >= 0)
      choose(i);
    if (mine)
      setup();
    else
      show(0);
  }

  // The same lunch with the paper card: what the cook would have written down, and which trays go in.
  function paper() {
    const classes = line.shares.map((size, i) => ({ name: 'Class ' + (i + 1), size, state: line.sizes[i] ? 'todo' : 'away' }));
    const c = Live.card(k, Live.expect(x.past, x.meals, x.lately), classes);
    $('#paper').hidden = !c.rows.length;
    let eaten = 0, trays = c.start;
    const rows = c.rows.map(r => {
      eaten += line.sizes[classes.findIndex(g => g.name === r.name)];
      const cells = r.limits.map((limit, j) => {
        const goes = j === trays && limit != null && eaten > limit;
        if (goes)
          trays++;
        const rule = Stage.limit(limit);
        return `<td${goes ? ' class="goes"' : ''}>${rule}${goes ? ':<br>goes in' : ''}</td>`;
      }).slice(c.start);
      return `<tr><th scope="row">${r.name}</th><td class="pen">${eaten}</td>${cells.join('')}</tr>`;
    });
    const heads = ['After', 'Eaten so far', ...c.rows[0]?.limits.map((_, i) => 'Cold tray ' + (i + 1)).slice(c.start) ?? []];
    $('#paper-card').innerHTML = `<tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr>${rows.join('')}`;
  }

  function ways(rows) {
    const box = $('#ways'), names = Object.keys(rows);
    if (box.dataset.rows !== names.join())
      box.innerHTML = `<div class="heads" role="row"><span role="columnheader">Trays</span>
        <span role="columnheader" id="h-left"></span><span role="columnheader" id="h-out"></span></div>`
        + names.map(n => `<div class="way ${n}" role="row"><div class="tag" role="rowheader">${WAYS[n]}<small></small></div>
          <ol class="trays" aria-hidden="true"></ol><p role="cell"><b></b><span></span></p><p role="cell"><b></b><span></span><i class="folk" aria-hidden="true"></i></p></div>`).join('');
    box.dataset.rows = names.join();
    const over = rows[names[0]].f.over;
    const heads = over ? ['Hot meals left over', 'Went without lunch'] : ['Hot meals ready', 'Waiting for food'];
    $('#h-left').textContent = heads[0];
    $('#h-out').textContent = heads[1];
    names.forEach((n, i) => {
      const row = box.children[i + 1], { f, held } = rows[n], ol = $('ol', row);
      Stage.paint(ol, Stage.trays(x.meals, K.tray, held), f);
      ol.style.setProperty('--n', ol.childElementCount);
      const [a, b] = row.querySelectorAll('p');
      $('b', a).textContent = num(f.stock);
      $('b', b).textContent = num(f.queue);
      $('span', a).textContent = heads[0].toLowerCase();
      $('span', b).textContent = heads[1].toLowerCase();
      b.classList.toggle('bad', f.queue > 0);
      // One small figure for each person who waits. A long line is cut: the number says the rest.
      $('.folk', b).style.setProperty('--n', Math.min(10, f.queue));
      const there = f.over && f.queue && Math.ceil(x.meals / K.tray) > f.ready + f.oven.length;
      $('small', row).textContent = there ? `${num(f.queue)} still waiting. Their food is there, but cold.${n === 'low' && !mine && $('#others').textContent.startsWith(' In ') ? ` This happened in ${REPLAY.others.low} of ${num(REPLAY.others.times)} tries.` : ''}` : '';
    });
  }

  function crowd(f) {
    const list = [...$('#line').children];
    list.forEach((li, i) => {
      const n = line.sizes[i];
      let state = 'todo', text = 'usually ' + line.usual[i];
      if (!n)
        state = text = 'away';
      else if (i < f.done) {
        state = 'done';
        text = n + ' ate';
      } else if (i === f.done && f.now >= k.open && !f.over) {
        state = 'now';
        text = 'eating';
      }
      if (li.className !== state)
        li.className = state;
      $('span', li).textContent = text;
    });
  }

  function panel(w, f) {
    const call = $('#call');
    call.className = 'call ' + w.tone;
    if ($('#say').textContent !== w.title)
      $('#say').textContent = w.title;
    $('#why').textContent = w.why;
    $('#now').textContent = clock(f.now);
    let closes = 'Lunch closes at ' + clock(k.close);
    if (f.over)
      closes = 'Lunch is over';
    else if (f.now < k.open)
      closes = 'Doors open at ' + clock(k.open);
    $('#closes').textContent = closes;
  }

  function ending() {
    const a = film.all.end;
    const b = film.live.end;
    const saved = a.left - b.left;
    const out = b.short
      ? `${num(b.short)} went without, because only ${num(x.meals)} meals were ordered.`
      : 'Nobody went without.';
    const came = `${num(x.n)} people came. ${out} `;
    if (b.short > a.short)
      return {
        tone: 'cold',
        title: 'This one was too close',
        why: `${num(x.n)} people came and ${b.short} went without. Heating everything would have fed ${b.short - a.short} more.`,
      };
    if (saved)
      return {
        tone: 'cold',
        title: `${many(b.cold, 'tray')} saved`,
        why: came + `${many(b.left, 'hot meal was', 'hot meals were')} left over, not ${num(a.left)}. `
          + (b.cold === 1 ? 'The cold tray is still sealed: serve it another day, or give it away.' : 'The cold trays are still sealed: serve them another day, or give them away.'),
      };
    return {
      tone: 'cold',
      title: a.left < K.tray ? 'Every tray was needed' : 'Every tray went in',
      why: came + (a.left ? `${many(a.left, 'hot meal was', 'hot meals were')} left over, the same as heating everything first.` : 'No food was left over.'),
    };
  }

  function show(i) {
    const F = film.live.frames;
    at = Math.max(0, Math.min(F.length - 1, i));
    const f = F[at];
    let w = film.first;
    if (at && f.over)
      w = ending();
    else if (at && f.began)
      w = {
        tone: 'hot',
        title: `${many(f.began, 'tray')} ${f.began === 1 ? 'goes' : 'go'} in`,
        why: `Hot at ${clock(f.now + K.cook)}. In this replay the cook takes ${Trial.USUAL.answer} minutes to answer each call.`,
      };
    else if (at)
      w = Stage.words(k, f.say, f.cold);
    panel(w, f);
    const fuse = $('#fuse');
    fuse.hidden = !w.by;
    if (w.by) {
      let from = at;
      while (from > 1 && !F[from].began)
        from--;
      $('i', fuse).style.width = Math.max(0, Math.min(100, (w.by - f.now) / Math.max(1, w.by - F[from].now) * 100)) + '%';
    }
    crowd(f);
    ways({
      all: { f: film.all.frames[at], held: 0 },
      low: { f: film.low.frames[at], held: film.low.held },
      live: { f, held: film.live.held },
    });
    $('#slide').value = at;
    $('#slide').setAttribute('aria-valuetext', clock(f.now));
    // Before the start the chart shows the whole lunch. During the lunch it grows with it.
    graph(at ? F.slice(0, at + 1) : F, !at || f.over);
    if (!at)
      $('#read').textContent = 'This is the whole lunch. Press Start lunch and it grows minute by minute.';
    buttons(f);
  }

  function graph(frames, over) {
    const points = frames.map(f => ({
      t: Math.max(k.open, f.now),
      low: f.low,
      likely: f.likely,
      high: f.high,
      cooked: f.cooked,
    }));
    plot = Stage.chart($('#chart'), {
      open: k.open,
      close: k.close,
      meals: x.meals,
      points,
      truth: over ? x.n : null,
    });
    read(points[points.length - 1], over);
    let was = '';
    const news = points.filter((p, i) => {
      const s = [p.low, p.high, p.cooked].join();
      const keep = s !== was && (i !== 0 || points.length === 1);
      was = s;
      return keep;
    });
    $('#numbers').innerHTML = table(['Time', 'Will probably eat', 'Meals heated'],
      news.map(p => [clock(p.t), p.low == null ? '' : num(p.low) + ' to ' + num(p.high), num(p.cooked)]));
  }

  function read(p, over) {
    const eat = over ? num(x.n) + ' people ate' : `${num(p.low)} to ${num(p.high)} people will probably eat`;
    $('#read').textContent = p.low == null ? '' : `At ${clock(p.t)}: ${eat}, and ${num(p.cooked)} meals are heated.`;
  }

  function buttons(f) {
    const b = $('#roll');
    let label = at ? 'Carry on' : 'Start lunch';
    if (f.over)
      label = 'Watch again';
    else if (timer)
      label = 'Pause';
    b.setAttribute('aria-label', label);
    b.classList.toggle('on', !!timer);
    const acts = $('#acts');
    const more = '<button data-do="next">Next quiet day</button><button data-do="mine">Run it yourself</button>';
    const html = `<button class="main" data-do="play">${label}</button>${f.over ? more : ''}`;
    if (acts.dataset.html !== html) {
      const had = acts.contains(document.activeElement);
      acts.innerHTML = html;
      acts.dataset.html = html;
      if (had)
        $('button', acts).focus();
    }
  }

  function tick() {
    if (at >= film.live.frames.length - 1) {
      stop();
      show(at);
      return;
    }
    show(at + 1);
    const f = film.live.frames[at];
    // The film slows down when a call comes, and when the trays go in.
    let wait = slowly ? 900 : 300;
    if (called(at))
      wait = slowly ? 3600 : 1900;
    else if (f.began)
      wait = slowly ? 2400 : 1100;
    timer = setTimeout(tick, wait);
    if (f.over) {
      stop();
      show(at);
    }
  }

  function stop() {
    clearTimeout(timer);
    timer = 0;
  }

  const toggle = () => {
    if (timer) {
      stop();
      show(at);
      return;
    }
    if (at >= film.live.frames.length - 1)
      at = 0;
    timer = setTimeout(tick, calm ? 0 : 250);
    show(at);
  };

  // Run it yourself: same lunch code, the person decides.
  function setup() {
    stop();
    mine = { hold: 0, s: null, frames: [] };
    const p = film.first;
    document.body.classList.add('mine');
    $('#call').className = 'call cold';
    $('#now').textContent = clock(k.open - 1);
    $('#closes').textContent = 'Doors open at ' + clock(k.open);
    $('#say').textContent = 'You run the kitchen';
    $('#why').textContent = p.why.replace(/ So [^.]*almost sure to be needed\.$/, '') + ' How many trays do you heat before the doors open?';
    const all = Math.ceil(x.meals / K.tray), least = all - Math.min(Math.floor(x.meals / K.tray), 15);
    const start = all; // as most kitchens do it. Whoever wants less left over has to hold something back
    $('#acts').innerHTML = `<label class="first"><input type="range" id="hold" aria-label="Trays to heat before the doors open"
        min="${least}" max="${all}" value="${start}"><output id="held">${start === all ? `Heat all ${all} trays` : `Heat ${start} trays, keep ${all - start} cold`}</output></label>
      <button class="main" data-do="begin">Open the doors</button>`;
    $('#acts').dataset.html = '';
    $('#fuse').hidden = true;
    const s = begin(all - start);
    crowd(snap(s));
    ways({ you: { f: snap(s), held: all - start } });
    graph([snap(s)], false);
    $('#read').textContent = '';
  }
  const begin = hold => Trial.start(x, 'hand', K, { hold }, line);

  function run() {
    const s = mine.s, f = snap(s);
    crowd(f);
    ways({ you: { f, held: mine.hold } });
    mine.frames.push(f);
    $('#now').textContent = clock(s.now);
    $('#closes').textContent = 'Lunch closes at ' + clock(k.close);
    const busy = f.oven.length, late = s.now + K.cook > k.close;
    $('#say').textContent = f.queue
      ? `${many(f.queue, 'person is', 'people are')} waiting`
      : `${many(f.stock, 'hot meal')} ready`;
    $('#call').className = 'call ' + (f.queue ? 'hot' : 'cold');
    const oven = busy ? `${busy} of ${K.oven} oven places in use.` : 'The oven is empty.';
    $('#why').textContent = !s.cold ? 'No cold trays left.'
      : `${many(s.cold, 'cold tray')} left. ${oven}${late ? ' A tray started now would be too late.' : ''}`;
    const b = $('#heat');
    if (b)
      b.disabled = !s.canStart();
    if (s.over) {
      stop();
      finish();
    }
  }

  function go() {
    timer = setTimeout(() => {
      mine.s.step();
      run();
      if (!mine.s.over)
        go();
    }, 330);
  }

  function finish() {
    const you = mine.s.result();
    const us = film.live.end;
    const all = film.all.end;
    const score = r => r.left + Live.RULE.care * r.short;
    let title = 'WasteLens did better';
    if (score(you) < score(us))
      title = 'You beat WasteLens';
    else if (score(you) === score(us))
      title = 'A draw with WasteLens';
    $('#call').className = 'call cold';
    $('#say').textContent = title;
    $('#why').textContent = `${num(x.n)} people came. You had ${many(you.left, 'meal')} left over and ${num(you.short)} went without.`
      + ` WasteLens: ${num(us.left)} and ${num(us.short)}. Heating everything: ${num(all.left)} and ${num(all.short)}.`;
    $('#closes').textContent = 'Lunch is over';
    $('#acts').innerHTML = `<button class="main" data-do="another">Try another day</button>
      <button data-do="watch">See how WasteLens did it</button>`;
    const last = r => film[r].frames.at(-1);
    ways({
      you: { f: snap(mine.s), held: mine.hold },
      live: { f: last('live'), held: film.live.held },
      all: { f: last('all'), held: 0 },
    });
    graph(film.live.frames, true);
    $('#acts button').focus();
  }

  // First the quiet day on which heating by eye goes most wrong, because there the choice matters. Then half quiet days and half full ones, so that nobody can guess.
  // Days when more people came than meals were ordered are left out: nobody can win those.
  let rounds = 0;
  const enough = r => r.d.n <= r.d.meals;
  const random = () => {
    if (!rounds++)
      return rows.filter(r => enough(r) && quiet(r) && r.d.date !== x?.date).sort((a, b) => b.low.short - a.low.short)[0].d;
    const calm = Math.random() < .5;
    const days = rows.filter(r => enough(r) && quiet(r) === calm && r.d.date !== x?.date);
    return days[Math.floor(Math.random() * days.length)].d;
  };

  function mode() {
    const play = location.hash === '#play';
    stop();
    mine = play ? {} : null;
    document.body.classList.toggle('mine', play);
    $('#tab-watch').toggleAttribute('aria-current', !play);
    $('#tab-play').toggleAttribute('aria-current', play);
    $('#three').textContent = play ? 'Your counter' : 'The same lunch, cooked three ways';
    load(play ? random() : x || FIRST);
  }

  // One school year: every lunch, cooked in each way. The fourteen numbers come from Trial.brief.
  const rows = REPLAY.lunches.map(d => {
    const [held, a, b, cold, c, e, f, g, h, i, m, n, o, q] = d.is;
    return {
      d,
      held,
      live: { left: a, short: b, cold },
      all: { left: c, short: e },
      low: { left: f, short: g },
      pencil: { left: h, short: i },
      card: { left: m, short: n },
      eye: { left: o, short: q },
    };
  });
  const quiet = r => r.live.cold > 0;
  const total = (w, f) => rows.reduce((a, r) => a + r[w][f], 0);
  const short = d => date(d, HERE);
  const plainDay = d => date(d, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  let bars;
  let chosen = 0;
  function year() {
    const n = rows.filter(quiet).length;
    const calm = rows.filter(r => !r.held).length;
    const cold = total('live', 'cold');
    const extra = w => total(w, 'short') - total('all', 'short');
    const eye = i => rows.reduce((a, r) => a + r.d.is[i], 0); // by eye, with two trays in reserve
    const without = w => extra(w) ? many(extra(w), 'more person', 'more people') + ' went without' : 'nobody else went without';
    $('#title-year').textContent = `One school year, ${rows.length} lunches`;
    $('#most').textContent = `On ${calm} of these days WasteLens said before lunch: heat everything, nobody has to tap. On the other ${rows.length - calm} the cook tapped the classes. On ${n} of those, trays stayed cold: ${num(cold)} in all.`;
    $('#sum').textContent = `So ${num(total('live', 'left'))} hot meals were left over in the year, not ${num(total('all', 'left'))}, and ${without('live')}.`;
    $('#rivals').textContent = `Heating more when the food looks low left ${num(total('low', 'left'))}, but ${num(extra('low'))} children got no lunch. With two trays in reserve it left ${num(eye(12))}, and ${num(eye(13) - total('all', 'short'))} children got none. `
      + `A sum with a pencil after each class left ${num(total('pencil', 'left'))}, and ${without('pencil')}, but somebody has to do it nearly every day.`;
    $('#span').textContent = `${Stage.school(REPLAY.name)}: every lunch from ${plainDay(rows[0].d.date)} to ${plainDay(rows.at(-1).d.date)}, except days when most of the city stayed home.`;
    $('#lunch').max = rows.length - 1;
    $('#lunches').innerHTML = table(['Day', 'Ordered', 'Came', 'Left over, all heated', 'Left over, WasteLens'],
      rows.map(r => [short(r.d.date), r.d.meals, r.d.n, r.all.left, r.live.left]));
  }

  // Grey is what stays over when everything is heated. Blue, in front of it, is what WasteLens leaves. The grey you can see is what it saved.
  function strip() {
    const box = $('#strip');
    const W = Math.max(300, box.clientWidth || 720);
    const H = W < 520 ? 190 : 230;
    const L = 34;
    const B = 24;
    const T = 8;
    const top = Math.ceil(Math.max(...rows.map(r => r.all.left)) / 20) * 20;
    const step = (W - L) / rows.length;
    const y = v => T + (H - T - B) * (1 - v / top);
    const bar = Math.max(2, step - Math.max(1, step * .24));
    const f = v => v.toFixed(1);
    let months = '', was = '', gone = -99;
    rows.forEach((r, i) => {
      const m = date(r.d.date, { month: 'short', timeZone: 'UTC' });
      if (m !== was) {
        was = m;
        const x = L + i * step;
        if (x - gone > 30) {
          months += `<text class="tick" x="${f(x)}" y="${H - 6}">${m}</text>`;
          gone = x;
        }
      }
    });
    const grid = v => `<path class="grid" d="M${L} ${f(y(v))}H${W}"/><text class="tick" x="${L - 6}" y="${f(y(v) + 4)}" text-anchor="end">${v}</text>`;
    const column = (name, i, v) => `<rect class="${name}" x="${f(L + i * step + (step - bar) / 2)}" y="${f(y(v))}" width="${f(bar)}" height="${f(y(0) - y(v))}"/>`;
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      ${[0, top / 2, top].map(grid).join('')}
      <rect class="here" y="${T}" width="${f(step)}" height="${H - T - B}"/>
      ${rows.map((r, i) => column('was', i, r.all.left) + column('ours', i, r.live.left)).join('')}
      ${months}</svg>`;
    bars = { at: px => Math.max(0, Math.min(rows.length - 1, Math.floor((px - L) / step))), x: i => L + i * step };
    box.parentNode.style.setProperty('--left', L + 'px');
    choose(chosen);
  }

  function choose(i) {
    chosen = i;
    const r = rows[i], gap = r.all.left - r.live.left;
    $('#lunch').value = i;
    $('#lunch').setAttribute('aria-valuetext', short(r.d.date));
    $('#strip .here')?.setAttribute('x', bars.x(i).toFixed(1));
    const before = r.d.past.map(p => p.n);
    let text = r.all.left ? `${num(r.all.left)} left over either way.` : 'Nothing left over either way.';
    if (gap)
      text = `${num(r.live.left)} hot meals left over, not ${num(r.all.left)}.`;
    if (r.all.left >= 25 && r.live.left > .7 * r.all.left)
      text += ` Nobody saw this coming: the ${Stage.dayName(r.d.date)}s before fed ${num(Math.min(...before))} to ${num(Math.max(...before))},`
        + (r.held ? ` so only ${many(r.held, 'tray')} had been kept cold.` : ' so everything was heated.');
    $('#that').textContent = `${short(r.d.date)}: ${num(r.d.n)} people came, for ${num(r.d.meals)} meals. ${text}`;
  }

  // Any other real lunch. The full file is only loaded when someone asks.
  let every;
  function others() {
    if (every)
      return;
    every = [];
    const s = document.createElement('script');
    s.src = 'data/nantes.js';
    s.onload = () => {
      for (const l of Trial.lunches(NANTES))
        if (!l.strike && l.half === 'new')
          (every[l.name] ??= []).push(l);
      const names = Object.keys(every).sort();
      $('#pick-school').innerHTML = names.map(n => `<option value="${n}"${n === x.name ? ' selected' : ''}>${Stage.school(n)}</option>`).join('');
      days();
    };
    document.head.append(s);
  }

  function days() {
    const list = every[$('#pick-school').value];
    const options = list.map((l, i) => `<option value="${i}">${date(l.date, { ...HERE, year: 'numeric' })}</option>`);
    $('#pick-day').innerHTML = '<option value="">Choose a day</option>' + options.reverse().join('');
  }
  const up = () => $('#call').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  // Each button does one of these.
  const actions = {
    play: toggle,
    speed(b) {
      slowly = !slowly;
      b.setAttribute('aria-pressed', slowly);
      b.textContent = slowly ? 'Speed up' : 'Slow down';
    },
    next() {
      const i = rows.findIndex(r => r.d.date === x.date);
      load([...rows.slice(i + 1), ...rows].find(r => quiet(r) && enough(r)).d);
      toggle();
    },
    mine() {
      location.hash = 'play';
    },
    watch() {
      history.replaceState(null, '', 'index.html');
      mode();
      toggle();
    },
    another() {
      load(random());
    },
    begin() {
      mine.hold = Math.ceil(x.meals / K.tray) - $('#hold').value;
      mine.s = begin(mine.hold);
      mine.frames = [];
      $('#acts').innerHTML = '<button class="main" id="heat" data-do="heat">Heat a tray</button>';
      mine.s.step();
      run();
      $('#heat').focus();
      go();
    },
    heat() {
      if (mine.s.start())
        run();
    },
    // The lunch that is chosen in the chart.
    that() {
      const l = rows[chosen].d;
      if (mine) {
        history.replaceState(null, '', 'index.html');
        mode();
      }
      load(l);
      up();
      toggle();
    },
    // A day on which every tray was needed, although some had been held back.
    normal() {
      const full = r => !quiet(r) && enough(r) && r.all.left < K.tray;
      choose(rows.reduce((a, r, i) => full(r) && (a < 0 || r.held > rows[a].held) ? i : a, -1));
      actions.that();
    },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    const action = b?.dataset.do ?? { roll: 'play', speed: 'speed' }[b?.id];
    if (action)
      actions[action](b);
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'slide') {
      stop();
      show(+e.target.value);
    }
    if (e.target.id === 'lunch')
      choose(+e.target.value);
    if (e.target.id === 'hold') {
      const v = +e.target.value, all = +e.target.max;
      $('#held').textContent = v === all ? `Heat all ${all} trays` : `Heat ${v} trays, keep ${all - v} cold`;
      const s = begin(all - v);
      ways({ you: { f: snap(s), held: all - v } });
      graph([snap(s)], false);
      $('#read').textContent = '';
    }
  });
  $('#pick-school').addEventListener('change', days);
  $('#pick-day').addEventListener('change', e => {
    if (e.target.value === '')
      return;
    load(every[$('#pick-school').value][+e.target.value]);
    up();
    toggle();
  });
  $('#other').addEventListener('toggle', others);
  $('#strip').addEventListener('click', e => choose(bars.at(e.clientX - $('#strip').getBoundingClientRect().left)));
  $('#chart').addEventListener('pointermove', e => {
    if (mine || !plot)
      return;
    const t = plot.time(e.clientX - $('#chart').getBoundingClientRect().left);
    const F = film.live.frames;
    const i = Math.max(0, Math.min(at, t - k.open + 1));
    const f = F[i];
    read({ ...f, t: Math.max(k.open, f.now) }, f.over);
  });
  $('#chart').addEventListener('pointerleave', () => {
    if (!mine)
      graph(film.live.frames.slice(0, at + 1), film.live.frames[at].over);
  });
  addEventListener('hashchange', () => {
    scrollTo(0, 0);
    mode();
  });
  let wide = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth !== wide) {
      wide = innerWidth;
      strip();
      if (!mine)
        show(at);
    }
  });
  year();
  strip();
  mode();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
    navigator.serviceWorker.register('sw.js').catch(() => {});
  // For the demo recorder: jump to a minute without waiting for the clock.
  window.WasteLens = { go: show, load: d => load(REPLAY.lunches.find(l => l.date === d)), frames: () => film.live.frames.length };
})();
