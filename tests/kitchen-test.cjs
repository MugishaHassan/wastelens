'use strict'
// My kitchen's logic: a usual day, a quiet day, forgotten taps, a slow oven, a new kitchen.
const assert=require('assert'),Kitchen=require('../kitchen-core.js'),Live=require('../live.js')
const set={tray:10,cook:15,oven:3,open:720,close:795,groups:Array.from({length:10},(_,i)=>({name:'Class '+(i+1),size:22}))}
const date='2026-12-25',log=Kitchen.backdate([212,205,221,198,216,209,214,203],date)
assert.equal(log.length,8);assert.equal(log[7].date,'2026-12-18');assert.deepEqual(Live.recent(log,date),[212,205,221,198,216,209,214,203])
// A cook who does what the panel says. ate(i): how many of group i eat, or null when nobody taps.
function lunch({meals=240,ate,slow=0,tapOut=true,obey=true,s=set,l=log}){
 const day={date,meals,events:[]},p=Kitchen.plan(s,l,day);day.cold=p.cold;let i=0,calls=0
 for(let now=s.open;now<s.close;now+=.5){
  while(i<s.groups.length&&now>=s.open+(i+1)*(s.close-s.open-4)/s.groups.length){const n=ate(i);if(n!=null)day.events.push({t:now,k:'ate',i,n});i++}
  let m=Kitchen.model(s,l,day,now)
  m.loads.forEach((x,j)=>{if(tapOut&&x.out==null&&now>=x.from+s.cook+slow)day.events.push({t:now,k:'out',i:j})})
  m=Kitchen.model(s,l,day,now)
  if(obey&&m.n){assert(m.cold>=m.n);assert(m.oven.length+m.n<=s.oven,'never more trays than the oven takes');day.events.push({t:now,k:'in',n:m.n});calls+=m.n}
 }
 return {plan:p,end:Kitchen.model(s,l,day,s.close),calls}
}
const usual=lunch({ate:()=>21});assert(usual.plan.cold>0);assert(usual.end.cooked>=210,'a usual day is fed');assert(usual.end.cooked<240,'and one tray at least stays cold')
const quiet=lunch({ate:()=>14});assert.equal(quiet.calls,0,'a quiet day needs no extra tray');assert(quiet.end.cooked<=200)
const busy=lunch({ate:()=>24});assert.equal(busy.end.cooked,240,'a full house gets every tray')
const silent=lunch({ate:()=>null});assert(silent.end.cooked>=220,'if nobody taps, a usual crowd is assumed and fed: '+silent.end.cooked);assert(silent.end.late.length>5)
const noOut=lunch({ate:()=>24,tapOut:false});assert.equal(noOut.end.cooked,240,'forgetting to tap a tray out does not block the oven')
const slow=lunch({ate:()=>24,slow:6});assert.equal(slow.end.k.cook,21,'a slow tray is learned');assert(slow.end.cooked>=220)
const fresh=lunch({ate:()=>12,l:log.slice(0,4)});assert.equal(fresh.plan.cold,0,'with 4 past lunches nothing is held back');assert.equal(fresh.end.cooked,240)
const longCook=lunch({ate:()=>21,s:{...set,cook:70}});assert.equal(longCook.plan.cold,0,'a tray slower than lunch is never held back')
const away={date,meals:240,events:[{t:0,k:'away',i:0},{t:0,k:'away',i:1}]};assert(Kitchen.plan(set,log,away).cold>Kitchen.plan(set,log,{...away,events:[]}).cold,'two classes away: hold more back')
const odd=lunch({meals:243,ate:()=>24});assert.equal(odd.end.cooked,243)
for(const meals of [1,9,40,190,1000])for(const tray of [1,10,100]){const p=Kitchen.plan({...set,tray},log,{date,meals,events:[]});assert(p.first>0&&p.first+p.cold*tray===meals&&p.cold>=0,`plan ${meals}/${tray}`)}
assert.match(Kitchen.csv([{date,meals:240,n:211,left:9,cold:2}]),/2026-12-25,240,211,9,2/)
console.log('kitchen ok: usual held',usual.plan.cold,'heated',usual.calls,'| quiet kept',quiet.end.cold,'| silent cooked',silent.end.cooked,'| slow oven learned',slow.end.k.cook)
