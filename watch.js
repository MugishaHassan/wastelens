'use strict'
// The front page: replay a real lunch, or run it yourself.
;(()=>{
 const {$,clock,num,many}=Stage
 const K={...Trial.KITCHEN,open:720,close:720+Trial.KITCHEN.minutes},WAYS={all:'Heat everything first',low:'Heat more when it looks low',live:'WasteLens',you:'You'}
 const calm=matchMedia('(prefers-reduced-motion:reduce)').matches
 const FIRST=REPLAY.lunches.find(l=>l.date===REPLAY.first)
 let x,k,line,counts,film,at=0,timer=0,slowly=false,mine=null,plot

 const snap=s=>({now:s.now,done:s.done,came:s.came,stock:s.stock,queue:s.queue.length,cold:s.cold,cooked:s.cooked,ready:Math.ceil(s.first/K.tray)+s.ovens.filter(o=>o.out).length,
  oven:s.ovens.filter(o=>!o.out).map(o=>Math.max(.06,Math.min(1,(s.now-o.from)/K.cook))),say:s.say,began:s.began,over:s.over,low:s.view?.low,likely:s.view?.likely,high:s.view?.high})
 function shoot(rule){
  const s=Trial.start(x,rule,K,{},line);if(rule==='live')s.see()
  const frames=[snap(s)];while(!s.over){s.step();frames.push(snap(s))}
  return {frames,end:s.result(),held:s.held}
 }
 // A call starts here: it was not on the screen a minute ago.
 const standing=f=>f.say?.say==='start'&&!f.began
 const called=i=>{const F=film.live.frames;return i>0&&standing(F[i])&&!standing(F[i-1])}
 function load(lunch){
  stop();x=lunch;k={...K,meals:x.meals};line=Trial.sizes(x);film={};for(const r of ['all','low','live'])film[r]=shoot(r)
  const base=line.shares,sum=base.reduce((a,b)=>a+b,0);line.usual=base.map(b=>Math.round(b/sum*x.usual))
  const p=Live.plan(k,Live.expect(x.past,x.meals),base.reduce((a,b,i)=>a+(line.sizes[i]?b:0),0)/sum)
  film.first=Stage.first(k,x.past,p,Stage.dayName(x.date)+'s');film.first.why=film.first.why.replace('Your last','The last').replace('your last','the last')
  $('#where').textContent=Stage.school(x.name)+', '+Stage.longDate(x.date)
  const away=line.sizes.filter(n=>!n).length
  $('#facts').textContent=`${num(x.meals)} chilled meals, ${K.tray} to a tray. The oven takes ${K.oven} trays and needs ${K.cook} minutes.${away?` ${many(away,'class is','classes are')} away.`:''}`
  const o=REPLAY.others;$('#others').textContent=x.name===REPLAY.name&&x.date===REPLAY.first?` In ${num(o.times)} other made-up lines for this day, heating more when it looks low ran out ${num(o.low)} times, and WasteLens ${o.live?many(o.live,'time'):'never'}.`:''
  const i=x.name===REPLAY.name?rows.findIndex(r=>r.d.date===x.date):-1;if(i>=0&&quiet(rows[i]))$('#facts').textContent+=` This is a quiet day: trays stayed cold on ${rows.filter(quiet).length} of that year's ${rows.length} lunches.`
  $('#line').innerHTML=line.sizes.map((n,i)=>`<li><b>Class ${i+1}</b><span></span></li>`).join('')
  $('#slide').max=film.live.frames.length-1
  $('#marks').innerHTML=film.live.frames.map((f,i)=>called(i)?`<i style="left:${i/(film.live.frames.length-1)*100}%"></i>`:'').join('')
  if(i>=0)choose(i)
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
  if(b.short>a.short)return {tone:'cold',title:'This one was too close',why:`${num(x.n)} people came and ${b.short} went without. Heating everything would have fed ${b.short-a.short} more.`}
  return saved?{tone:'cold',title:`${many(b.cold,'tray')} stayed cold`,why:`${num(x.n)} people came. ${out} ${many(b.left,'hot meal was','hot meals were')} left over, not ${num(a.left)}.`}:{tone:'cold',title:a.left<K.tray?'Every tray was needed':'Every tray went in',why:`${num(x.n)} people came. ${out} ${a.left?`${many(a.left,'hot meal was','hot meals were')} left over, the same as heating everything first.`:'No food was left over.'}`}
 }
 function show(i){
  const F=film.live.frames;at=Math.max(0,Math.min(F.length-1,i));const f=F[at]
  const w=!at?film.first:f.over?ending():f.began?{tone:'hot',title:`${many(f.began,'tray')} ${f.began===1?'goes':'go'} in`,why:`Hot at ${clock(f.now+K.cook)}. In this replay the cook takes ${Trial.USUAL.answer} minutes to answer each call.`}:Stage.words(k,f.say,f.cold);panel(w,f)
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
  show(at+1);const f=film.live.frames[at],now=called(at)
  timer=setTimeout(tick,now?(slowly?3600:1900):f.began?(slowly?2400:1100):slowly?900:300)
  if(f.over){stop();show(at)}
 }
 function stop(){clearTimeout(timer);timer=0}
 const toggle=()=>{if(timer){stop();show(at);return}if(at>=film.live.frames.length-1)at=0;timer=setTimeout(tick,calm?0:250);show(at)}

 // Run it yourself: same lunch code, the person decides.
 function setup(){
  stop();mine={hold:0,s:null,frames:[]};const p=film.first;document.body.classList.add('mine')
  $('#call').className='call cold';$('#now').textContent=clock(k.open-1);$('#closes').textContent='Doors open at '+clock(k.open)
  $('#say').textContent='You run the kitchen';$('#why').textContent=p.why.replace(/ So [^.]*almost sure to be needed\.$/,'')+' How many trays do you heat before the doors open?'
  const all=Math.ceil(x.meals/K.tray),most=Math.floor(x.meals/K.tray)
  $('#acts').innerHTML=`<label class="first"><input type="range" id="hold" aria-label="Trays to heat before the doors open" min="${all-Math.min(most,15)}" max="${all}" value="${all}"><output id="held">Heat all ${all} trays</output></label><button class="main" data-do="begin">Open the doors</button>`;$('#acts').dataset.html=''
  $('#fuse').hidden=true;const s=begin(0);crowd(snap(s));ways({you:{f:snap(s),held:0}});graph([snap(s)],false);$('#read').textContent=''
 }
 const begin=hold=>Trial.start(x,'hand',K,{hold},line)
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
  $('#why').textContent=`${num(x.n)} people came. You had ${many(you.left,'meal')} left over and ${num(you.short)} went without. WasteLens: ${num(us.left)} and ${num(us.short)}. Heating everything: ${num(all.left)} and ${num(all.short)}.`
  $('#closes').textContent='Lunch is over'
  $('#acts').innerHTML='<button class="main" data-do="another">Try another day</button><button data-do="watch">See how WasteLens did it</button>'
  const last=r=>film[r].frames[film[r].frames.length-1];ways({you:{f:snap(mine.s),held:mine.hold},live:{f:last('live'),held:film.live.held},all:{f:last('all'),held:0}})
  graph(film.live.frames,true);$('#acts button').focus()
 }
 // Half quiet days, half full ones, so that nobody can guess.
 const random=()=>{const calm=Math.random()<.5;let r;do r=rows[Math.floor(Math.random()*rows.length)];while(r.d.date===x?.date||quiet(r)!==calm);return r.d}
 function mode(){
  const play=location.hash==='#play';stop();mine=play?{}:null;document.body.classList.toggle('mine',play)
  $('#tab-watch').toggleAttribute('aria-current',!play);$('#tab-play').toggleAttribute('aria-current',play);$('#three').textContent=play?'Your counter':'The same lunch, cooked three ways'
  load(play?random():x||FIRST)
 }

 // One school year: every lunch, cooked three ways.
 const rows=REPLAY.lunches.map(d=>{const [held,a,b,cold,c,e,f,g]=d.is;return {d,held,live:{left:a,short:b,cold},all:{left:c,short:e},low:{left:f,short:g}}}),quiet=r=>r.live.cold>0
 const total=(w,f)=>rows.reduce((a,r)=>a+r[w][f],0),short=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),plainDay=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
 let bars,chosen=0
 function year(){
  const n=rows.filter(quiet).length,cold=total('live','cold'),more=total('live','short')-total('all','short'),dry=rows.filter(r=>r.low.short>r.all.short).length
  $('#title-year').textContent=`One school year, ${rows.length} lunches`
  $('#most').textContent=`On ${rows.length-n} of them every tray went in the oven, and WasteLens changed nothing. On the other ${n} it kept ${many(cold,'tray')} cold.`
  $('#sum').textContent=`So ${num(total('live','left'))} hot meals were left over in the year, not ${num(total('all','left'))}, and ${more?many(more,'more person','more people')+' went without':'nobody else went without'}. Heating more only when food looked low left ${num(total('low','left'))}, but it ran out on ${many(dry,'day')} and ${num(total('low','short')-total('all','short'))} children got no lunch.`
  $('#span').textContent=`${Stage.school(REPLAY.name)}: every lunch from ${plainDay(rows[0].d.date)} to ${plainDay(rows.at(-1).d.date)}, except days when most of the city stayed home.`
  $('#lunch').max=rows.length-1
  $('#lunches').innerHTML='<tr><th scope="col">Day</th><th scope="col">Ordered</th><th scope="col">Came</th><th scope="col">Left over, all heated</th><th scope="col">Left over, WasteLens</th></tr>'+rows.map(r=>`<tr><td>${short(r.d.date)}</td><td>${r.d.meals}</td><td>${r.d.n}</td><td>${r.all.left}</td><td>${r.live.left}</td></tr>`).join('')
 }
 // Grey is what stays over when everything is heated. Blue, in front of it, is what WasteLens leaves. The grey you can see is what it saved.
 function strip(){
  const box=$('#strip'),W=Math.max(300,box.clientWidth||720),H=W<520?190:230,L=34,B=24,T=8,top=Math.ceil(Math.max(...rows.map(r=>r.all.left))/20)*20,step=(W-L)/rows.length,y=v=>T+(H-T-B)*(1-v/top),bar=Math.max(2,step-Math.max(1,step*.24)),f=v=>v.toFixed(1)
  let months='',was='',gone=-99;rows.forEach((r,i)=>{const m=new Date(r.d.date+'T12:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});if(m!==was){was=m;const x=L+i*step;if(x-gone>30){months+=`<text class="tick" x="${f(x)}" y="${H-6}">${m}</text>`;gone=x}}})
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${[0,1,2].map(i=>i*top/2).map(v=>`<path class="grid" d="M${L} ${f(y(v))}H${W}"/><text class="tick" x="${L-6}" y="${f(y(v)+4)}" text-anchor="end">${v}</text>`).join('')}<rect class="here" y="${T}" width="${f(step)}" height="${H-T-B}"/>${rows.map((r,i)=>`<rect class="was" x="${f(L+i*step+(step-bar)/2)}" y="${f(y(r.all.left))}" width="${f(bar)}" height="${f(y(0)-y(r.all.left))}"/><rect class="ours" x="${f(L+i*step+(step-bar)/2)}" y="${f(y(r.live.left))}" width="${f(bar)}" height="${f(y(0)-y(r.live.left))}"/>`).join('')}${months}</svg>`
  bars={at:px=>Math.max(0,Math.min(rows.length-1,Math.floor((px-L)/step))),x:i=>L+i*step};box.parentNode.style.setProperty('--left',L+'px');choose(chosen)
 }
 function choose(i){
  chosen=i;const r=rows[i],gap=r.all.left-r.live.left;$('#lunch').value=i;$('#lunch').setAttribute('aria-valuetext',short(r.d.date));$('#strip .here')?.setAttribute('x',bars.x(i).toFixed(1))
  $('#that').textContent=`${short(r.d.date)}: ${num(r.d.n)} people came, for ${num(r.d.meals)} meals. ${gap?`${num(r.live.left)} hot meals left over, not ${num(r.all.left)}.${r.all.left>=40&&r.live.left>.7*r.all.left?` Nobody saw this coming: the ${Stage.dayName(r.d.date)}s before fed ${num(Math.min(...r.d.past.map(p=>p.n)))} to ${num(Math.max(...r.d.past.map(p=>p.n)))}, so only ${many(r.held,'tray')} had been kept cold.`:''}`:r.all.left?`${num(r.all.left)} left over either way.`:'Nothing left over either way.'}`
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
  else if(d.do==='that'||d.do==='normal'){
   if(d.do==='normal')choose(rows.reduce((a,r,i)=>!quiet(r)&&r.d.n<=r.d.meals&&r.all.left<K.tray&&(a<0||r.held>rows[a].held)?i:a,-1))
   if(mine)history.replaceState(null,'','index.html');const l=rows[chosen].d;if(mine)mode();load(l);up();toggle()}
 })
 document.addEventListener('input',e=>{
  if(e.target.id==='slide'){stop();show(+e.target.value)}
  if(e.target.id==='lunch')choose(+e.target.value)
  if(e.target.id==='hold'){const v=+e.target.value,all=+e.target.max;$('#held').textContent=v===all?`Heat all ${all} trays`:`Heat ${v} trays, keep ${all-v} cold`;const s=begin(all-v);ways({you:{f:snap(s),held:all-v}});graph([snap(s)],false);$('#read').textContent=''}
 })
 $('#pick-school').addEventListener('change',days);$('#pick-day').addEventListener('change',e=>{if(e.target.value==='')return;load(every[$('#pick-school').value][+e.target.value]);up();toggle()})
 $('#other').addEventListener('toggle',others)
 $('#strip').addEventListener('click',e=>choose(bars.at(e.clientX-$('#strip').getBoundingClientRect().left)))
 $('#chart').addEventListener('pointermove',e=>{if(mine||!plot)return;const t=plot.time(e.clientX-$('#chart').getBoundingClientRect().left),F=film.live.frames,i=Math.max(0,Math.min(at,t-k.open+1)),f=F[i];read({...f,t:Math.max(k.open,f.now)},f.over)})
 $('#chart').addEventListener('pointerleave',()=>{if(!mine)graph(film.live.frames.slice(0,at+1),film.live.frames[at].over)})
 addEventListener('hashchange',mode);let wide=innerWidth;addEventListener('resize',()=>{if(innerWidth!==wide){wide=innerWidth;strip();if(!mine)show(at)}})
 year();strip();mode()
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
 // For the demo recorder: jump to a minute without waiting for the clock.
 window.WasteLens={go:show,load:d=>load(REPLAY.lunches.find(l=>l.date===d)),frames:()=>film.live.frames.length}
})()
