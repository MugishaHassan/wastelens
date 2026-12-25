'use strict'
// Made-up kitchens whose cook typed 22 for every class, although the classes are not equal. WasteLens has to learn the sizes from the taps.
//   node tests/learn-test.cjs [kitchens] [days]
const assert=require('assert'),{fork}=require('child_process'),Kitchen=require('../kitchen-core.js'),Line=require('../line.js')
const KITCHENS=+process.argv[2]||40,DAYS=+process.argv[3]||20,TYPED=22,TRAY=10,MISSED=.05
const next=(d,n=7)=>new Date(Date.parse(d+'T12:00:00Z')+n*864e5).toISOString().slice(0,10)

// One real lunch in this kitchen. The app only sees the taps. Returns the day to save and the people who got nothing although a tray was cold.
function lunch(set,log,date,came,meals,random){
 const day={date,meals,open:set.open,events:[]},plan=Kitchen.plan(set,log,day);day.cold=plan.cold
 const served=came.reduce((a,b)=>a+b,0),slot=(set.close-set.open-4)/came.length;let i=0,calledAt=null
 for(let now=set.open;now<=set.close;now++){
  while(i<came.length&&now>=set.open+(i+1)*slot){let n=0;for(let j=0;j<came[i];j++)if(random()>=MISSED)n++;day.events.push({t:now,k:'ate',i,n});i++}
  Kitchen.model(set,log,day,now).loads.forEach((x,j)=>{if(x.out==null&&now>=x.from+set.cook)day.events.push({t:now,k:'out',i:j})})
  const call=Kitchen.due(set,log,day,now);day.checked=now;if(call){day.events.push(call);calledAt=now}
  const m=Kitchen.model(set,log,day,now);if(m.up&&m.call.n&&now>=calledAt+2)day.events.push({t:now,k:'in',n:m.call.n})
 }
 const m=Kitchen.model(set,log,day,set.close),hot=m.cooked,short=Math.max(0,Math.min(served,meals)-hot)
 day.left=Math.max(0,hot-served);day.dry=Math.max(0,served-hot)
 return {day,short,saved:m.cold*TRAY}
}
function kitchens(learns,smallFirst){
 const days=Array.from({length:DAYS},()=>({hungry:0,people:0,saved:0}))
 for(let k=0;k<KITCHENS;k++){
  const random=Line.rng(k*7919+3),real=Array.from({length:10},()=>14+16*random());if(smallFirst)real.sort((a,b)=>a-b)
  const usual=real.reduce((a,b)=>a+b,0),crowd=()=>{const all=1+.05*Line.gauss(random);return real.map(s=>Math.max(0,Math.round(s*all*(1+.12*Line.gauss(random)))))}
  let set={tray:TRAY,cook:15,oven:3,open:720,close:795,groups:real.map((_,i)=>({name:'Class '+(i+1),size:TYPED}))},date='2026-09-04'
  let log=Kitchen.backdate(Array.from({length:8},()=>crowd().reduce((a,b)=>a+b,0)),date);const meals=Math.round(usual*1.14)
  for(const d of days){
   const x=lunch(set,log,date,crowd(),meals,random);d.hungry+=x.short>0;d.people+=x.short;d.saved+=x.saved
   const row=Kitchen.finish(set,log,x.day).row;log=log.concat(row);if(learns)set={...set,...Kitchen.sizes(set,x.day)};date=next(date)
  }
 }
 return days
}
// Share of the days on which somebody went without although a tray was cold, over a part of the lunches.
const hungry=(days,a,b)=>100*days.slice(a,b).reduce((s,d)=>s+d.hungry,0)/((b-a)*KITCHENS)
const kept=(days,a,b)=>days.slice(a,b).reduce((s,d)=>s+d.saved,0)/((b-a)*KITCHENS)
if(process.send){const [learns,small]=process.argv[4].split(',').map(Number);process.send(kitchens(!!learns,!!small));process.disconnect()}
else if(require.main===module){
 const run=(learns,small)=>new Promise(ok=>fork(__filename,[KITCHENS,DAYS,[learns,small].join()]).on('message',ok))
 Promise.all([[0,0],[1,0],[0,1],[1,1]].map(x=>run(...x))).then(([plain,learns,smallPlain,smallLearns])=>{
  for(const [name,d] of Object.entries({'any order, sizes as typed':plain,'any order, sizes learned':learns,'small classes first, as typed':smallPlain,'small classes first, learned':smallLearns}))
   console.log(name.padEnd(30),[[0,5],[5,10],[10,20]].map(([a,b])=>`lunch ${a+1} to ${b}: short on ${hungry(d,a,b).toFixed(1)}% of days, ${kept(d,a,b).toFixed(0)} meals kept cold`).join(' | '))
  // The hard case: every class was typed as 22, and the small ones come first. A kitchen that does not learn runs out again and again.
  assert(hungry(smallPlain,10,20)>20,'the hard case is hard');assert(hungry(smallLearns,10,20)<hungry(smallPlain,10,20)/4,'learning the sizes ends it');assert(hungry(learns,10,20)<=Math.max(3,hungry(plain,10,20)));assert(kept(learns,10,20)>0)
  console.log('learn ok')
 })
}
