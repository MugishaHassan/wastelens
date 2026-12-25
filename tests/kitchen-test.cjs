'use strict'
// My kitchen's logic: a usual day, a quiet day, calls nobody answers, forgotten taps, a slow oven, a phone that sleeps, a new kitchen.
const assert=require('assert'),Kitchen=require('../kitchen-core.js'),Live=require('../live.js')
const set={tray:10,cook:15,oven:3,open:720,close:795,groups:Array.from({length:10},(_,i)=>({name:'Class '+(i+1),size:22}))}
const date='2026-12-25',log=Kitchen.backdate([212,205,221,198,216,209,214,203],date)
assert.equal(log.length,8);assert.equal(log[7].date,'2026-12-18');assert.deepEqual(Live.recent(log,date).map(r=>r.n),[212,205,221,198,216,209,214,203])
// A cook who does what the panel says, some minutes after the call. ate(i): how many of group i eat, null when tapped but not counted, undefined when nobody taps.
function lunch({meals=240,ate,slow=0,tapOut=true,answer=2,s=set,l=log,asleep=()=>false}){
 const day={date,meals,open:s.open,events:[]},p=Kitchen.plan(s,l,day);day.cold=p.cold;let i=0,calls=0,up=0
 for(let now=s.open;now<s.close;now+=.5){
  while(i<s.groups.length&&now>=s.open+(i+1)*(s.close-s.open-4)/s.groups.length){const n=ate(i);if(n!==undefined)day.events.push({t:now,k:'ate',i,n});i++}
  if(asleep(now))continue
  Kitchen.model(s,l,day,now).loads.forEach((x,j)=>{if(tapOut&&x.out==null&&now>=x.from+s.cook+slow)day.events.push({t:now,k:'out',i:j})})
  const c=Kitchen.due(s,l,day,now);day.checked=now;if(c){day.events.push(c);up=now}
  const m=Kitchen.model(s,l,day,now)
  if(m.up){assert(m.call.n>0||m.call.say==='late','a call stays on the screen until it is answered');if(m.call.n&&now>=up+answer){assert(m.cold>=m.call.n);assert(m.oven.length+m.call.n<=s.oven,'never more trays than the oven takes');day.events.push({t:now,k:'in',n:m.call.n});calls+=m.call.n}}
 }
 return {plan:p,day,end:Kitchen.model(s,l,day,s.close),calls,done:Kitchen.finish(s,l,day)}
}
const usual=lunch({ate:()=>21});assert(usual.plan.cold>0);assert(usual.end.cooked>=210,'a usual day is fed');assert(usual.end.cooked<240,'and one tray at least stays cold')
const quiet=lunch({ate:()=>14});assert.equal(quiet.calls,0,'a quiet day needs no extra tray');assert(quiet.end.cooked<=200)
for(const answer of [0,2,4])assert.equal(lunch({ate:()=>24,answer}).end.cooked,240,'a full house gets every tray, even if the cook takes '+answer+' minutes')
assert.equal(lunch({ate:()=>24,asleep:t=>t>740&&t<752}).end.cooked,240,'a phone that slept through a call still makes it')
const tapped=lunch({ate:()=>null});assert(tapped.end.cooked>=220,'tapped but never counted: a usual crowd is fed');assert.equal(tapped.done.guessed.length,10);assert.equal(tapped.done.row.n,220)
const silent=lunch({ate:()=>undefined});assert(silent.end.cooked>=220,'if nobody taps, a usual crowd is assumed and fed: '+silent.end.cooked);assert(silent.end.late.length>5);assert.equal(silent.done.row.n,220,'forgotten taps do not make next week look quiet')
const four=lunch({ate:i=>i<4?22:undefined});assert.equal(four.done.row.n,220);assert.equal(four.done.guessed.length,6)
const noOut=lunch({ate:()=>24,tapOut:false});assert.equal(noOut.end.cooked,240,'forgetting to tap a tray out does not block the oven')
{const all={date,meals:240,open:720,cold:0,events:set.groups.map((g,i)=>({t:721+i,k:'ate',i,n:22}))};assert.equal(Kitchen.finish(set,log,all).left,20)
 const inOven={...all,cold:3,events:[{t:721,k:'in',n:3},...all.events]};assert.equal(Kitchen.finish(set,log,inOven).left,20,'trays that were never tapped out still count as left over')
 assert.equal(Kitchen.finish(set,log,{...all,count:200}).left,40);assert.equal(Kitchen.finish(set,log,{...all,count:200,dry:3}).row.n,203)}
const slow=lunch({ate:()=>24,slow:6});assert.equal(slow.end.k.cook,21,'a slow tray is learned');assert.equal(slow.done.cook,21);assert(slow.end.cooked>=220)
const fresh=lunch({ate:()=>12,l:log.slice(0,4)});assert.equal(fresh.plan.cold,0,'with 4 past lunches nothing is held back');assert.equal(fresh.end.cooked,240)
const longCook=lunch({ate:()=>21,s:{...set,cook:70}});assert.equal(longCook.plan.cold,0,'a tray slower than lunch is never held back')
const away={date,meals:240,events:[{t:0,k:'away',i:0},{t:0,k:'away',i:1}]};assert(Kitchen.plan(set,log,away).cold>Kitchen.plan(set,log,{...away,events:[]}).cold,'two classes away: hold more back')
const odd=lunch({meals:243,ate:()=>24});assert.equal(odd.end.cooked,243)
for(const meals of [1,9,40,190,1000])for(const tray of [1,10,100]){const p=Kitchen.plan({...set,tray},log,{date,meals,events:[]});assert(p.first>0&&p.first+p.cold*tray===meals&&p.cold>=0,`plan ${meals}/${tray}`)}
assert.equal(Kitchen.plan(set,log,{date,meals:240,events:[]}).start(19),720-7*15,'19 trays, three at a time, 15 minutes each')
// "Not now" holds until something changes. Then the call may come back.
{const d={...usual.day,events:[],checked:720};let t=720;while(!Kitchen.due(set,log,d,t)&&t<790){const i=Math.floor((t-720)/7.1);if(i&&d.events.length<i)d.events.push({t,k:'ate',i:i-1,n:24});t++}
 d.events.push(Kitchen.due(set,log,d,t));assert(Kitchen.model(set,log,d,t+9).call.n,'still up nine minutes later');d.events.push({t,k:'no'});assert.equal(Kitchen.model(set,log,d,t+1).call.n,0);assert.equal(Kitchen.due(set,log,d,t+1),null);d.events.push({t:t+1,k:'ate',i:9,n:24});assert(Kitchen.model(set,log,d,t+2).call.n)}
assert.deepEqual(Kitchen.readGroups('Class 1, 22\n\n Red table ; 8\nP5: 31').groups,[{name:'Class 1',size:22},{name:'Red table',size:8},{name:'P5',size:31}]);assert.equal(Kitchen.readGroups('Class 1').line,'Class 1','a name that ends in a number is not a count');assert.equal(Kitchen.readGroups('Class 1, 0').line,'Class 1, 0')
assert.match(Kitchen.csv([{date,meals:240,n:211,left:9,cold:2}]),/2026-12-25,240,211,9,2/)
console.log('kitchen ok: usual held',usual.plan.cold,'heated',usual.calls,'| quiet kept',quiet.end.cold,'| tapped only cooked',tapped.end.cooked,'| silent cooked',silent.end.cooked,'| slow oven learned',slow.end.k.cook)
