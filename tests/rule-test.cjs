'use strict'
// node tests/rule-test.cjs : the rule against brute force, and lunches where every meal must be accounted for.
const assert=require('assert'),Live=require('../live.js'),Line=require('../line.js'),r=Line.rng(7),pick=(a,b)=>a+Math.floor(r()*(b-a+1))
let checks=0
// 1. The number of extra trays is the cheapest one, checked against every other number.
for(let t=0;t<600;t++){
 const counts=Array.from({length:pick(5,8)},()=>pick(80,400)),v=Live.look(Live.prior(counts),{seen:pick(0,60),share:r()*.6,groups:12}),supply=pick(40,420),tray=pick(1,40),most=pick(0,12)
 const cost=k=>v.n.reduce((a,n,i)=>a+v.w[i]*(Math.max(0,supply+k*tray-n)+Live.RULE.care*Math.max(0,n-supply-k*tray)),0),k=Live.wanted(v,supply,tray,most)
 let best=0;for(let j=1;j<=most;j++)if(cost(j)<cost(best)-1e-9)best=j
 assert(Math.abs(cost(k)-cost(best))<1e-6,`wanted ${k}, cheapest ${best}`);assert(Math.abs(v.w.reduce((a,b)=>a+b,0)-1)<1e-9);assert(v.low<=v.likely&&v.likely<=v.high&&v.high<=v.busy);checks++
}
// 2. The guess narrows as classes come through, and copes with more people than ever before.
{const p=Live.prior([274,336,355,346,343,358,357,347]),a=Live.look(p),b=Live.look(p,{seen:170,share:.5,groups:16}),c=Live.look(p,{seen:310,share:.9,groups:16});assert(a.high-a.low>b.high-b.low&&b.high-b.low>c.high-c.low);const z=Live.look(p,{seen:900,share:.5,groups:16});assert.equal(z.likely,1800);checks+=2}
// 3. Nothing is held back without enough past lunches, or when a tray is too slow, or when the order is already small.
const K=(o={})=>({meals:379,tray:10,cook:15,oven:3,open:720,close:795,...o}),C=[274,336,355,346,343,358,357,347]
assert.deepEqual(Live.plan(K(),[]),{first:379,cold:0,why:'new'});assert.deepEqual(Live.plan(K({cook:70}),C),{first:379,cold:0,tight:false,why:'slow'});assert.deepEqual(Live.plan(K({meals:270}),C),{first:270,cold:0,tight:true,why:'sure'});assert.equal(Live.plan(K({meals:20,tray:100}),C).why,'big');assert.deepEqual(Live.plan(K(),C),{first:289,cold:9,tight:false,why:'line'})
// A tray is held back only if it is less than 85% likely to be needed. The next one would be more likely than that.
for(let t=0;t<400;t++){const past=Array.from({length:pick(5,8)},()=>pick(150,400)),k=K({meals:pick(200,420),tray:pick(5,30),oven:9}),p=Live.plan(k,past),v=Live.look(Live.prior(past)),need=x=>Live.chance(v,k.meals-x*k.tray);if(p.cold){assert(need(1)<Live.RULE.watch&&need(p.cold)<Live.RULE.certain);checks++}if(p.why==='sure')assert(need(1)>=Live.RULE.watch);const every=Live.plan(k,past,1,1);assert(every.cold>=p.cold);if(every.why==='sure')assert(need(1)>=Live.RULE.certain);assert.equal(p.tight,need(0)>=.5)}
assert.deepEqual(Live.recent([1,2,3,4].map(i=>({date:'2026-01-0'+i,n:100})),'2026-01-09'),[]);checks+=5
// A strike day is not a quiet day: it is left out, and an older lunch takes its place.
{const day=i=>({date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),n:i===70?5:200+i});const log=Array.from({length:12},(_,i)=>day(i*7)),r=Live.recent(log,'2026-04-02');assert.equal(r.length,8);assert(r.every(x=>x.n>=200));assert.equal(r[0].n,200+21);checks+=3}
// A bigger order raises what is expected. A smaller one, or a change of a few meals, does not.
{const past=C.map(n=>({n,meals:379}));assert.deepEqual(Live.expect(past,379),C);assert.deepEqual(Live.expect(past,300),C);assert.deepEqual(Live.expect(past,395),C);assert(Live.expect(past,500)[0]===Math.round(274*500/379/1.05));assert(Live.plan(K({meals:460,oven:9}),Live.expect(past,460)).cold<Live.plan(K({meals:460,oven:9}),C).cold,'a big order holds less back')
 const typed=C.map(n=>({n}));assert.deepEqual(Live.expect(typed,379),C);assert(Live.expect(typed,600)[0]>C[0],'without old orders, a very big one still counts');checks+=7}
// 4. Random lunches: every meal and person is accounted for, and the oven is never overfilled.
let lunches=0
for(let t=0;t<3000;t++){
 const k={meals:pick(5,500),tray:pick(1,30),cook:pick(3,40),oven:pick(1,8),open:720,close:720+pick(40,140)},n=pick(1,520),G=pick(1,20),sizes=Line.split(Array.from({length:G},()=>r()<.1?0:.5+r()).map((x,i,a)=>a.some(y=>y>0)?x:1),n),counts=Array.from({length:pick(0,8)},()=>pick(20,500))
 for(const rule of ['live','all','low','best','recount']){
  const s=Line.lunch(k,counts.length<5?[]:counts,sizes,{rule,shares:sizes.map(()=>1),slow:pick(0,5),rush:t%3?0:.5,answer:pick(0,6),count:t%5?'all':'none',miss:t%7?0:.1,tap:pick(0,6),stop:t%4?null:[pick(0,60),pick(1,15)],dead:t%6?null:pick(0,60),seed:t});let max=0
  while(!s.over){s.step();max=Math.max(max,s.ovens.filter(o=>o.end>s.now).length)}
  const e=s.result();assert(max<=k.oven,'oven overfilled');assert.equal(e.heated-e.left+e.short,n,'people fed + people short = people');assert.equal(e.heated,k.meals-e.cold*k.tray);assert(e.left>=0&&e.short>=0&&e.cold>=0);assert(s.calls.every(c=>c<=k.close-k.cook),'no tray starts too late')
  if(rule==='all'){assert.equal(e.left,Math.max(0,k.meals-n));assert.equal(e.short,Math.max(0,n-k.meals))}
  lunches++
 }
}
// 5. No peeking: change only the classes still to come, and every call made so far stays the same.
for(let t=0;t<800;t++){
 const G=pick(6,16),a=Array.from({length:G},()=>pick(12,30)),cut=pick(1,G-1),b=a.map((x,i)=>i<cut?x:pick(5,40)),run=x=>Line.lunch(K(),C,x,{shares:a.map(()=>1)}),A=run(a),B=run(b),until=720+(cut)*(795-720-4)/G
 while(A.now<until-1){A.step();B.step();assert.deepEqual([A.calls,A.cold,A.say],[B.calls,B.cold,B.say],'a call used the future')}checks++
}
// 6. When the phone stops, the time written down before lunch still gets every cold tray hot before the busiest of the recent lunches needs it.
for(let t=0;t<300;t++){
 const past=Array.from({length:8},()=>pick(150,400)),k=K({meals:Math.max(...past)+pick(0,40),tray:pick(5,30),oven:pick(1,9),cook:pick(3,40),close:720+pick(60,140)}),p=Live.plan(k,past);if(!p.cold)continue
 const at=Live.alone(k,p.cold,past),n=Math.max(...past),G=pick(6,16),e=Line.lunch(k,past,Line.split(Array(G).fill(1),n),{dead:0,seed:t}).run();assert(at>=k.open);assert.equal(e.cold,0,'every cold tray goes in');if(at>k.open)assert.equal(e.short,0,'nobody goes without')
 checks++
}
// 7. The first page shows the numbers that the rule really gives.
{const Trial=require('../trial.js'),R=require('../data/replay.js');for(const x of R.lunches)assert.deepEqual(Trial.brief(x),x.is,x.date);assert.deepEqual(Trial.others(R.lunches.find(x=>x.date===R.first),1000),R.others);checks+=R.lunches.length+1}
// 8. The paper card: down a column and along a row the numbers never fall (Infinity is printed as "keep cold"), and once it is too late for a tray it stays too late.
let columns=0
for(let t=0;t<300;t++){
 const past=Array.from({length:8},()=>pick(150,400)),k=K({meals:Math.max(...past)+pick(0,60),tray:pick(5,30),oven:pick(1,9),cook:pick(3,40),close:720+pick(60,140)}),c=Live.card(k,past,Array.from({length:pick(4,14)},(_,i)=>({name:'Class '+(i+1),size:pick(10,40),state:i%7===6?'away':'todo'})))
 for(let j=0;j<c.cold&&c.rows.length;j++){let was=-1,late=false;for(const r of c.rows){const v=r.limits[j],left=j?r.limits[j-1]:v;if(v==null){late=true;continue}assert(!late,'too late, and then not');assert(left==null||v>=left,'a later tray goes in before an earlier one');if(v===Infinity)continue;assert(v>=was,'a number on the card falls');was=v}columns++}
}
assert(columns>300,'enough cards with cold trays');checks+=columns
console.log('rule ok:',checks,'checks,',lunches,'random lunches')
