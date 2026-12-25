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
assert.deepEqual(Live.plan(K(),[]),{first:379,cold:0});assert.equal(Live.plan(K({cook:70}),C).cold,0);assert.equal(Live.plan(K({meals:270}),C).cold,0);assert.deepEqual(Live.plan(K(),C),{first:289,cold:9})
assert.deepEqual(Live.recent([1,2,3,4].map(i=>({date:'2026-01-0'+i,n:100})),'2026-01-09'),[]);checks+=5
// 4. Random lunches: every meal and person is accounted for, and the oven is never overfilled.
let lunches=0
for(let t=0;t<3000;t++){
 const k={meals:pick(5,500),tray:pick(1,30),cook:pick(3,40),oven:pick(1,8),open:720,close:720+pick(40,140)},n=pick(1,520),G=pick(1,20),sizes=Line.split(Array.from({length:G},()=>r()<.1?0:.5+r()).map((x,i,a)=>a.some(y=>y>0)?x:1),n),counts=Array.from({length:pick(0,8)},()=>pick(20,500))
 for(const rule of ['live','all','low','best']){
  const s=Line.lunch(k,counts.length<5?[]:counts,sizes,{rule,shares:sizes.map(()=>1),slow:pick(0,5),rush:t%3?0:.5,seed:t});let max=0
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
console.log('rule ok:',checks,'checks,',lunches,'random lunches')
