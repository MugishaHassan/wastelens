'use strict';
// The proof page: the published results as tables, and a button that runs the main test again.
(() => {
  const { $, num } = Stage;
  const main = RESULTS.main.every;
  const percent = (a, b) => 100 * a / b;
  const fewer = (t, r = 'live') => percent(t.all.left - t[r].left, t.all.left);
  const extra = (t, r) => t[r].short - t.all.short; // more people without a meal than if everything had been heated first
  const million = (t, r) => 1e6 * extra(t, r) / t.eaten;
  const bad = (t, r) => million(t, r) > 1000 ? ' class="bad"' : '';
  const cut = (t, r) => {
    const v = fewer(t, r);
    return Math.abs(v) < .5 ? '0%' : (v > 0 ? '−' : '+') + Math.abs(v).toFixed(0) + '%';
  };

  // Meals left over from every 100, year by year. The two Covid years are shown, but they are not part of the test.
  const years = Object.entries(RESULTS.main.years);
  const top = Math.max(...years.map(([, t]) => percent(t.all.left, t.meals)));
  $('#years').innerHTML = `<div class="dayhead" role="row"><span role="columnheader">School year</span>
    <span role="columnheader">Heat all first</span><span role="columnheader">WasteLens</span></div>`
    + years.map(([y, t]) => {
      const ours = percent(t.live.left, t.meals), usual = percent(t.all.left, t.meals);
      return `<div class="row" role="row" title="${num(t.lunches)} lunches, ${num(t.meals)} meals ordered, ${fewer(t).toFixed(0)}% fewer left over">
        <span class="date" role="rowheader">${y} to ${(+y + 1) % 100}${y === '2020' || y === '2021' ? '*' : ''}</span>
        <span class="bell" aria-hidden="true" style="--a:${ours / top * 100}%;--b:${usual / top * 100}%">
          <i class="bar"></i><i class="dot usual"></i><i class="dot ours"></i></span>
        <span class="n" role="cell">${usual.toFixed(1)}</span><span class="n" role="cell">${ours.toFixed(1)}</span></div>`;
    }).join('');

  // The main test in each way. The last one shows how much any forecast could save at most.
  const WAYS = {
    all: 'Heat everything first',
    low: 'By eye, nothing in reserve',
    eye: 'By eye, two trays in reserve',
    back: 'Two trays cold every day, heated when the counter runs low',
    once: 'Decided once, before lunch, with one tray to spare',
    recount: 'A sum with a pencil after each class, one tray to spare',
    few: 'The same sum, only on the days WasteLens picks',
    careful: 'The sum with two trays to spare',
    card: 'WasteLens on paper',
    live: 'WasteLens on a phone',
    every: 'WasteLens on a phone, if the cook counts every day',
    best: 'If the cook knew the number',
  };
  // On how many of the days somebody has to count the people.
  const days = t => 'days' in t ? percent(t.days, main.lunches).toFixed(0) + '%' : 'none';
  const wayLine = k => `<tr${['live', 'card', 'every'].includes(k) ? ' class="us"' : ''}><th scope="row">${WAYS[k]}</th>
    <td>${num(main[k].left)}</td><td>${k === 'all' ? '' : fewer(main, k).toFixed(0) + '%'}</td><td${bad(main, k)}>${num(extra(main, k))}</td><td>${k === 'best' ? '' : days(main[k])}</td></tr>`;
  $('#ways').innerHTML = `<caption>The main test, twelve ways. All of them start with the same guess from past lunches.</caption>
    <thead><tr><td></td><th scope="col">Hot meals left over</th><th scope="col">Fewer left over</th><th scope="col">More people without lunch</th><th scope="col">Days when somebody has to count</th></tr></thead>
    <tbody>${Object.keys(WAYS).map(wayLine).join('')}</tbody>`;

  // If the school counts its children in the morning. The count is usually 5% off, or 10%.
  const COUNTS = [
    ['Heat for the count and one tray more, and nobody looks again', 'count'],
    ['The same, and heat more when the counter runs low', 'counted'],
    ['WasteLens with the count', 'live'],
    ['WasteLens with the count, if the cook counts every day', 'every'],
    ['WasteLens without it', 'live', main],
  ];
  $('#counts').innerHTML = `<caption>The main test, if the school also counts its children in the morning</caption>
    <thead><tr><td></td><th scope="colgroup" colspan="2">Count is 5% off</th><th scope="colgroup" colspan="2">Count is 10% off</th></tr>
      <tr><td></td>${'<th scope="col">Left over</th><th scope="col">People without lunch</th>'.repeat(2)}</tr></thead>
    <tbody>${COUNTS.map(([name, r, t]) => `<tr${name.startsWith('WasteLens') ? ' class="us"' : ''}><th scope="row">${name}</th>${[t || RESULTS.told.every, t || RESULTS.told10.every].map(t =>
      `<td>${cut(t, r)}</td><td${bad(t, r)}>${num(extra(t, r))}</td>`).join('')}</tr>`).join('')}</tbody>`;

  // Other kitchens, and the main test when things go wrong. The names are those in tests/nantes-run.cjs.
  const KITCHENS = {
    main: 'Main test',
    present: 'The strictest test: no class is ever away',
    oven3: 'Three trays at once',
    slow30: '30 minutes to heat',
    slow45: '45 minutes to heat',
    slow60: '60 minutes to heat',
    big20: 'Trays of 20, 30 minutes to heat, 90-minute lunch',
    busiest: 'No orders: cook as many as on the busiest recent day',
  };
  const TROUBLE = {
    answer5: 'The cook takes 5 minutes to answer',
    taps: 'Classes are ticked off, but nobody counts',
    taplate: 'Every tap comes 5 minutes late',
    miss: '1 meal in 20 is never tapped',
    misshand: 'The same, once it is known and 5% is added',
    unknown: 'Usual class sizes not known',
    unmarked: 'Nobody marks the absent classes',
    uneven: 'Class sizes swing twice as much',
    unevenknown: 'The same, once WasteLens has learned it',
    last: 'The last class is twice its usual size',
    late5: 'Every tray 5 minutes late',
    stop: 'The oven stops for 10 minutes',
    dead0: 'The phone stops when the doors open',
    bad: 'A bad day: late answers, late taps, slow trays, 3 meals in 100 never tapped',
    badknown: 'The same habits, once WasteLens has learned them',
  };

  const RIVALS = { live: 'On a phone', card: 'On paper', recount: 'With a pencil' };
  const rivals = Object.keys(RIVALS);
  const lines = cases => Object.keys(cases).map(n => {
    const t = RESULTS[n].every;
    const cells = rivals.map(r => n === 'taps' && r === 'card'
      ? '<td class="none" colspan="2">needs the count</td>'
      : `<td>${cut(t, r)}</td><td${bad(t, r)}>${num(million(t, r))}</td>`);
    return `<tr><th scope="row">${cases[n]}</th>${cells.join('')}</tr>`;
  }).join('');
  $('#cases').innerHTML = `<caption>Compared with heating everything first. "Without" is how many more people in every million found no meal left.
</caption>
    <thead><tr><td></td>${rivals.map(r => `<th scope="colgroup" colspan="2">${RIVALS[r]}</th>`).join('')}</tr>
      <tr><th scope="col">Kitchen</th>${rivals.map(() => '<th scope="col">Left<span> over</span></th><th scope="col">Without</th>').join('')}</tr></thead>
    <tbody>${lines(KITCHENS)}
      <tr class="rule"><th scope="rowgroup" colspan="${1 + 2 * rivals.length}">The main test, when things go wrong</th></tr>${lines(TROUBLE)}</tbody>`;

  // Run it all again: on several cores if the browser allows it, otherwise in small steps here.
  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => no(Error('The city data did not load. Check your connection and press again.'));
    document.head.append(s);
  });

  const work = (list, i, of, kit, o, tell) => {
    let t = Trial.blank(), n = 0;
    for (let j = i; j < list.length; j += of) {
      Trial.add(t, list[j], kit, o, ['live', 'recount']);
      if (++n % 200 === 0) {
        tell(t);
        t = Trial.blank();
      }
    }
    tell(t);
  };

  const merge = (a, b) => {
    for (const k in b)
      if (typeof b[k] === 'object')
        merge(a[k] ??= {}, b[k]);
      else
        a[k] = (a[k] || 0) + b[k];
    return a;
  };
  let kit = Trial.KITCHEN;
  let o = {};
  const usualKitchen = () => Object.keys(Trial.KITCHEN).every(k => kit[k] === Trial.KITCHEN[k]);
  const standard = () => o.rush === Trial.USUAL.rush && o.answer === Trial.USUAL.answer && usualKitchen();

  let began = 0;
  function show(t, done) {
    const spent = (performance.now() - began) / 1000, left = Math.round(spent * (main.lunches - t.lunches) / t.lunches / 5) * 5;
    $('#count').textContent = num(t.lunches) + ' lunches';
    $('#wait').textContent = done || t.lunches < main.lunches / 30 || !left ? '' : `About ${left} seconds left.`;
    $('#bar').value = t.lunches;
    let text = 'Loading the city data.';
    if (t.lunches)
      text = `Heating everything first left ${num(t.all.left)} meals over. WasteLens left ${num(t.live.left)}, ${fewer(t).toFixed(1)}% fewer,`
        + ` and ${num(extra(t, 'live'))} more people of ${num(t.eaten)} found no meal.`
        + ` The cook had to tap on ${percent(t.live.days, t.lunches).toFixed(0)}% of the days.`
        + ` With a pencil, and one tray to spare, it was ${num(t.recount.left)} meals, ${num(extra(t, 'recount'))} people and ${percent(t.recount.days, t.lunches).toFixed(0)}% of the days.`;
    if (done && standard()) {
      const same = t.lunches === main.lunches && ['live', 'recount'].every(r => t[r].left === main[r].left && t[r].short === main[r].short);
      text += same ? ' This matches the published result exactly.' : ' This does not match the published result. Please report it.';
    }
    $('#found').textContent = text;
  }

  function onCores(total) {
    const n = Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    const at = f => JSON.stringify(new URL(f, location.href).href);
    const code = `importScripts(${['live.js', 'line.js', 'trial.js', 'data/nantes.js'].map(at).join()});
      const work = ${work};
      onmessage = e => {
        work(Trial.test(NANTES), ...e.data, t => postMessage(t));
        postMessage(null);
      };`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const team = [];
    return Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => {
      const w = new Worker(url);
      team.push(w);
      w.onerror = e => {
        e.preventDefault();
        no(Error('no workers'));
      };
      w.onmessage = e => {
        if (!e.data)
          return ok();
        merge(total, e.data);
        show(total);
      };
      w.postMessage([i, n, kit, o]);
    }))).finally(() => {
      team.forEach(w => w.terminate());
      URL.revokeObjectURL(url);
    });
  }

  async function here(total) {
    if (typeof NANTES === 'undefined')
      await script('data/nantes.js');
    const list = Trial.test(NANTES);
    for (let i = 0; i < list.length;) {
      const stop = performance.now() + 40;
      while (i < list.length && performance.now() < stop)
        Trial.add(total, list[i++], kit, o, ['live', 'recount']);
      show(total);
      await new Promise(r => setTimeout(r));
    }
  }
  $('#kit').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements, b = $('#run');
    kit = {};
    o = { rush: f.rush.checked ? Trial.USUAL.rush : 0 };
    for (const n of ['tray', 'cook', 'oven', 'minutes', 'answer']) {
      const x = f[n], v = +x.value;
      x.toggleAttribute('aria-invalid', !(Number.isInteger(v) && v >= +x.min && v <= +x.max));
      if (x.hasAttribute('aria-invalid')) {
        $('#found').textContent = `${x.parentNode.firstChild.textContent} must be a whole number from ${x.min} to ${x.max}.`;
        x.focus();
        return;
      }
      (n === 'answer' ? o : kit)[n] = v;
    }
    b.disabled = true;
    b.textContent = 'Running';
    let total = Trial.blank();
    began = performance.now();
    show(total);
    try {
      try {
        if (!location.protocol.startsWith('http'))
          throw Error('no workers');
        await onCores(total);
      }
      catch {
        total = Trial.blank();
        await here(total);
      }
      show(total, true);
      b.textContent = 'Run it again';
    }
    catch (x) {
      $('#found').textContent = x.message;
      b.textContent = 'Run the test';
    }
    b.disabled = false;
  });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
    navigator.serviceWorker.register('sw.js').catch(() => {});
})();
