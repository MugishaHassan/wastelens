'use strict'
// My kitchen: the screen. All decisions come from kitchen-core.js and live.js.
;(()=>{
 const {$,clock,num,many}=Stage,KEY='wastelens.kitchen.3'
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 const groups=(n,size)=>Array.from({length:n},(_,i)=>({name:'Class '+(i+1),size}))
 const PLAIN={tray:10,cook:15,oven:3,open:720,close:795,groups:groups(10,22)}
 const CAME=[22,19,24,20,18,23,21,19,22,20] // the practice lunch: 208 people
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
 let store={set:null,log:[],day:null,quiet:false},real=null,view='',pick=null,rang=0,lock=null,lastSay=''
 try{store={...store,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
 const save=()=>{if(!real)try{localStorage.setItem(KEY,JSON.stringify(store))}catch{note='This browser is not saving. Your numbers will be lost when you close it.'}}
 let note=''
 const minute=()=>{const d=store.day;if(real)return d.open==null?store.set.open-1:Math.min(store.set.close,store.set.open+(Date.now()-d.t0)/1000);const t=new Date();return t.getHours()*60+t.getMinutes()+t.getSeconds()/60}
 const phase=()=>!store.set||view==='set'?'set':!store.day||store.day.open==null?'before':store.day.over||minute()>=store.set.close?'after':'live'
 const push=e=>{const l=store.day.events,p=l[l.length-1];if(e.k==='ate'&&p?.k==='ate'&&p.i===e.i)p.n=e.n;else l.push({t:minute(),...e});save();draw()}
 const newDay=()=>{const last=store.log.filter(r=>r.meals).at(-1);store.day={date:today(),meals:store.day?.meals??last?.meals??store.set.groups.reduce((a,g)=>a+g.size,0),events:[],hot:null}}

 function practise(){real=store;store={set:structuredClone(PLAIN),log:Kitchen.backdate([212,205,221,198,216,209,214,203],today()),day:{date:today(),meals:240,events:[],hot:null},quiet:real.quiet};view='';pick=null;draw(true)}
 function leave(){store=real;real=null;view='';pick=null;draw(true)}
 function wake(){navigator.wakeLock?.request('screen').then(l=>lock=l).catch(()=>{})}

 // The panel on the left: one instruction and the button that answers it.
 function panel(w,acts){
  $('#call').className='call '+w.tone;if($('#say').textContent!==w.title)$('#say').textContent=w.title;$('#why').textContent=w.why
  const html=acts.join('');if($('#acts').dataset.html!==html){const id=document.activeElement?.dataset?.do;$('#acts').innerHTML=html;$('#acts').dataset.html=html;if(id)$(`#acts [data-do="${id}"]`)?.focus()}
 }
 const btn=(d,t,c='')=>`<button data-do="${d}"${c&&` class="${c}"`}>${t}</button>`
 function tiles(g,mode,now){
  return `<ol class="line taps">${g.map((x,i)=>{const just=real&&mode==='live'&&x.state==='todo'&&now>=store.day.open+(i+1)*(store.set.close-store.day.open-4)/g.length
   return `<li class="${x.state==='todo'&&just?'just':x.state}"><button data-group="${i}" aria-pressed="${x.state==='done'}"${pick===i?' data-on':''}><b>${esc(x.name)}</b><span>${x.state==='away'?'away today':x.state==='done'?x.n+' ate':just?'just ate: tap':'usually '+x.size}</span></button></li>`}).join('')}</ol>`
 }
 function sheet(g,mode){
  if(pick==null||!g[pick])return ''
  const x=g[pick],n=esc(x.name)
  if(x.state==='away')return `<div class="sheet"><p><b>${n}</b> is away today</p>${btn('back','They are here')}</div>`
  if(mode==='before')return `<div class="sheet"><p><b>${n}</b>, usually ${x.size}</p>${btn('away','Away today')}</div>`
  return `<div class="sheet"><p><b>${n}</b></p><button data-do="less" aria-label="One fewer">−</button><output>${x.n}</output><button data-do="more" aria-label="One more">+</button><span>ate</span>${btn('back','Not yet')}${btn('away','Away today')}</div>`
 }

 function draw(jump){
  const p=phase(),now=store.set?minute():new Date().getHours()*60+new Date().getMinutes();document.body.dataset.phase=p
  $('#counter').hidden=p==='set';$('#graph').hidden=p!=='live'&&p!=='after';$('#fuse').hidden=true
  const swap=html=>{const s=$('#scene');if(s.dataset.html!==html){const f=document.activeElement,k=f&&s.contains(f)&&(f.dataset.group!=null?`[data-group="${f.dataset.group}"]`:f.dataset.do?`[data-do="${f.dataset.do}"]`:f.id?'#'+f.id:'');s.innerHTML=html;s.dataset.html=html;if(k)$(k,s)?.focus()}}
  const top=real?`<p class="flag">Practice: one second is one minute. Nothing is saved. ${btn('leave','Stop practising','plain')}</p>`:''
  if(p==='set'){
   $('#now').textContent=clock(real?719:now);$('#closes').textContent=''
   panel({tone:'cold',title:store.set?'Change your kitchen':'Try it before you set it up',why:store.set?'Your past lunches stay as they are.':'Practise with a sample kitchen first. The clock runs fast, and you tap each class as it eats.'},store.set?[btn('cancel','Keep it as it was')]:[btn('practise','Practise now','main')])
   if($('#scene').dataset.html!=='form')form()
  }else if(p==='before'){
   if(!store.day||store.day.date!==today())newDay()
   const d=store.day,s=store.set,plan=Kitchen.plan(s,store.log,d),all=Math.ceil(d.meals/s.tray),hot=d.hot??all-plan.cold,g=Kitchen.progress(s,d.events)
   d.cold=all-hot
   $('#now').textContent=clock(now);$('#closes').textContent='Doors open at '+clock(s.open)
   panel(Stage.first({...s,meals:d.meals},plan.counts,plan,plan.counts.length&&store.log.filter(r=>Stage.dayName(r.date)===Stage.dayName(d.date)).length>=3?Stage.dayName(d.date)+'s':'lunches'),
    [`<div class="step"><span>Trays you heat first</span><button data-do="hotless" aria-label="One tray fewer">−</button><output>${hot}</output><button data-do="hotmore" aria-label="One tray more">+</button></div>`,btn('open','Open the doors','main')])
   swap(top+`<h2>Today</h2><div class="fields"><label>Meals ordered for today<input type="number" id="meals" min="1" max="5000" inputmode="numeric" value="${d.meals}"></label></div><p id="oops" class="oops" role="alert"></p><p>Is a group away? Tap it.</p>${tiles(g,'before',now)}${sheet(g,'before')}${real?'':`<p>A tray takes ${s.cook} minutes, as you set it. If that is wrong, people can go without. ${d.timing!=null?btn('timed',`Tap when the tray is hot (${Math.max(0,Math.floor(now-d.timing))} min)`):btn('time','Time a tray now','plain')}</p><p>${btn('change','Change my kitchen','plain')} ${btn('practise','Practise first','plain')}</p>`}`)
   rack({k:{...s,meals:d.meals},cold:d.cold,ready:d.meals-d.cold*s.tray,stock:d.meals-d.cold*s.tray,loads:[],oven:[]},now)
  }else{
   const d=store.day,s=store.set,m=Kitchen.model(s,store.log,d,now),over=p==='after'
   $('#now').textContent=clock(now);$('#closes').textContent=over?'Lunch is over':'Lunch closes at '+clock(s.close)
   if(over){
    const left=Math.max(0,m.ready-m.ate);panel({tone:'cold',title:m.cold?`${many(m.cold,'tray')} stayed cold`:'Every tray was heated',why:`${num(m.ate)} people ate. ${many(left,'hot meal is','hot meals are')} left over.${real?'':' Save the count so the next lunch starts smarter.'}`},real?[btn('practise','Practise again','main'),btn('leave','Set up my kitchen')]:[btn('save','Save this lunch','main')])
   }else{
    const w=Stage.words(m.k,m.call,m.cold,m.n)
    if(!m.counts.length){w.title='Just count today';w.why='WasteLens needs 5 past lunches before it holds trays back. Tap each group as it eats.'}
    else if(m.late.length&&w.tone==='cold')w.why+=` Not tapped yet, so counted as usual: ${m.late.slice(0,3).map(g=>g.name).join(', ')}${m.late.length>3?' and '+(m.late.length-3)+' more':''}.`
    panel(w,[m.n?btn('in',`${many(m.n,'tray is','trays are')} in`,'main'):'',m.cold&&!m.n&&m.oven.length<s.oven?btn('one','Heat one anyway'):'',d.events.length?btn('undo','Undo'):'',btn('over','Lunch is over')].filter(Boolean))
    if(w.by){const f=$('#fuse'),from=Math.max(d.open,...d.events.filter(e=>e.k==='in').map(e=>e.t));f.hidden=false;$('i',f).style.width=Math.max(0,Math.min(100,(w.by-now)/Math.max(1,w.by-from)*100))+'%'}
    if(m.n&&Date.now()-rang>(real?6e3:2e4)){rang=Date.now();if(!store.quiet)Stage.ring()}else if(!m.n)rang=0
   }
   const g=m.groups
   swap(top+`<h2>${over?'Who ate':'Tap each group when it has eaten'}</h2>${tiles(g,over?'after':'live',now)}${sheet(g,'live')}${over?`<div class="fields"><label>People who came but got no lunch<input type="number" id="dry" min="0" max="5000" inputmode="numeric" value="${d.dry||0}"></label></div>`:`<p>${btn('sound',store.quiet?'Turn sound on':'Turn sound off','plain')} ${btn('ring','Test the sound','plain')}</p>`}`)
   rack({...m,stock:over?Math.max(0,m.ready-m.ate):m.stock},now,over);graph(m,now)
  }
  if(p!==lastSay){lastSay=p;if(jump)$('#say').focus({preventScroll:true})}
  records()
 }
 function rack(m,now,over){
  const sizes=Stage.trays(m.k.meals,m.k.tray,store.day.cold),first=sizes.length-store.day.cold,out=m.loads.filter(l=>l.isOut).length
  Stage.paint($('#trays'),sizes,{ready:first+out,oven:m.oven.map(l=>Math.max(.06,Math.min(1,(now-l.from)/m.k.cook))),stock:m.stock,over})
  $('#trays').style.setProperty('--n',Math.min(38,sizes.length));$('#hot').textContent=num(m.stock);$('#cold').textContent=m.cold
  const html=m.loads.map((l,i)=>l.isOut?'':btn('out-'+i,`Tray due ${clock(l.due)}: it is out`)).join(' ');if($('#ovens').innerHTML!==html)$('#ovens').innerHTML=html
 }
 let drawn=''
 function graph(m,now){
  if(!m.view){$('#graph').hidden=true;return}
  const d=store.day,key=Math.floor(now)+'|'+d.events.length+'|'+m.ate+'|'+innerWidth;if(key===drawn)return;drawn=key
  const points=[];for(let t=Math.floor(d.open);t<=now;t++){const e=d.events.filter(x=>x.t<=t),q=Kitchen.model(store.set,store.log,{...d,events:e},t);points.push({t,low:q.view.low,likely:q.view.likely,high:q.view.high,cooked:q.cooked})}
  points.push({t:now,low:m.view.low,likely:m.view.likely,high:m.view.high,cooked:m.cooked})
  Stage.chart($('#chart'),{open:d.open,close:store.set.close,meals:d.meals,points})
 }
 function records(){
  const rows=store.log.slice().sort((a,b)=>a.date<b.date?1:-1).slice(0,8),html=!store.set||!rows.length?'':`<h2>Past lunches</h2><div class="scroll" tabindex="0" role="region" aria-label="Past lunches"><table><tr><th scope="col">Day</th><th scope="col">People</th><th scope="col">Left over</th><th scope="col">Kept cold</th></tr>${rows.map(r=>`<tr><td>${new Date(r.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}</td><td>${r.n}</td>${r.typed?'<td colspan="2">typed in</td>':`<td>${r.left}</td><td>${r.cold}</td>`}</tr>`).join('')}</table></div>${real?'':`<p>${btn('csv','Download all as a spreadsheet','plain')} ${btn('erase','Erase everything','plain')}</p>`}`
  const all=(note?`<p class="oops">${note}</p>`:'')+html;if($('#records').dataset.html!==all){$('#records').innerHTML=all;$('#records').dataset.html=all}
 }

 // Setting up
 function form(){
  const s=store.set||PLAIN,wd=Stage.dayName(today()),same=store.log.filter(r=>r.typed).map(r=>r.n)
  $('#scene').dataset.html='form'
  $('#scene').innerHTML=`<form id="form" novalidate><h2>${store.set?'Your kitchen':'Or set up your own kitchen'}</h2><div class="fields three">
<label>People one tray feeds<input type="number" name="tray" min="1" max="500" value="${s.tray}" inputmode="numeric"></label>
<label>Minutes to heat a tray<input type="number" name="cook" min="1" max="240" value="${s.cook}" inputmode="numeric"></label>
<label>Trays the oven takes<input type="number" name="oven" min="1" max="60" value="${s.oven}" inputmode="numeric"></label>
<label>Doors open<input type="time" name="open" value="${clock(s.open)}"></label>
<label>Lunch closes<input type="time" name="close" value="${clock(s.close)}"></label></div>
<label class="wide">Groups that come to eat, one on each line, with the usual number<textarea name="groups" rows="5">${esc(s.groups.map(g=>g.name+', '+g.size).join('\n'))}</textarea></label>
${store.set?'':`<label class="wide">How many people came on your last ${wd}s? Newest last, 5 numbers or more. Leave it empty if you don't know.<input type="text" name="past" inputmode="numeric" placeholder="212, 205, 221, 198, 216"></label>`}
<p id="oops" class="oops" role="alert"></p><button class="solid">Save my kitchen</button></form>`
 }
 const mins=v=>{const m=/^(\d{1,2}):(\d\d)$/.exec(v);return m?+m[1]*60+ +m[2]:NaN}
 function submit(f){
  const v=n=>f.elements[n].value.trim(),bad=(n,t)=>{$('#oops').textContent=t;f.elements[n].setAttribute('aria-invalid','true');f.elements[n].focus()}
  for(const e of f.elements)e.removeAttribute('aria-invalid')
  const s={tray:+v('tray'),cook:+v('cook'),oven:+v('oven'),open:mins(v('open')),close:mins(v('close'))}
  for(const [n,t,m] of [['tray','People one tray feeds must be a whole number from 1 to 500.',500],['cook','Minutes to heat a tray must be a whole number from 1 to 240.',240],['oven','Trays the oven takes must be a whole number from 1 to 60.',60]])if(!Number.isInteger(s[n])||s[n]<1||s[n]>m)return bad(n,t)
  if(!(s.close-s.open>=15))return bad('close','Lunch must close at least 15 minutes after the doors open.')
  s.groups=[];for(const line of v('groups').split('\n').filter(l=>l.trim())){const m=/^(.*?)[,;\t ]+(\d{1,4})\s*$/.exec(line);if(!m||!+m[2])return bad('groups',`Write "${line.trim().slice(0,30)}" as a name, a comma and the usual number, like: Class 1, 22`);s.groups.push({name:m[1].trim()||'Group '+(s.groups.length+1),size:+m[2]})}
  if(!s.groups.length||s.groups.length>80)return bad('groups','Add between 1 and 80 groups.')
  if(f.elements.past&&v('past')){const n=v('past').split(/[^\d.]+/).filter(Boolean).map(Number);if(n.some(x=>!Number.isInteger(x)||x<1||x>5000)||n.length<5)return bad('past','Type at least 5 whole numbers, or leave this empty.');store.log=Kitchen.backdate(n.slice(-8),today())}
  store.set=s;store.day=null;view='';pick=null;save();draw(true)
 }

 document.addEventListener('submit',e=>{e.preventDefault();submit(e.target)})
 document.addEventListener('change',e=>{
  if(e.target.id==='meals'){const n=+e.target.value;if(!Number.isInteger(n)||n<1||n>5000){$('#oops').textContent='Meals must be a whole number from 1 to 5,000.';return}store.day.meals=n;store.day.hot=null;save();draw()}
  if(e.target.id==='dry'){store.day.dry=Math.max(0,Math.min(5000,Math.round(+e.target.value)||0));save()}
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return
  const a=b.dataset.do,d=store.day,s=store.set
  if(b.dataset.group!=null){const i=+b.dataset.group,g=Kitchen.progress(s,d.events)[i];pick=pick===i&&g.state!=='todo'?null:i;if(phase()!=='before'&&g.state==='todo')push({k:'ate',i,n:real?CAME[i]:g.size});else draw();return}
  if(!a)return
  const g=pick!=null&&s?Kitchen.progress(s,d.events)[pick]:null,all=s&&d?Math.ceil(d.meals/s.tray):0
  if(a==='practise')practise()
  else if(a==='leave')leave()
  else if(a==='change'){view='set';$('#scene').dataset.html='';draw(true)}
  else if(a==='cancel'){view='';draw(true)}
  else if(a==='away'){push({k:'away',i:pick});if(phase()==='before'){d.hot=null;draw()}}
  else if(a==='back'){push({k:'back',i:pick});if(phase()==='before'){d.hot=null;draw()}else if(g.state==='done')pick=null;draw()}
  else if(a==='less')push({k:'ate',i:pick,n:Math.max(0,g.n-1)})
  else if(a==='more')push({k:'ate',i:pick,n:g.n+1})
  else if(a==='hotless'){d.hot=Math.max(1,all-d.cold-1);draw()}
  else if(a==='hotmore'){d.hot=Math.min(all,all-d.cold+1);draw()}
  else if(a==='time'){d.timing=minute();save();draw()}
  else if(a==='timed'){s.cook=Math.min(240,Math.max(1,Math.ceil(minute()-d.timing)));d.timing=null;d.hot=null;save();draw()}
  else if(a==='open'){
   if(!real){const t=minute();if(t>s.close-5||t<s.open-60){$('#oops').textContent=`It is ${clock(t)}, and your lunch runs from ${clock(s.open)} to ${clock(s.close)}. Come back then, change your times, or practise first.`;return}d.open=Math.min(s.open,Math.floor(t));wake()}
   else{d.t0=Date.now();d.open=s.open}
   pick=null;if(!store.quiet)Stage.unlock();save();draw(true)}
  else if(a==='in')push({k:'in',n:Kitchen.model(s,store.log,d,minute()).n||1})
  else if(a==='one')push({k:'in',n:1})
  else if(a.startsWith('out-'))push({k:'out',i:+a.slice(4)})
  else if(a==='undo'){d.events.pop();pick=null;save();draw()}
  else if(a==='over'){d.over=true;save();draw(true)}
  else if(a==='sound'){store.quiet=!store.quiet;save();draw()}
  else if(a==='ring')Stage.ring()
  else if(a==='save'){const m=Kitchen.model(s,store.log,d,s.close);store.log=store.log.filter(r=>r.date!==d.date).concat({date:d.date,n:m.ate+(d.dry||0),meals:d.meals,left:Math.max(0,m.ready-m.ate),cold:m.cold});store.day=null;lock?.release();save();newDay();store.day.done=true;draw(true)}
  else if(a==='csv'){const u=URL.createObjectURL(new Blob(['\ufeff'+Kitchen.csv(store.log)],{type:'text/csv'})),l=document.createElement('a');l.href=u;l.download='wastelens-lunches.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1e3)}
  else if(a==='erase'){if(b.dataset.sure){try{localStorage.removeItem(KEY)}catch{}store={set:null,log:[],day:null,quiet:false};view='';pick=null;$('#scene').dataset.html='';draw(true)}else{b.dataset.sure=1;b.textContent='Press again to erase your kitchen and every past lunch'}}
 })
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!real&&phase()==='live')wake();draw()}})
 addEventListener('resize',()=>draw())
 setInterval(()=>{if(phase()!=='set')draw()},1000)
 draw()
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
})()
