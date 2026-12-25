'use strict'
// The front page: replay a real lunch, or run it yourself.
;(()=>{
 const {$,clock,num,many}=Stage
 const K={...Trial.KITCHEN,open:720,close:720+Trial.KITCHEN.minutes},WAYS={all:'Cook everything first',low:'Cook more when it looks low',live:'WasteLens',you:'You'}
 const calm=matchMedia('(prefers-reduced-motion:reduce)').matches
 let x,k,line,counts,film,at=0,timer=0,slowly=false,mine=null,plot,sound=false

 const snap=s=>({now:s.now,done:s.done,came:s.came,stock:s.stock,queue:s.queue.length,cold:s.cold,cooked:s.cooked,ready:Math.ceil(s.first/K.tray)+s.ovens.filter(o=>o.out).length,
  oven:s.ovens.filter(o=>!o.out).map(o=>Math.max(.06,Math.min(1,(s.now-o.from)/K.cook))),say:s.say,why:s.why,began:s.began,over:s.over,low:s.view?.low,likely:s.view?.likely,high:s.view?.high})
 function shoot(rule){
  const s=Line.lunch(k,x.counts,line.sizes,{rule,shares:line.shares});if(rule==='live')s.see()
  const frames=[snap(s)];while(!s.over){s.step();frames.push(snap(s))}
  return {frames,end:s.result(),held:s.held}
 }
 function load(lunch){
  stop();x=lunch;k={...K,meals:x.meals};line=Trial.sizes(x);film={};for(const r of ['all','low','live'])film[r]=shoot(r)
  const base=line.shares,sum=base.reduce((a,b)=>a+b,0);line.usual=base.map(b=>Math.round(b/sum*x.usual))
  const same=x.counts.length>=3?Stage.dayName(x.date)+'s':'lunches'
  const p=Live.plan(k,x.counts,base.reduce((a,b,i)=>a+(line.sizes[i]?b:0),0)/sum)
  film.first=Stage.first(k,x.counts,p,same);film.first.why=film.first.why.replace('Your last','The last')
  $('#where').textContent=Stage.school(x.name)+', '+Stage.longDate(x.date)
  const away=line.sizes.filter(n=>!n).length
  $('#facts').textContent=`${num(x.meals)} chilled meals, ${K.tray} to a tray. The oven takes ${K.oven} trays and needs ${K.cook} minutes.${away?` ${many(away,'class is','classes are')} away.`:''}`
  $('#line').innerHTML=line.sizes.map((n,i)=>`<li><b>Class ${i+1}</b><span></span></li>`).join('')
  $('#slide').max=film.live.frames.length-1
  $('#marks').innerHTML=film.live.frames.map((f,i)=>f.began?`<i style="left:${i/(film.live.frames.length-1)*100}%"></i>`:'').join('')
  document.querySelectorAll('#days button').forEach(b=>b.setAttribute('aria-current',b.dataset.d===x.date&&x.name===REPLAY.name))
  mine?setup():show(0)
 }
 function ways(rows){
  const box=$('#ways'),names=Object.keys(rows)
  if(box.dataset.rows!==names.join())box.innerHTML='<div class="heads" role="row"><span role="columnheader">Trays</span><span role="columnheader" id="h-left"></span><span role="columnheader" id="h-out"></span></div>'+names.map(n=>`<div class="way ${n}" role="row"><div class="tag" role="rowheader">${WAYS[n]}</div><ol class="trays" aria-hidden="true"></ol><p role="cell"><b></b><span></span></p><p role="cell"><b></b><span></span></p></div>`).join('')
  box.dataset.rows=names.join()
  const over=rows[names[0]].f.over,heads=over?['Hot meals left over','Went without lunch']:['Hot meals ready','Waiting for food'];$('#h-left').textContent=heads[0];$('#h-out').textContent=heads[1]
  names.forEach((n,i)=>{const row=box.children[i+1],{f,held}=rows[n],ol=$('ol',row);Stage.paint(ol,Stage.trays(x.meals,K.tray,held),f);ol.style.setProperty('--n',ol.childElementCount)
   const [a,b]=row.querySelectorAll('p');$('b',a).textContent=num(f.stock);$('b',b).textContent=num(f.queue);$('span',a).textContent=heads[0].toLowerCase();$('span',b).textContent=heads[1].toLowerCase();b.classList.toggle('bad',f.queue>0)})
 }
 function crowd(f){
  ;[...$('#line').children].forEach((li,i)=>{const n=line.sizes[i],state=!n?'away':i<f.done?'done':i===f.done&&f.now>=k.open&&!f.over?'now':'todo';if(li.className!==state)li.className=state;$('span',li).textContent=state==='away'?'away':state==='done'?n+' ate':state==='now'?'eating':'usually '+line.usual[i]})
 }
 function panel(w,f){
  const call=$('#call');call.className='call '+w.tone
  if($('#say').textContent!==w.title)$('#say').textContent=w.title
  $('#why').textContent=w.why;$('#now').textContent=clock(f.now);$('#closes').textContent=f.over?'Lunch is over':f.now<k.open?'Doors open at '+clock(k.open):'Lunch closes at '+clock(k.close)
 }
 function ending(){
  const a=film.all.end,b=film.live.end,saved=a.left-b.left,out=b.short?`${num(b.short)} went without, because only ${num(x.meals)} meals were ordered.`:'Nobody went without.'
  if(b.short>a.short)return {tone:'cold',title:'This one was too close',why:`${num(x.n)} people came and ${b.short} went without. Cooking everything would have fed ${b.short-a.short} more.`}
  return saved?{tone:'cold',title:`${many(b.cold,'tray')} stayed cold`,why:`${num(x.n)} people came. ${out} ${many(b.left,'hot meal was','hot meals were')} left over, not ${num(a.left)}.`}:{tone:'cold',title:'Every tray was needed',why:`${num(x.n)} people came. ${out} Holding trays back made no difference today.`}
 }
 function show(i){
  const F=film.live.frames;at=Math.max(0,Math.min(F.length-1,i));const f=F[at],c=f.began?f.why:f.say
  const w=!at?film.first:f.over?ending():Stage.words(k,c,f.cold,f.began);panel(w,f)
  const fuse=$('#fuse');fuse.hidden=!w.by;if(w.by){let from=at;while(from>1&&!F[from].began)from--;$('i',fuse).style.width=Math.max(0,Math.min(100,(w.by-f.now)/Math.max(1,w.by-F[from].now)*100))+'%'}
  crowd(f);ways({all:{f:film.all.frames[at],held:0},low:{f:film.low.frames[at],held:film.low.held},live:{f,held:film.live.held}})
  $('#slide').value=at;$('#slide').setAttribute('aria-valuetext',clock(f.now))
  graph(F.slice(0,at+1),f.over);buttons(f)
 }
 function graph(frames,over){
  const points=frames.map(f=>({t:Math.max(k.open,f.now),low:f.low,likely:f.likely,high:f.high,cooked:f.cooked}))
  plot=Stage.chart($('#chart'),{open:k.open,close:k.close,meals:x.meals,points,truth:over?x.n:null})
  read(points[points.length-1],over)
  let was='';$('#numbers').innerHTML='<tr><th scope="col">Time</th><th scope="col">Will probably eat</th><th scope="col">Meals heated</th></tr>'+points.filter((p,i)=>{const s=[p.low,p.high,p.cooked].join();const keep=s!==was&&(i!==0||points.length===1);was=s;return keep}).map(p=>`<tr><td>${clock(p.t)}</td><td>${p.low==null?'':num(p.low)+' to '+num(p.high)}</td><td>${num(p.cooked)}</td></tr>`).join('')
 }
 function read(p,over){$('#read').textContent=p.low==null?'':`At ${clock(p.t)}: ${over?num(x.n)+' people ate':`${num(p.low)} to ${num(p.high)} people will probably eat`}, and ${num(p.cooked)} meals are heated.`}
 function buttons(f){
  const label=f.over?'Watch again':timer?'Pause':at?'Carry on':'Start lunch',b=$('#play');b.setAttribute('aria-label',label);b.classList.toggle('on',!!timer)
  const acts=$('#acts'),html=`<button class="main" data-do="play">${label}</button>${f.over?'<button data-do="next">Next day</button><button data-do="mine">Run it yourself</button>':''}`
  if(acts.dataset.html!==html){const had=acts.contains(document.activeElement);acts.innerHTML=html;acts.dataset.html=html;if(had)$('button',acts).focus()}
 }
 function tick(){
  if(at>=film.live.frames.length-1){stop();show(at);return}
  show(at+1);const f=film.live.frames[at];if(f.began&&sound)Stage.ring()
  timer=setTimeout(tick,f.began?(slowly?3600:2000):slowly?900:300)
  if(f.over){stop();show(at)}
 }
 function stop(){clearTimeout(timer);timer=0}
 const toggle=()=>{if(timer){stop();show(at);return}if(at>=film.live.frames.length-1)at=0;timer=setTimeout(tick,calm?0:250);show(at)}

 // Run it yourself: same lunch code, the person decides.
 function setup(){
  stop();mine={hold:0,s:null,frames:[]};const p=film.first;document.body.classList.add('mine')
  $('#call').className='call cold';$('#now').textContent=clock(k.open-1);$('#closes').textContent='Doors open at '+clock(k.open)
  $('#say').textContent='You run the kitchen';$('#why').textContent=p.why.replace(' Heat what the quietest one needed. The line will decide the rest.','')+' How many trays do you heat before the doors open?'
  const all=Math.ceil(x.meals/K.tray),most=Math.floor(x.meals/K.tray)
  $('#acts').innerHTML=`<label class="first"><input type="range" id="hold" aria-label="Trays to heat before the doors open" min="${all-Math.min(most,15)}" max="${all}" value="${all}"><output id="held">Heat all ${all} trays</output></label><button class="main" data-do="begin">Open the doors</button>`;$('#acts').dataset.html=''
  $('#fuse').hidden=true;const s=begin(0);crowd(snap(s));ways({you:{f:snap(s),held:0}});graph([snap(s)],false);$('#read').textContent=''
 }
 function begin(hold){return Line.lunch(k,x.counts,line.sizes,{rule:'hand',hold,shares:line.shares})}
 function run(){
  const s=mine.s,f=snap(s);crowd(f);ways({you:{f,held:mine.hold}});mine.frames.push(f)
  $('#now').textContent=clock(s.now);$('#closes').textContent='Lunch closes at '+clock(k.close)
  const busy=f.oven.length,late=s.now+K.cook>k.close;$('#say').textContent=f.queue?`${many(f.queue,'person is','people are')} waiting`:`${many(f.stock,'hot meal')} ready`
  $('#call').className='call '+(f.queue?'hot':'cold')
  $('#why').textContent=!s.cold?'No cold trays left.':`${many(s.cold,'cold tray')} left. ${busy?`${busy} of ${K.oven} oven places in use.`:'The oven is empty.'}${late?' A tray started now would be too late.':''}`
  const b=$('#heat');if(b)b.disabled=!s.canStart()
  if(s.over){stop();finish();return}
 }
 function go(){timer=setTimeout(()=>{mine.s.step();run();if(!mine.s.over)go()},600)}
 function finish(){
  const you=mine.s.result(),us=film.live.end,all=film.all.end,score=r=>r.left+10*r.short,better=score(you)<score(us),same=score(you)===score(us)
  $('#call').className='call cold';$('#say').textContent=better?'You beat WasteLens':same?'A draw with WasteLens':'WasteLens did better'
  $('#why').textContent=`${num(x.n)} people came. You had ${many(you.left,'meal')} left over and ${num(you.short)} went without. WasteLens: ${num(us.left)} and ${num(us.short)}. Cooking everything: ${num(all.left)} and ${num(all.short)}.`
  $('#closes').textContent='Lunch is over'
  $('#acts').innerHTML='<button class="main" data-do="another">Try another day</button><button data-do="watch">See how WasteLens did it</button>'
  const last=r=>film[r].frames[film[r].frames.length-1];ways({you:{f:snap(mine.s),held:mine.hold},live:{f:last('live'),held:film.live.held},all:{f:last('all'),held:0}})
  graph(film.live.frames,true);$('#acts button').focus()
 }
 const random=()=>{let d;do d=REPLAY.lunches[Math.floor(Math.random()*REPLAY.lunches.length)];while(d.date===x?.date);return d}
 function mode(){
  const play=location.hash==='#play';stop();mine=play?{}:null;document.body.classList.toggle('mine',play)
  $('#tab-watch').toggleAttribute('aria-current',!play);$('#tab-play').toggleAttribute('aria-current',play);$('#three').textContent=play?'Your counter':'The same lunch, cooked three ways'
  load(play?random():x||REPLAY.lunches[0])
 }

 // Six weeks: one row a day, cooked both ways.
 function month(){
  const rows=REPLAY.lunches.map(d=>{const l=Trial.sizes(d);return {d,all:Trial.one(d,'all',K,{},l),low:Trial.one(d,'low',K,{},l),live:Trial.one(d,'live',K,{},l)}}),most=Math.max(...rows.map(r=>r.all.left)),t=(w,f)=>rows.reduce((a,r)=>a+r[w][f],0)
  $('#days').innerHTML=`<div class="dayhead"><span>Hot meals left over</span><span>Cook everything</span><span>WasteLens</span></div>`+rows.map(r=>`<button data-d="${r.d.date}"><span class="date">${new Date(r.d.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}</span><span class="bell" aria-hidden="true" style="--a:${r.live.left/most*100}%;--b:${r.all.left/most*100}%"><i class="bar"></i><i class="dot usual"></i><i class="dot ours"></i></span><span class="n">${r.all.left}</span><span class="n">${r.live.left}</span></button>`).join('')
  const dry=rows.filter(r=>r.low.short>r.all.short).length
  $('#sum').textContent=`Cooking everything left ${num(t('all','left'))} meals over ${rows.length} lunches. WasteLens left ${num(t('live','left'))} and ${t('live','short')?many(t('live','short'),'person','people')+' went without':'nobody went without'}. Cooking more only when it looked low left ${num(t('low','left'))}, but ran out on ${dry} of the ${rows.length} days and ${num(t('low','short'))} children got no lunch.`
 }
 // Any other real lunch. The full file is only loaded when someone asks.
 let every
 function others(){
  if(every)return;every=[];const s=document.createElement('script');s.src='data/nantes.js'
  s.onload=()=>{for(const l of Trial.lunches(NANTES))if(!l.strike&&l.half==='new')(every[l.name]??=[]).push(l);const names=Object.keys(every).sort()
   $('#pick-school').innerHTML=names.map(n=>`<option value="${n}"${n===x.name?' selected':''}>${Stage.school(n)}</option>`).join('');days()}
  document.head.append(s)
 }
 function days(){const list=every[$('#pick-school').value];$('#pick-day').innerHTML='<option value="">Choose a day</option>'+list.map((l,i)=>`<option value="${i}">${new Date(l.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</option>`).reverse().join('')}
 const up=()=>$('.lunch').scrollIntoView({behavior:calm?'auto':'smooth'})

 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return
  const d=b.dataset
  if(b.id==='play'||d.do==='play')toggle()
  else if(b.id==='speed'){slowly=!slowly;b.setAttribute('aria-pressed',slowly);b.textContent=slowly?'Speed up':'Slow down'}
  else if(d.do==='next'){const i=REPLAY.lunches.findIndex(l=>l.date===x.date);load(REPLAY.lunches[(i+1)%REPLAY.lunches.length]);toggle()}
  else if(d.do==='mine')location.hash='play'
  else if(d.do==='watch'){history.replaceState(null,'','index.html');mode();toggle()}
  else if(d.do==='another')load(random())
  else if(d.do==='begin'){mine.hold=Math.ceil(x.meals/K.tray)-$('#hold').value;mine.s=begin(mine.hold);mine.frames=[];$('#acts').innerHTML='<button class="main" id="heat" data-do="heat">Heat a tray</button>';mine.s.step();run();$('#heat').focus();go()}
  else if(d.do==='heat'){if(mine.s.start())run()}
  else if(d.d){if(mine)history.replaceState(null,'','index.html');const l=REPLAY.lunches.find(l=>l.date===d.d);if(mine)mode();load(l);up();toggle()}
 })
 document.addEventListener('input',e=>{
  if(e.target.id==='slide'){stop();show(+e.target.value)}
  if(e.target.id==='hold'){const v=+e.target.value,all=+e.target.max;$('#held').textContent=v===all?`Heat all ${all} trays`:`Heat ${v} trays, keep ${all-v} cold`;const s=begin(all-v);ways({you:{f:snap(s),held:all-v}});graph([snap(s)],false);$('#read').textContent=''}
 })
 $('#pick-school').addEventListener('change',days);$('#pick-day').addEventListener('change',e=>{if(e.target.value==='')return;load(every[$('#pick-school').value][+e.target.value]);up();toggle()})
 $('#other').addEventListener('toggle',others)
 $('#chart').addEventListener('pointermove',e=>{if(mine||!plot)return;const t=plot.time(e.clientX-$('#chart').getBoundingClientRect().left),F=film.live.frames,i=Math.max(0,Math.min(at,t-k.open+1)),f=F[i];read({...f,t:Math.max(k.open,f.now)},f.over)})
 $('#chart').addEventListener('pointerleave',()=>{if(!mine)graph(film.live.frames.slice(0,at+1),film.live.frames[at].over)})
 addEventListener('hashchange',mode);let wide=innerWidth;addEventListener('resize',()=>{if(innerWidth!==wide){wide=innerWidth;if(!mine)show(at)}})
 month();mode()
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
 // For the demo recorder: jump to a minute without waiting for the clock.
 window.WasteLens={go:show,load:d=>load(REPLAY.lunches.find(l=>l.date===d)),frames:()=>film.live.frames.length}
})()
