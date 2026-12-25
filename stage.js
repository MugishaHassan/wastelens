'use strict'
// What the replay, the challenge and My kitchen share: the words on the call panel, the trays and the forecast.
const StageLive=typeof module!=='undefined'?require('./live.js'):Live
const Stage=(()=>{
 const WARN=.5
 const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
 const $=(s,e=document)=>e.querySelector(s)
 const clock=m=>{m=Math.floor(m+1e-9);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
 const num=n=>Math.round(n).toLocaleString('en')
 const many=(n,one,more=one+'s')=>num(n)+' '+(n===1?one:more)
 const dayName=d=>DAYS[new Date(d+'T12:00:00Z').getUTCDay()]
 const longDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
 // "AGENETS|M/E" is how the city writes it: school, then nursery (M), primary (E) or both.
 const school=s=>{const [a,b]=s.split('|');return a.toLowerCase().replace(/(^|[\s/'-])(\p{L})/gu,(m,x,y)=>x+y.toUpperCase()).replace(/(?<=\S )(De|Du|Des|D')(?=[ \p{L}])/gu,m=>m.toLowerCase()).replace('Reformes','Réformes')+({M:', nursery',E:', primary'}[b]||'')}

 // The first call, before the doors open.
 // past: earlier lunches, {n, meals}. more: today's order is bigger than theirs, so more people are expected.
 function first(k,past,p,who='lunches'){
  const hot=Math.ceil(p.first/k.tray),counts=past.map(r=>r.n),low=Math.min(...counts),high=Math.max(...counts),more=past.length&&Math.min(...StageLive.expect(past,k.meals))>low
  if(p.cold)return {tone:'cold',title:`Heat ${many(hot,'tray')}. Keep ${num(p.cold)} cold.`,why:`Your last ${counts.length} ${who} fed ${num(low)} to ${num(high)} people${more?', and more meals are ordered today':''}. So ${hot===1?'1 tray is':`${num(hot)} trays are`} almost sure to be needed.`}
  const why={new:'WasteLens holds nothing back until it knows 5 past lunches.',slow:'A tray takes too long to heat once this lunch has started.',big:'There are too few trays to hold one back.'}[p.why]??`Your last ${counts.length} ${who} fed ${num(low)} to ${num(high)} people${more?', and more meals are ordered today':''}. So every tray is almost sure to be needed.`
  return {tone:'hot',title:`Heat all ${many(hot,'tray')}`,why}
 }
 // The call during lunch. c comes from Live.ask.
 function words(k,c,cold){
  if(c.say==='start'){
   const why=!c.due?`${num(c.low)} to ${num(c.high)} people will probably eat, and ${num(c.cooked)} meals are heated. There is no reason to wait.`
    :c.empty?`On a busy day the hot food runs out at ${clock(c.out)}, and a tray needs ${k.cook} minutes.`
    :c.want>k.oven?`Up to ${c.want} more trays may be needed and the oven takes ${k.oven} at a time, so the first ones go in now.`
    :`This is the last safe minute. A tray needs ${k.cook} minutes and lunch closes at ${clock(k.close)}.`
   return {tone:'hot',title:`Heat ${many(c.n,'tray')} now`,why:why+(c.want>c.n&&c.want<=k.oven?` ${num(c.want-c.n)} more may follow.`:'')}
  }
  if(c.say==='stop')return {tone:'cold',title:`Keep the last ${cold===1?'tray':cold} cold`,why:'Enough is hot for everyone still to come.',done:true}
  // Nothing can be heated any more, and it is probably not enough. Said at one chance in five, half of these warnings were wrong.
  if(c.need>=WARN&&(c.say==='late'||c.say==='none'))return {tone:'hot',warn:true,title:'Food may run out',why:`${c.say==='late'?'It is too late to heat another tray.':`Every tray is in, and more than ${num(k.meals)} people may come.`} Get your backup meals ready, or serve smaller portions.`,done:true}
  if(c.say==='late')return {tone:'cold',title:`${many(cold,'tray')} ${cold===1?'stays':'stay'} cold`,why:'Too late to heat more before lunch closes.',done:true}
  if(c.say==='none')return {tone:'cold',title:'All trays are in',why:'Nothing is left to decide.',done:true}
  return c.want?{tone:'cold',title:'Wait',why:`If the line stays like this, ${c.want===1?'1 more tray goes':`the first of ${c.want} more trays goes`} in by ${clock(c.by)}.`,by:c.by}:{tone:'cold',title:'Wait',why:'What is hot looks like enough. The next class will tell.'}
 }

 // Every tray of the day, in the order they are used. The odd-sized one is heated first.
 function trays(meals,tray,held){
  const first=meals-held*tray,n=Math.ceil(first/tray)
  return Array.from({length:n+held},(_,i)=>i===n-1&&first%tray?first%tray:tray)
 }
 // f: {ready: trays that are hot or eaten, oven: [progress 0..1], stock: hot meals on the counter, over}
 function paint(ol,sizes,f){
  if(ol.childElementCount!==sizes.length)ol.innerHTML=sizes.map(()=>'<li><i></i></li>').join('')
  let served=sizes.slice(0,f.ready).reduce((a,b)=>a+b,0)-f.stock
  sizes.forEach((size,i)=>{
   const li=ol.children[i];let state,fill=1
   if(i<f.ready){const eaten=Math.min(size,Math.max(0,served));served-=eaten;fill=(size-eaten)/size;state=fill<=0?'empty':f.over?'left':'hot'}
   else if(i<f.ready+f.oven.length){state='oven';fill=f.oven[i-f.ready]}
   else state='cold'
   if(li.className!==state)li.className=state
   li.firstChild.style.setProperty('--fill',Math.round(fill*100)+'%')
  })
 }

 // How many will eat (a range that narrows as classes come) against how many meals are hot or in the oven.
 function chart(box,{open,close,meals,points,truth,at}){
  const W=Math.max(300,box.clientWidth||720),H=W<520?210:240,L=40,R=W<520?142:158,T=14,B=26
  const known=points.filter(p=>p.high!=null),lows=known.map(p=>p.low),top=Math.ceil(Math.max(meals,...known.map(p=>p.high))/50)*50
  const base=Math.max(0,Math.floor((Math.min(points[0].cooked,...lows)-10)/50)*50)
  const x=t=>L+(W-L-R)*(t-open)/(close-open),y=v=>T+(H-T-B)*(1-(v-base)/(top-base))
  const f=v=>v.toFixed(1),path=(a,g)=>a.map((p,i)=>(i?'L':'M')+f(x(p.t))+' '+f(y(g(p)))).join('')
  const gap=(top-base)/50>5?100:50,ticks=[];for(let v=Math.ceil(base/gap)*gap;v<=top;v+=gap)ticks.push(v)
  const hours=[];for(let t=Math.ceil(open/15)*15;t<=close;t+=W<520?30:15)hours.push(t)
  let step='';points.forEach((p,i)=>{step+=i?`H${f(x(p.t))}V${f(y(p.cooked))}`:`M${f(x(p.t))} ${f(y(p.cooked))}`})
  const last=points[points.length-1],end=x(last.t),view=known[known.length-1]
  const names=[{v:meals,n:`${num(meals)} ordered`,c:'ref'},{v:last.cooked,n:`${num(last.cooked)} heated`,c:'hot'}]
  if(truth!=null)names.push({v:truth,n:`${num(truth)} ate`,c:'ink'});else if(view)names.push({v:view.likely,n:`${num(view.low)} to ${num(view.high)} will eat`,c:'ink'})
  names.sort((a,b)=>b.v-a.v);names.forEach((n,i)=>{n.y=Math.max(y(n.v),i?names[i-1].y+16:T)});for(let i=names.length-1,m=H-B;i>=0;i--){names[i].y=Math.min(names[i].y,m);m=names[i].y-16}
  box.innerHTML=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
${ticks.map(v=>`<path class="grid" d="M${L} ${f(y(v))}H${W-R}"/><text class="tick" x="${L-8}" y="${f(y(v)+4)}" text-anchor="end">${v}</text>`).join('')}
${hours.map(t=>`<text class="tick" x="${f(x(t))}" y="${H-6}" text-anchor="middle">${clock(t)}</text>`).join('')}
<path class="ref" d="M${L} ${f(y(meals))}H${W-R}"/>
${known.length>1?`<path class="band" d="${path(known,p=>p.high)}${known.slice().reverse().map(p=>'L'+f(x(p.t))+' '+f(y(p.low))).join('')}Z"/><path class="likely" d="${path(known,p=>p.likely)}"/>`:''}
<path class="heated" d="${step}"/>
${at!=null?`<path class="cross" d="M${f(x(at))} ${T}V${H-B}"/>`:''}
${truth!=null?`<circle class="truth" cx="${f(end)}" cy="${f(y(truth))}" r="5"/>`:''}
${names.map(n=>`<path class="lead" d="M${f(end+(n.c==='ref'?W-R-end:0)+7)} ${f(y(n.v))}L${W-R+10} ${f(n.y)}"/><rect class="key ${n.c}" x="${W-R+14}" y="${f(n.y-1.5)}" width="10" height="3"/><text class="name" x="${W-R+29}" y="${f(n.y+4)}">${n.n}</text>`).join('')}
</svg>`
  return {time:px=>Math.round(open+(px-L)/(W-L-R)*(close-open))}
 }

 // Three beeps and a buzz, for a cook with full hands.
 let audio
 const unlock=()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}}
 function ring(){
  try{
   unlock()
   for(let i=0;i<3;i++){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.32;o.type='square';o.frequency.value=i===2?1175:880;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.25,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.24);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.26)}
  }catch{}
  navigator.vibrate?.([250,120,250,120,500])
 }
 // A browser stays silent until somebody has touched the page.
 const heard=()=>audio?.state==='running'
 return {$,clock,num,many,dayName,longDate,school,first,words,trays,paint,chart,ring,unlock,heard}
})()
if(typeof module!=='undefined')module.exports=Stage
