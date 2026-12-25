'use strict'
// My kitchen without the screen: turns the settings, past lunches and today's taps into the next instruction.
const KL=typeof module!=='undefined'?require('./live.js'):Live
const Kitchen=(()=>{
 const FORGOT=5 // minutes after a tray was due before it counts as out, even if nobody tapped
 const plan=(set,log,day)=>{
  const p=KL.progress(progress(set,day.events)),past=KL.recent(log,day.date),k={...set,meals:day.meals,open:day.open??set.open},r=KL.plan(k,KL.expect(past,day.meals),p.here)
  // When the first load must go in, so that every tray heated before lunch is hot when the doors open.
  return {past,here:p.here,...r,start:trays=>k.open-Math.ceil(trays/k.oven)*k.cook}
 }
 // n is null when a group ate and nobody counted.
 function progress(set,events){
  const g=set.groups.map(x=>({name:x.name,size:x.size,state:'todo',n:0}))
  for(const e of events){if(e.k==='ate')Object.assign(g[e.i],{state:'done',n:e.n});if(e.k==='away')Object.assign(g[e.i],{state:'away',n:0});if(e.k==='back')Object.assign(g[e.i],{state:'todo',n:0})}
  return g
 }
 // day: {date, meals, open, cold: trays held back when the doors opened, events}. now: minutes since midnight.
 function model(set,log,day,now){
  const k={meals:day.meals,tray:set.tray,cook:set.cook,oven:set.oven,spare:set.spare,open:day.open??set.open,close:set.close},groups=progress(set,day.events),loads=[]
  let up=null,no=false
  for(const e of day.events){
   if(e.k==='in')for(let i=0;i<e.n;i++)loads.push({from:e.t,out:null})
   if(e.k==='out'&&loads[e.i])loads[e.i].out=e.t
   if(e.k==='call')up={n:e.n,t:e.t}
   if(e.k==='in'||e.k==='no'||e.k==='gone')up=null
   if(e.k==='no')no=true;else if(e.k==='ate'||e.k==='in'||e.k==='away')no=false
  }
  // A tray that took longer than planned teaches the rest of today's calls. Twice as long means somebody forgot to tap.
  for(const l of loads)if(l.out!=null&&l.out-l.from<=2*set.cook)k.cook=Math.max(k.cook,Math.floor(l.out-l.from))
  const isOut=l=>l.out!=null||now>=l.from+k.cook+FORGOT,oven=loads.filter(l=>!isOut(l)),cold=day.cold-loads.length,cooked=k.meals-cold*k.tray,counts=KL.expect(KL.recent(log,day.date),day.meals)
  const out={k,groups,loads:loads.map(l=>({...l,isOut:isOut(l),due:l.from+k.cook})),oven,cold,cooked,ready:cooked-oven.length*k.tray,counts,up,room:cold>0&&oven.length<k.oven&&now+k.cook<=k.close-1}
  if(!counts.length){const p=KL.progress(groups,k,now),ate=groups.reduce((a,g)=>a+(g.state==='done'?g.n??g.size:0),0);return {...out,late:p.late,here:p.here,ate,stock:Math.max(0,out.ready-ate),view:null,call:{say:cold?'wait':'none',want:0,n:0}}}
  const {p,view,call}=KL.now(k,counts,groups,{now,cooked,cold,ready:oven.map(l=>Math.max(now+1,l.from+k.cook))},up)
  const ate=Math.round(p.seen+(p.through-p.share)*view.likely)
  return {...out,late:p.late,here:p.here,ate,stock:Math.max(0,out.ready-ate),view,call:no&&call.n&&!up?{...call,say:'wait',n:0,no}:call}
 }
 // What changed on its own since the last look: a call that is due, or one that has gone. A phone can sleep, so every minute is checked.
 function due(set,log,day,now){
  const m=model(set,log,day,now);if(m.up)return m.call.n?null:{t:now,k:'gone'}
  for(let t=Math.max(day.open,day.checked??day.open,...day.events.map(e=>e.t));;t=Math.min(now,Math.floor(t)+1)){
   const n=model(set,log,day,t).call.n;if(n)return {t,k:'call',n}
   if(t>=now)return null
  }
 }
 // What to write down after lunch. A group that nobody counted is taken at its usual size, until the cook corrects the number.
 function finish(set,log,day){
  const m=model(set,log,day,set.close),guessed=m.groups.filter(g=>g.state==='todo'||g.state==='done'&&g.n==null),came=m.groups.reduce((a,g)=>a+(g.state==='away'?0:g.state==='done'?g.n??g.size:g.size),0)
  const ate=Math.min(m.cooked,day.count??came),dry=day.dry??Math.max(0,came-m.cooked)
  return {ate,dry,guessed,cold:m.cold,left:m.cooked-ate,heated:m.cooked,cook:m.k.cook,row:{date:day.date,n:ate+dry,meals:day.meals,left:m.cooked-ate,cold:m.cold}}
 }
 // Earlier lunches typed in at the start: newest last, same weekday, one week apart.
 function backdate(counts,date){const t=Date.parse(date+'T12:00:00Z');return counts.map((n,i)=>({date:new Date(t-(counts.length-i)*7*864e5).toISOString().slice(0,10),n,typed:true}))}
 // "Class 1, 22" on each line. Returns {groups} or {line}: the first line that cannot be read.
 function readGroups(text){
  const groups=[]
  for(const raw of text.split('\n')){const line=raw.trim();if(!line)continue;const m=/^(.*?)\s*[,;:\t]\s*(\d{1,4})$/.exec(line);if(!m||!+m[2])return {line};groups.push({name:m[1]||'Group '+(groups.length+1),size:+m[2]})}
  return {groups}
 }
 const csv=log=>'date,meals ordered,people who came,hot meals left over,trays kept cold\r\n'+log.map(r=>[r.date,r.meals??'',r.n,r.left??'',r.cold??''].join()).join('\r\n')+'\r\n'
 return {FORGOT,plan,progress,model,due,finish,backdate,readGroups,csv}
})()
if(typeof module!=='undefined')module.exports=Kitchen
