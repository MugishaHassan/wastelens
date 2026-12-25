'use strict'
// My kitchen without the screen: turns the settings, past lunches and today's taps into the next instruction.
const KL=typeof module!=='undefined'?require('./live.js'):Live
const Kitchen=(()=>{
 const FORGOT=5 // minutes after a tray was due before it counts as out, even if nobody tapped
 const plan=(set,log,day)=>{
  const g=progress(set,day.events),here=g.reduce((a,x)=>a+(x.state==='away'?0:x.size),0)/(g.reduce((a,x)=>a+x.size,0)||1),counts=KL.recent(log,day.date)
  return {counts,here,...KL.plan({...set,meals:day.meals,open:day.open??set.open},counts,here)}
 }
 function progress(set,events){
  const g=set.groups.map(x=>({name:x.name,size:x.size,state:'todo',n:0}))
  for(const e of events){if(e.k==='ate')Object.assign(g[e.i],{state:'done',n:e.n});if(e.k==='away')Object.assign(g[e.i],{state:'away',n:0});if(e.k==='back')Object.assign(g[e.i],{state:'todo',n:0})}
  return g
 }
 // day: {date, meals, open, cold: trays held back when the doors opened, events}. now: minutes since midnight.
 function model(set,log,day,now){
  const k={meals:day.meals,tray:set.tray,cook:set.cook,oven:set.oven,open:day.open??set.open,close:set.close},groups=progress(set,day.events),loads=[]
  for(const e of day.events){if(e.k==='in')for(let i=0;i<e.n;i++)loads.push({from:e.t,out:null});if(e.k==='out'&&loads[e.i])loads[e.i].out=e.t}
  // A tray that took longer than planned teaches the rest of today's calls.
  for(const l of loads)if(l.out!=null)k.cook=Math.max(k.cook,Math.ceil(l.out-l.from))
  const isOut=l=>l.out!=null||now>=l.from+k.cook+FORGOT,oven=loads.filter(l=>!isOut(l)),cold=day.cold-loads.length,cooked=k.meals-cold*k.tray
  // Nobody tapped? Then the groups that should be through by now count as a usual crowd.
  const expected=groups.filter(g=>g.state!=='away').length*Math.min(1,Math.max(0,(now-k.open)/Math.max(1,k.close-k.open-4))),done=groups.filter(g=>g.state==='done').length,late=[]
  for(const g of groups)if(g.state==='todo'&&done+late.length<Math.floor(expected)-1)late.push(g)
  const p=KL.progress(groups.map(g=>late.includes(g)?{...g,state:'done',n:g.size}:g)),counts=KL.recent(log,day.date),ate=groups.reduce((a,g)=>a+g.n,0)
  const ready=cooked-oven.length*k.tray,out={k,groups,loads:loads.map(l=>({...l,isOut:isOut(l),due:l.from+k.cook})),oven,cold,cooked,ready,ate,stock:Math.max(0,ready-p.seen),late,counts,here:p.here}
  if(!counts.length)return {...out,view:null,call:{say:cold?'wait':'none',want:0},n:0}
  const view=KL.look(KL.prior(counts,p.here),p),call=KL.call(k,view,{now,seen:p.seen,share:p.share,cooked,cold,ready:oven.map(l=>Math.max(now+1,l.from+k.cook))})
  return {...out,view,call,n:call.say==='start'?Math.max(1,Math.min(call.want,k.oven-oven.length)):0}
 }
 // Earlier lunches typed in at the start: newest last, same weekday, one week apart.
 function backdate(counts,date){const t=Date.parse(date+'T12:00:00Z');return counts.map((n,i)=>({date:new Date(t-(counts.length-i)*7*864e5).toISOString().slice(0,10),n,typed:true}))}
 const csv=log=>'date,meals ordered,people who came,hot meals left over,trays kept cold\r\n'+log.map(r=>[r.date,r.meals??'',r.n,r.left??'',r.cold??''].join()).join('\r\n')+'\r\n'
 return {FORGOT,plan,progress,model,backdate,csv}
})()
if(typeof module!=='undefined')module.exports=Kitchen
