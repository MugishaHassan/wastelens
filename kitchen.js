'use strict'
// My kitchen: the screen. All decisions come from kitchen-core.js and live.js.
;(()=>{
 const {$,clock,num,many}=Stage,KEY='wastelens.kitchen.3',DAY=864e5
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 const week=d=>new Date(Date.parse(d+'T12:00:00Z')+7*DAY).toISOString().slice(0,10)
 const PLAIN={tray:10,cook:15,oven:6,open:720,close:795,groups:Array.from({length:10},(_,i)=>({name:'Class '+(i+1),size:22}))}
 const CAME=[22,19,24,20,18,23,21,19,22,20] // the practice lunch: 208 people
 const MEALS='Meals must be a whole number from 1 to 5,000.'
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
 let store={set:null,log:[],day:null},real=null,view='',pick=null,strip=null,rang=0,lock=null,sleepy=false,lastSay='',note='',tapped=0,kept=''
 try{store={...store,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
 // Only a change is written, so that a second window does not undo what was tapped in this one.
 const save=()=>{const s=JSON.stringify(store);if(!real&&s!==kept)try{localStorage.setItem(KEY,s);kept=s}catch{note='This browser is not saving. Your numbers will be lost when you close it.'}}

 // In practice one second is one minute, and the clock waits while a call is up. An old lunch that was never saved is over.
 const old=()=>!real&&store.day?.open!=null&&store.day.date!==today()
 const minute=()=>{const d=store.day,s=store.set;if(real)return d.open==null?s.open-1:Math.min(s.close,d.clock);if(old())return s.close;const t=new Date();return t.getHours()*60+t.getMinutes()+t.getSeconds()/60}
 const phase=()=>{const d=store.day;return !store.set||view==='set'?'set':d?.saved&&d.date===today()?'saved':d?.open==null?'before':d.over||minute()>=store.set.close?'after':'live'}
 const model=(now=minute())=>Kitchen.model(store.set,store.log,store.day,now),own=e=>e.k!=='call'&&e.k!=='gone'
 const newDay=()=>{const last=store.log.filter(r=>r.meals).at(-1);store.day={date:today(),meals:store.day?.meals??last?.meals??store.set.groups.reduce((a,g)=>a+g.size,0),events:[],hot:null,since:minute()}}
 // The sound can be turned off for one lunch. The next day it is on again.
 const quiet=()=>!!store.day?.quiet,ring=()=>{if(!quiet())Stage.ring()},mute=()=>quiet()||!Stage.heard()
 // Rings every 20 seconds while something waits for the cook, in practice every 6.
 const nag=()=>{if(Date.now()-rang>(real?6e3:2e4)){rang=Date.now();ring()}}
 // Someone who has just tapped a group gets a few seconds to add the number before WasteLens decides.
 const typing=()=>{const e=store.day.events.findLast(own);return e?.k==='ate'&&e.n==null&&e.i===pick&&minute()-e.t<.2}
 function decide(){
  if(phase()!=='live'||typing())return
  const d=store.day,now=minute();for(let i=0;i<9;i++){const e=Kitchen.due(store.set,store.log,d,now);d.checked=now;if(!e)break;d.events.push(e)}
 }
 // In practice the first three groups are counted by hand, to learn how. The clock waits for the number.
 const taught=()=>store.day.events.filter(e=>e.k==='ate').length>2,picking=()=>pick!=null&&Kitchen.progress(store.set,store.day.events)[pick].state==='done'&&Kitchen.progress(store.set,store.day.events)[pick].n==null
 const push=e=>{const p=store.day.events.findLast(own);if(phase()==='after')store.day.dry=null;if(e.k==='ate'&&p?.k==='ate'&&p.i===e.i)p.n=e.n;else store.day.events.push({t:minute(),...e});decide();save();draw()}
 function tick(){
  const p=phase();if(p==='set')return
  if(p==='live'){if(real&&!model().up&&!picking())store.day.clock++;decide();save()}
  draw()
 }

 function practise(){real=store;store={set:structuredClone(PLAIN),log:Kitchen.backdate([212,205,221,198,216,209,214,203],today()).map(r=>({...r,tapped:r.n,missed:0})),day:{date:today(),meals:240,events:[],hot:null,quiet:quiet()}};view='';pick=null;draw(true)}
 function leave(){store=real;real=null;view='';pick=null;$('#scene').dataset.html='';draw(true)}
 function wake(){const no=()=>{sleepy=!document.hidden};if(!navigator.wakeLock)return no();navigator.wakeLock.request('screen').then(l=>{lock=l;sleepy=false}).catch(no)}
 const oops=(t,f)=>{$('#oops').textContent=t;if(f){f.setAttribute('aria-invalid','true');f.focus()}}

 // The panel on the left: one instruction and the button that answers it.
 function panel(w,acts){
  $('#call').className='call '+w.tone;if($('#say').textContent!==w.title)$('#say').textContent=w.title;$('#why').textContent=w.why
  const html=acts.filter(Boolean).join('');if($('#acts').dataset.html!==html){const id=document.activeElement?.dataset?.do;$('#acts').innerHTML=html;$('#acts').dataset.html=html;if(id)$(`#acts [data-do="${id}"]`)?.focus()}
 }
 const btn=(d,t,c='',more='')=>`<button data-do="${d}"${c&&` class="${c}"`}${more}>${t}</button>`
 function tiles(g,mode,now){
  return `<ol class="line taps">${g.map((x,i)=>{const just=real&&mode==='live'&&x.state==='todo'&&now>=store.day.open+(i+1)*(store.set.close-store.day.open-4)/g.length
   return `<li class="${just?'just':x.state}"><button data-group="${i}" aria-pressed="${x.state==='done'}"${pick===i?' data-on':''}><b>${esc(x.name)}</b><span>${x.state==='away'?'away today':x.state==='done'?x.n==null?'ate, not counted':x.n+' ate':just?'just ate: tap':'usually '+x.size}</span></button></li>`}).join('')}</ol>`
 }
 function sheet(g,mode){
  if(pick==null||!g[pick])return ''
  const x=g[pick],n=esc(x.name)
  if(x.state==='away')return `<div class="sheet"><p><b>${n}</b> is away today</p>${btn('back','They are here')}</div>`
  if(mode==='before')return `<div class="sheet"><p><b>${n}</b>, usually ${x.size}</p>${btn('away','Away today')}</div>`
  if(x.state==='todo')return ''
  const from=strip??Math.max(0,x.size-6)
  const hint=real&&x.n==null?CAME[pick]:null
  return `<div class="sheet"><p><b>${n}</b>: ${hint!=null?`the server counted ${hint}. Press that number.`:'how many ate?'}</p><div class="picks">${from?btn('less','Fewer'):''}${Array.from({length:10},(_,i)=>`<button data-do="n" data-n="${from+i}"${hint===from+i?' class="hint"':''} aria-pressed="${x.n===from+i}">${from+i}</button>`).join('')}${btn('more','More')}</div><p>${btn('back','Not eaten yet','plain')} ${btn('away','Away today','plain')}</p></div>`
 }
 const choice=(name,value,label,is)=>`<label><input type="radio" name="${name}" value="${value}"${is===value?' checked':''}> ${label}</label>`
 const spoken=d=>Stage.dayName(d)+' '+new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'})

 function draw(jump){
  const p=phase(),s=store.set;if(p==='before'&&(!store.day||store.day.date!==today()||store.day.saved))newDay()
  const d=store.day,now=s?minute():new Date().getHours()*60+new Date().getMinutes();document.body.dataset.phase=p
  $('#counter').hidden=p==='set'||p==='saved';$('#graph').hidden=p!=='live'&&p!=='after';$('#fuse').hidden=true;$('#now').textContent=clock(p==='set'&&real?719:now);$('#closes').textContent=''
  const swap=html=>{const box=$('#scene');if(box.dataset.html===html)return
   const f=document.activeElement,inside=f&&box.contains(f);if(inside&&f.tagName==='INPUT'&&f.value!==f.defaultValue&&!jump)return // someone is typing
   const k=inside&&(f.dataset.group!=null?`[data-group="${f.dataset.group}"]`:f.dataset.do?`[data-do="${f.dataset.do}"]${f.dataset.n?`[data-n="${f.dataset.n}"]`:''}`:f.type==='radio'?`[name="${f.name}"][value="${f.value}"]`:f.id?'#'+f.id:'');box.innerHTML=html;box.dataset.html=html;if(k)$(k,box)?.focus()}
  const top=real?`<p class="flag">Practice: one second is one minute, and the clock waits when you are called. Nothing is saved. ${btn('leave','Stop practising','plain')}</p>`:''
  if(p==='set'){
   panel({tone:'cold',title:s?'Change your kitchen':'Try it before you set it up',why:s?'Your past lunches stay as they are.':'Practise with a sample kitchen first. The clock runs fast, and you tap each class as it eats.'},s?[btn('cancel','Keep it as it was')]:[btn('practise','Practise now','main')])
   if($('#scene').dataset.html!=='form')form()
  }else if(p==='saved'){
   const r=d.saved,next=week(r.date),plan=Kitchen.plan(s,store.log,{date:next,meals:r.meals,events:[]}),lack=5-store.log.length,name=Stage.dayName(next)
   panel({tone:'cold',title:lack>0?`Saved. ${many(lack,'more lunch','more lunches')} to go.`:plan.cold?`Saved. Next ${name}, keep ${plan.cold} cold.`:'Saved',
    why:lack>0?'WasteLens needs 5 past lunches before it holds trays back.':`If ${num(r.meals)} meals are ordered next ${name}, heat ${many(Math.ceil(plan.first/s.tray),'tray')} before the doors open${plan.cold?' and keep the rest sealed':''}.`},[btn('again','Plan another lunch')])
   swap(`<h2>${spoken(r.date)}</h2><p>${many(r.n,'person','people')} came and ${num(r.meals)} meals were ordered. ${r.cold?many(r.cold,'tray')+' stayed cold'+(r.fate?` and will be ${Kitchen.FATES[r.fate]}`:''):'Every tray was heated'}, and ${many(r.left,'hot meal was','hot meals were')} left over.</p><p>${btn('change','Change my kitchen','plain')}</p>`)
  }else if(p==='before'){
   const plan=Kitchen.plan(s,store.log,d),all=Math.ceil(d.meals/s.tray),hot=d.hot??all-plan.cold,g=Kitchen.progress(s,d.events);d.cold=all-hot
   $('#closes').textContent='Doors open at '+clock(s.open)
   const w=Stage.first({...s,meals:d.meals},plan.past,plan,plan.past.length&&store.log.filter(r=>r.date<d.date&&Stage.dayName(r.date)===Stage.dayName(d.date)).length>=Live.RULE.least?Stage.dayName(d.date)+'s':'lunches'),loads=Math.ceil(hot/s.oven)
   if(d.hot!=null&&hot!==all-plan.cold)w.title=d.cold?`Heat ${many(hot,'tray')}. Keep ${d.cold} cold.`:`Heat all ${many(hot,'tray')}`
   // Somebody who opens WasteLens after the first load should have gone in is told what is still possible.
   const start=plan.start(hot),behind=!real&&(d.since??0)>start&&now<s.close,can=Math.min(hot,plan.hotBy(now,s.open));d.behind=behind
   // This screen was here before the doors opened, and nobody has said that they are open.
   const forgot=!real&&!d.off&&d.cold>0&&d.asking==null&&(d.since??0)<s.open&&now>=s.open&&now<s.close-5,alone=Kitchen.alone(s,store.log,d);d.alone=alone
   w.why+=real?' In this practice they are hot already.':behind?` The first load was due at ${clock(start)}. ${can>=hot?'There is still time if it goes in now.':`If nothing is in yet, ${can?`only ${many(can,'tray')} can be hot when the doors open`:'no tray will be hot when the doors open'}.`}`:` ${loads>1?`Put the first of ${loads} loads in at ${clock(start)}`:`Put ${hot===1?'it':'them'} in at ${clock(start)}`}.`
   if(d.typed!=null)panel({tone:'cold',title:'How many meals today?',why:MEALS},[])
   else if(forgot){nag();if(!d.asked){d.asked=true;scrollTo({top:0})}panel({tone:'hot',title:'Are the doors open?',why:'WasteLens watches the line only after you press this. Until then it calls no tray. Then tap the groups that have eaten.'},[btn('open','The doors are open','main'),btn('off','No lunch today')])}
   else if(d.asking!=null)panel({tone:'cold',title:'How many trays are hot?',why:'Count only the trays that are ready to serve now. WasteLens calls the others when they are needed.'},[`<div class="step"><span>Hot now</span><button data-do="hotless" aria-label="One tray fewer">−</button><output>${d.asking}</output><button data-do="hotmore" aria-label="One tray more">+</button></div>`,btn('open','Open the doors','main'),d.asking!==d.wanted?btn('planned',`All ${d.wanted} are hot`):''])
   else panel(w,[`<div class="step"><span>Trays you heat first</span><button data-do="hotless" aria-label="One tray fewer">−</button><output>${hot}</output><button data-do="hotmore" aria-label="One tray more">+</button></div>`,btn('open','Open the doors','main')])
   swap(top+`<h2>Today</h2><div class="fields"><label>Meals for today<input type="number" id="meals" min="1" max="5000" inputmode="numeric" value="${esc(d.typed??d.meals)}"></label></div><p id="oops" class="oops" role="alert"></p><p>Is a group away? Tap it.</p>${tiles(g,'before',now)}${sheet(g,'before')}${alone?`<p class="paper">Write this on paper: <b>if this phone stops, put ${d.cold===1?'the cold tray':`all ${d.cold} cold trays`} in at ${clock(alone)}.</b></p>`:''}<ul class="rules"><li>Leave the cold trays in the fridge until they are called.</li><li>Check the temperature of every tray, as your food rules ask.</li><li>Heat special diets as you always do, and leave them out of these numbers.</li><li>Keep this screen on and close to you. It rings when a tray is due.</li><li>Trust your eyes. If the food looks low and WasteLens has not called, heat a tray anyway.</li><li>No real kitchen has tested WasteLens yet, so keep your usual backup meals.</li></ul>${real?'':`<p>A tray takes ${s.cook} minutes, as you set it. If that is wrong, people can go without. ${d.timing!=null?btn('timed',`Tap when the tray is hot (${Math.max(0,Math.floor(now-d.timing))} min)`):btn('time','Time a tray now','plain')}</p><p>${btn('change','Change my kitchen','plain')} ${btn('practise','Practise first','plain')}</p>`}`)
   rack({k:{...s,meals:d.meals},ready:d.meals-d.cold*s.tray,stock:d.meals-d.cold*s.tray,loads:[],oven:[]},now)
  }else if(p==='live'){
   const m=model(now),c=m.call,up=m.up&&c.n,w=Stage.words(m.k,c,m.cold),lag=m.late.length
   $('#closes').textContent='Lunch closes at '+clock(s.close)
   if(!m.counts.length){w.title='Just count today';w.why='WasteLens needs 5 past lunches before it holds trays back. Tap each group as it eats.'}
   else if(c.no)w.why=`You said not now. WasteLens asks again in ${Kitchen.AGAIN} minutes, or when the next group has eaten.`
   else if(up&&now-m.up.t>=2)w.why+=` Waiting for you since ${clock(m.up.t)}.`
   else if(lag&&!up&&!real)w.why+=` By now ${many(lag,'more group has','more groups have')} probably eaten. Tap ${lag===1?'it':'them'}.`
   const due=m.loads.map((l,i)=>({...l,i})).filter(l=>l.out==null&&now>=l.due&&now<l.due+20),first=due.filter(l=>l.from===due[0].from)
   if(mute()&&m.cold>0)w.why+=' The sound is off, so this screen cannot call you.'
   panel(w,[due.length&&!up?btn('out',`${many(first.length,'tray')}: hot and checked`,'main',` data-i="${first.map(l=>l.i)}"`):'',mute()&&m.cold>0?btn('loud','Turn the sound on',up||due.length?'':'main'):'',up?btn('in',`${many(c.n,'tray is','trays are')} in`,'main',` data-n="${c.n}"`)+btn('no','Not now'):m.room?btn('one','Heat one anyway'):'',d.events.some(own)?btn('undo','Undo'):''])
   if(w.by&&!c.no){const f=$('#fuse'),from=Math.max(d.open,...d.events.filter(e=>e.k==='in').map(e=>e.t));f.hidden=false;$('i',f).style.width=Math.max(0,Math.min(100,(w.by-now)/Math.max(1,w.by-from)*100))+'%'}
   // A call rings until it is answered. A tray that should be hot rings once, and so does the warning that food may run out.
   if(up)nag();else rang=0
   const hot=due.length?due[0].from:null;if(hot!=null&&d.told!==hot){d.told=hot;if(!up)ring()}if(w.warn&&!d.warned){d.warned=true;if(!up)ring()}
   swap(top+`<h2>Tap each group when it has eaten</h2>${tiles(m.groups,'live',now)}${sheet(m.groups,'live')}<p class="small">Count every meal served, second helpings too.${m.k.lost>=.005&&m.cold>0?` WasteLens adds ${in100(m.k.lost)} for meals that nobody taps.`:''}${m.cold>0&&d.alone?` If this phone stops, put the cold trays in at ${clock(d.alone)}, or at once if it is later.`:''}</p>${sleepy&&!real?'<p class="paper">This phone may turn its screen off by itself, and then it cannot ring. Set the screen to stay on.</p>':''}<p>${btn('over','Lunch is over','plain')} ${quiet()?btn('loud','Turn the sound on','plain'):btn('sound','Turn the sound off for today','plain')} ${btn('ring','Test the sound','plain')}</p>`)
   rack(m,now);graph(m,now)
  }else{
   const m=model(s.close),e=Kitchen.finish(s,store.log,d),name=Stage.dayName(d.date),stale=old()
   $('#closes').textContent=stale?spoken(d.date):'Lunch is over'
   const told=`${many(e.ate,'person','people')} ate. ${many(e.left,'hot meal is','hot meals are')} left over${e.cold?`, not ${num(e.left+e.cold*s.tray)}`:''}.${e.dry?` ${many(e.dry,'person','people')} got no lunch.`:''}`
   panel({tone:e.dry?'hot':'cold',title:stale?`${name}'s lunch was not saved`:e.cold?`${many(e.cold,'tray')} stayed cold`:'Every tray was heated',why:told+(real?'':stale?' Save it, or it is lost.':` Check the numbers, then save them. They set the plan for next ${name}.`)},
    real?[btn('practise','Practise again','main'),btn('leave','Set up my kitchen')]:[btn('save','Save this lunch','main'),stale?btn('drop','Throw it away'):minute()<s.close?btn('resume','Lunch is not over'):''])
   const guess=e.guessed.length,learned=m.k.cook>s.cook
   swap(top+`<h2>Who ate</h2>${tiles(m.groups,'after',now)}${sheet(m.groups,'after')}${real?'':`<div class="fields"><label>Hot meals left over<input type="number" id="left" min="0" max="5000" inputmode="numeric" value="${d.left??''}" placeholder="${e.left}?"></label><label>People who came but got no lunch<input type="number" id="dry" min="0" max="5000" inputmode="numeric" value="${e.dry}"></label></div><p class="small">${counted(e,guess)}</p><p id="oops" class="oops" role="alert"></p>${learned?`<fieldset class="ask" id="keep"><legend>A tray took ${m.k.cook} minutes today, not ${s.cook}</legend>${choice('keep','yes',`The oven was slow. Plan with ${m.k.cook} from now on.`,d.keep)}${choice('keep','no',`I tapped too late. Stay with ${s.cook}.`,d.keep)}</fieldset>`:''}`}${e.cold?`<fieldset class="ask"><legend>${many(e.cold,'tray')} stayed cold. What happens to ${e.cold===1?'it':'them'}?</legend>${choice('fate','later','Serve another day',d.fate)}${choice('fate','given','Give away',d.fate)}${choice('fate','thrown','Throw away',d.fate)}${d.fate?`<p>${d.fate==='thrown'?`${num(e.cold*s.tray)} meals were wasted, but not the work of heating them. Order fewer next ${name}, or find somebody who can take them.`:`${num(e.cold*s.tray)} meals that were never heated will still be eaten.`}</p>`:''}</fieldset>`:''}${e.cold||e.left?`<p class="small">${e.cold?'Keep the cold trays in the fridge, and check their date. ':''}${e.left?'For hot leftovers, follow your own food rules.':''}</p>`:''}`)
   rack({...m,oven:[],loads:m.loads.map(l=>({...l,isOut:true})),stock:e.left},now,true);graph(m,s.close)
  }
  if(p!==lastSay){lastSay=p;if(jump)$('#say').focus({preventScroll:true})}
  records()
 }
 const in100=x=>Math.max(1,Math.round(x*100))+' in 100'
 // What the counted leftovers say about the taps.
 function counted(e,guess){
  if(guess)return `${many(guess,'group was','groups were')} not counted, so ${guess===1?'its':'their'} usual size is in these numbers.${e.row.left!=null&&store.day.left==null?' If you count the hot meals left over, the total is right all the same.':''}`
  if(store.day.left==null)return 'Count the hot meals that are left, and write the number here. Taps alone miss second helpings and dropped plates.'
  if(!e.told)return ''
  const x=e.row.missed,log=store.log.filter(r=>r.date!==store.day.date).concat(e.row),L=Kitchen.learned(log),more=Kitchen.ENOUGH-log.filter(r=>r.tapped>0).length
  return `${x>0?`${many(x,'meal is','meals are')} gone that nobody tapped.`:x<0?`${many(-x,'tap','taps')} too many.`:'Every meal that is gone was tapped.'} ${L==null?`After ${many(more,'more lunch','more lunches')} like this one, WasteLens knows how many it has to add.`:L<.005?'WasteLens adds nothing from now on.':`WasteLens adds ${in100(L)} from now on.`}`
 }
 function rack(m,now,over){
  const sizes=Stage.trays(m.k.meals,m.k.tray,store.day.cold),first=sizes.length-store.day.cold,out=m.loads.filter(l=>l.isOut).length
  Stage.paint($('#trays'),sizes,{ready:first+out,oven:m.oven.map(l=>Math.max(.06,Math.min(1,(now-l.from)/m.k.cook))),stock:m.stock,over})
  $('#trays').style.setProperty('--n',Math.min(38,sizes.length));$('#hot').textContent=num(m.stock);$('#cold').textContent=sizes.length-first-m.loads.length
  $('#hot').nextElementSibling.textContent=(m.stock===1?'hot meal ':'hot meals ')+(over?'left over':'ready');const kept=sizes.length-first-m.loads.length===1?'tray':'trays';$('#cold').nextElementSibling.textContent=over?kept+' kept cold':'cold '+kept+' left'
  // Trays that went in together come out together: one button for each load.
  const loads={};if(!over)m.loads.forEach((l,i)=>{if(l.out==null&&now<l.due+20)(loads[l.from]??={due:l.due,i:[]}).i.push(i)})
  const html=Object.values(loads).map(l=>btn('out',`${many(l.i.length,'tray')} due ${clock(l.due)}: hot and checked`,'',` data-i="${l.i}"`)).join(' ');if($('#ovens').dataset.html!==html){$('#ovens').innerHTML=html;$('#ovens').dataset.html=html}
 }
 let drawn=''
 function graph(m,now){
  if(!m.view){$('#graph').hidden=true;return}
  const d=store.day,key=[Math.floor(now),d.events.length,m.ate,m.cold,d.date,innerWidth].join('|');if(key===drawn)return;drawn=key
  const points=[];for(let t=Math.floor(d.open);t<now;t++){const e=d.events.filter(x=>x.t<=t),q=Kitchen.model(store.set,store.log,{...d,events:e},t);points.push({t,low:q.view.low,likely:q.view.likely,high:q.view.high,cooked:q.cooked})}
  points.push({t:now,low:m.view.low,likely:m.view.likely,high:m.view.high,cooked:m.cooked})
  Stage.chart($('#chart'),{open:d.open,close:store.set.close,meals:d.meals,points})
 }
 function records(){
  const sum=Kitchen.fates(store.log),rows=store.log.slice().sort((a,b)=>a.date<b.date?1:-1).slice(0,8),html=!store.set||!rows.length?'':`<h2>Past lunches</h2>${sum.kept?`<p>${many(sum.kept,'meal was','meals were')} never heated${sum.kept>sum.unknown?': '+['later','given','thrown'].filter(x=>sum[x]).map(x=>`${num(sum[x])} ${Kitchen.FATES[x]}`).join(', '):''}.</p>`:''}<div class="scroll" tabindex="0" role="region" aria-label="Past lunches"><table><tr><th scope="col">Day</th><th scope="col">People</th><th scope="col">Left over</th><th scope="col">Kept cold</th></tr>${rows.map(r=>`<tr><td>${new Date(r.date+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}</td><td>${r.n}</td>${r.typed?'<td colspan="2">typed in</td>':`<td>${r.left}</td><td>${r.cold}</td>`}</tr>`).join('')}</table></div>${real?'':`<p>${btn('csv','Download all as a spreadsheet','plain')} ${btn('erase','Erase everything','plain')}</p>`}`
  const all=(note?`<p class="oops">${note}</p>`:'')+html;if($('#records').dataset.html!==all){$('#records').innerHTML=all;$('#records').dataset.html=all}
 }

 // Setting up
 function form(){
  const s=store.set||PLAIN,wd=Stage.dayName(today());$('#scene').dataset.html='form'
  $('#scene').innerHTML=`<form id="form" novalidate><h2>${store.set?'Your kitchen':'Or set up your own kitchen'}</h2><div class="fields three">
<label>People one tray feeds<input type="number" name="tray" min="1" max="500" value="${s.tray}" inputmode="numeric"></label>
<label>Minutes to heat a tray<input type="number" name="cook" min="1" max="240" value="${s.cook}" inputmode="numeric"></label>
<label>Trays the oven takes<input type="number" name="oven" min="1" max="60" value="${s.oven}" inputmode="numeric"></label>
<label>Spare minutes for every tray<input type="number" name="spare" min="0" max="30" value="${s.spare??3}" inputmode="numeric"></label>
<label>Doors open<input type="time" name="open" value="${clock(s.open)}"></label>
<label>Lunch closes<input type="time" name="close" value="${clock(s.close)}"></label></div>
<p class="small">A tray can also be a pot of rice: how many people it feeds, and how long it cooks.</p>
<label class="wide">Groups that come to eat, one on each line, with the usual number<textarea name="groups" rows="5">${esc(s.groups.map(g=>g.name+', '+g.size).join('\n'))}</textarea></label>
${store.set?'':`<label class="wide">How many people came on your last ${wd}s? Newest last, 5 numbers or more. Leave it empty if you don't know.<input type="text" name="past" placeholder="212, 205, 221, 198, 216"></label>`}
<p id="oops" class="oops" role="alert"></p><button class="solid">Save my kitchen</button></form>`
 }
 const mins=v=>{const m=/^(\d{1,2}):(\d\d)$/.exec(v);return m?+m[1]*60+ +m[2]:NaN}
 function submit(f){
  const v=n=>f.elements[n].value.trim(),bad=(n,t)=>oops(t,f.elements[n])
  for(const e of f.elements)e.removeAttribute('aria-invalid')
  const s={tray:+v('tray'),cook:+v('cook'),oven:+v('oven'),spare:v('spare')===''?NaN:+v('spare'),open:mins(v('open')),close:mins(v('close'))}
  for(const [n,t,m] of [['tray','People one tray feeds must be a whole number from 1 to 500.',500],['cook','Minutes to heat a tray must be a whole number from 1 to 240.',240],['oven','Trays the oven takes must be a whole number from 1 to 60.',60]])if(!Number.isInteger(s[n])||s[n]<1||s[n]>m)return bad(n,t)
  if(!Number.isInteger(s.spare)||s.spare<0||s.spare>30)return bad('spare','Spare minutes must be a whole number from 0 to 30.')
  if(!(s.close-s.open>=15))return bad('close','Lunch must close at least 15 minutes after the doors open.')
  const read=Kitchen.readGroups(v('groups'));if(read.line)return bad('groups',`Write "${read.line.slice(0,30)}" as a name, a comma and the usual number, like: Class 1, 22`)
  s.groups=read.groups;if(!s.groups.length||s.groups.length>80)return bad('groups','Add between 1 and 80 groups.')
  if(f.elements.past&&v('past')){const n=Kitchen.readCounts(v('past'));if(!n)return bad('past','Those numbers are not clear. Put a space between them, like: 1050 1020 990');if(n.some(x=>x>5000)||n.length<5)return bad('past','Type at least 5 whole numbers up to 5,000, or leave this empty.');store.log=Kitchen.backdate(n.slice(-8),today())}
  store.set=s;store.day=null;view='';pick=null;save();draw(true)
 }
 // The meals field: a number that makes no sense stops the lunch from opening.
 function meals(){
  const f=$('#meals'),n=+f.value,d=store.day
  if(!Number.isInteger(n)||n<1||n>5000){d.typed=f.value;draw();oops(MEALS,$('#meals'));return false}
  if(n!==d.meals||d.typed!=null){d.meals=n;d.hot=d.asking=null;delete d.typed;f.removeAttribute('aria-invalid');oops('')}
  return true
 }

 document.addEventListener('submit',e=>{e.preventDefault();submit(e.target)})
 document.addEventListener('change',e=>{
  const f=e.target,d=store.day,n=Math.round(+f.value);if(f.id==='meals'){if(meals()){save();draw()}return}
  if(f.name==='keep'||f.name==='fate')d[f.name]=f.value;else if(f.id==='left'&&f.value==='')d.left=null;else if((f.id==='left'||f.id==='dry')&&n>=0&&n<=5000){const most=Kitchen.finish(store.set,store.log,d).heated;if(f.id==='left'&&n>most){f.value=f.defaultValue;return oops(`Only ${num(most)} meals were heated, so no more than ${num(most)} can be left.`,f)}d[f.id]=n}else return
  f.defaultValue=f.value;save();draw()
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return
  const a=b.dataset.do,d=store.day,s=store.set
  if(b.dataset.group!=null){const i=+b.dataset.group,g=Kitchen.progress(s,d.events)[i];strip=null;pick=pick===i&&g.state!=='todo'?null:i;if(phase()!=='before'&&g.state==='todo')push({k:'ate',i,n:real&&taught()?CAME[i]:null});else{decide();draw()}return}
  if(!a)return
  if(!quiet()&&d)Stage.unlock()
  // The button under a thumb changes after a tap. A second tap that comes too fast was meant for the old one.
  if(b.closest('#acts')){if(e.timeStamp-tapped<700)return;if(a==='in'||a==='no'||a==='one')tapped=e.timeStamp}
  const g=pick!=null&&s?Kitchen.progress(s,d.events)[pick]:null,all=s&&d?Math.ceil(d.meals/s.tray):0
  if(a==='practise')practise()
  else if(a==='leave')leave()
  else if(a==='change'){view='set';$('#scene').dataset.html='';draw(true)}
  else if(a==='cancel'){view='';draw(true)}
  else if(a==='again'){newDay();save();draw(true)}
  else if(a==='away'){if(phase()==='before')d.hot=null;push({k:'away',i:pick})}
  else if(a==='back'){if(phase()==='before')d.hot=null;const i=pick;if(g.state==='done')pick=null;push({k:'back',i})}
  else if(a==='n'){const i=pick;push({k:'ate',i,n:+b.dataset.n});pick=null;strip=null;draw();$(`[data-group="${i}"]`)?.focus({preventScroll:true})}
  else if(a==='less'||a==='more'){strip=Math.max(0,(strip??Math.max(0,g.size-6))+(a==='less'?-10:10));draw()}
  else if(a==='hotless'){if(d.asking!=null)d.asking=Math.max(0,d.asking-1);else d.hot=Math.max(1,all-d.cold-1);save();draw()}
  else if(a==='hotmore'){if(d.asking!=null)d.asking=Math.min(all,d.asking+1);else d.hot=Math.min(all,all-d.cold+1);save();draw()}
  else if(a==='time'){d.timing=minute();save();draw()}
  else if(a==='timed'){s.cook=Math.min(240,Math.max(1,Math.ceil(minute()-d.timing)));d.timing=null;d.hot=null;save();draw()}
  else if(a==='open'||a==='planned'){
   if(!meals())return;draw();if(a==='planned')d.asking=d.wanted
   if(!real){const t=minute();if(t>s.close-5||t<s.open-60)return oops(`It is ${clock(t)}, and your lunch runs from ${clock(s.open)} to ${clock(s.close)}. Come back then, change your times, or practise first.`)
    if(d.behind&&d.asking==null){d.wanted=all-d.cold;d.asking=Math.min(all-d.cold,Kitchen.plan(s,store.log,d).hotBy(d.since,t));save();return draw()}
    if(d.asking!=null){d.cold=all-d.asking;d.asking=null}d.open=Math.floor(t);wake()}
   else d.open=d.clock=s.open
   d.checked=d.open;pick=null;save();draw(true)}
  else if(a==='in')push({k:'in',n:+b.dataset.n})
  else if(a==='no')push({k:'no'})
  else if(a==='one')push({k:'in',n:1})
  else if(a==='out'){const t=minute();for(const i of b.dataset.i.split(',').slice(1))d.events.push({t,k:'out',i:+i});push({k:'out',i:+b.dataset.i.split(',')[0]})}
  else if(a==='undo'){const l=d.events;while(l.length&&!own(l.at(-1)))l.pop();const x=l.pop();while(x?.k==='out'&&l.at(-1)?.k==='out'&&l.at(-1).t===x.t)l.pop();d.checked=minute();pick=null;decide();save();draw()}
  else if(a==='over'){d.over=true;pick=null;save();draw(true)}
  else if(a==='resume'){d.over=false;d.checked=minute();decide();save();draw(true)}
  else if(a==='sound'){d.quiet=true;save();draw()}
  else if(a==='loud'){d.quiet=false;Stage.unlock();Stage.ring();save();draw()}
  else if(a==='off'){d.off=true;save();draw()}
  else if(a==='ring')Stage.ring()
  else if(a==='save'){
   for(const id of ['left','dry']){const f=$('#'+id),n=+f.value;if(f.value!==f.defaultValue&&f.value!=='')d[id]=Number.isInteger(n)&&n>=0&&n<=5000?n:d[id]}
   const r=Kitchen.finish(s,store.log,d);if(r.cook>s.cook&&!d.keep)return oops(`Say first why a tray took ${r.cook} minutes.`,$('#keep input'))
   store.log=store.log.filter(x=>x.date!==d.date).concat(r.row);if(d.keep==='yes')s.cook=r.cook
   store.day={date:today(),meals:d.meals,events:[],saved:r.row};pick=null;lock?.release();save();draw(true)}
  else if(a==='drop'){if(b.dataset.sure){newDay();save();draw(true)}else{b.dataset.sure=1;b.textContent='Press again to throw it away'}}
  else if(a==='csv'){const u=URL.createObjectURL(new Blob(['\ufeff'+Kitchen.csv(store.log)],{type:'text/csv'})),l=document.createElement('a');l.href=u;l.download='wastelens-lunches.csv';l.click();setTimeout(()=>URL.revokeObjectURL(u),1e3)}
  else if(a==='erase'){if(b.dataset.sure){try{localStorage.removeItem(KEY)}catch{}store={set:null,log:[],day:null};view='';pick=null;$('#scene').dataset.html='';draw(true)}else{b.dataset.sure=1;b.textContent='Press again to erase your kitchen and every past lunch'}}
 })
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!real&&phase()==='live')wake();if(phase()!=='set'){decide();save();draw()}}})
 // The same kitchen open in a second window: both show what was tapped last.
 addEventListener('storage',e=>{if(e.key!==KEY||real)return;try{store={set:null,log:[],day:null,...JSON.parse(e.newValue||'{}')};kept=e.newValue||''}catch{return}draw()})
 addEventListener('resize',()=>draw())
 setInterval(tick,1000)
 if(phase()==='live')wake()
 decide();draw()
 if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{})
})()
