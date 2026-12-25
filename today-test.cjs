'use strict'
const assert=require('node:assert/strict')
const T=require('./today-core.js'),A=require('./benchmark.js'),raw=require('./finland.js'),M=require('./engine.js')
const rows=A.clean(raw),run=A.holdout(rows)
const s={batch:5,cap:run.fixed,pace:5,notice:15,close:'13:00'}
// The card must agree with the published replay on every test day and every reserve.
let n=0
for(let held=0;held<=3;held++){
 const split=A.split(run,held)
 for(const r of split.rows){
  const p=T.plan(rows,r.date,{...s,notice:held*5})
  assert.equal(p.start,r.start);assert.deepEqual(p.used.map(x=>x.date),r.used.map(x=>x.date))
  const f=T.refill(p,{left:0,waiting:Math.max(0,r.n-p.start),now:'12:00'})
  assert.equal(f.start*5,r.need);assert.equal(f.short,r.short);n++
 }
}
const p=T.plan(rows,'2025-03-19',s)
assert.deepEqual([p.start,p.reserve,p.forecast],[415,3,405])
assert.deepEqual(p.calls.map(c=>T.clock(c.by)),['12:45','12:50','12:55'])
// Brute force every small mid-service decision. Cooking one more batch than allowed is never possible,
// one fewer always leaves more people without lunch.
let m=0
for(let left=0;left<12;left++)for(let waiting=0;waiting<40;waiting++)for(let late=0;late<=20;late++){
 const f=T.refill(p,{left,waiting,now:T.clock(p.close-late)})
 let best=null
 for(let k=0;k<=3;k++)if(k*5<=late){const short=Math.max(0,waiting-left-k*5);if(!best||short<best.short)best={k,short}}
 assert.equal(f.short,best.short);assert.equal(f.start,best.k)
 assert(f.ready.every(t=>t<=p.close));m++
}
assert.deepEqual(T.refill(p,{left:0,waiting:24,now:'12:45'}),{need:24,wanted:5,time:3,start:3,short:9,cooking:0,free:3,spare:0,ready:[770,775,780],reason:'reserve'})
assert.equal(T.refill(p,{left:0,waiting:24,now:'12:52'}).reason,'time')
assert.equal(T.refill(p,{left:0,waiting:24,now:'13:20'}).start,0)
// Held batches already started cannot be started twice, and unfinished ones still feed people.
const called=[770,775,780]
assert.deepEqual([T.refill(p,{left:0,waiting:9,now:'12:50',ready:called})].map(f=>[f.start,f.cooking,f.need,f.short])[0],[0,2,0,0])
assert.equal(T.refill(p,{left:0,waiting:14,now:'12:50',ready:called}).short,4)
assert.deepEqual(T.refill(p,{left:0,waiting:12,now:'12:46',ready:[770]}).ready,[775,780])
assert.equal(T.refill(p,{left:0,waiting:12,now:'12:46',ready:[770]}).short,0)
// A usual amount far above every recent lunch is questioned. The school example never triggers it.
const quiet=Array.from({length:5},(_,i)=>({date:'2026-12-'+(14+i),n:150})),big={batch:10,cap:300,pace:10,notice:20,close:'13:00'}
const high=T.plan(quiet,'2026-12-21',big);assert.deepEqual([high.start,high.suggest],[280,170])
const eased=T.plan(quiet,'2026-12-21',{...big,cap:170});assert.deepEqual([eased.start,eased.reserve,eased.suggest],[150,2,null])
for(const r of rows.slice(-20))assert.equal(T.plan(rows,r.date,s).suggest,null)
assert.match(T.message(high,'x'),/usual 300 looks high.*150/)
assert.throws(()=>T.plan(rows,'2025-03-19',{...s,close:'00:05'}))
// A new kitchen keeps its usual amount until five days are recorded. Later days never leak in.
const few=rows.slice(0,4)
assert.deepEqual([T.plan(few,'2026-01-05',s).start,T.plan(few,'2026-01-05',s).learning],[430,1])
assert.equal(T.plan(rows,rows[2].date,s).learning,3)
assert.equal(T.plan(rows,'2025-03-19',{...s,notice:4}).start,430)
for(const bad of [{cap:2},{pace:0},{close:'25:00'},{notice:'x'}])assert.throws(()=>T.plan(rows,'2025-03-19',{...s,...bad}))
assert.throws(()=>T.refill(p,{left:-1,waiting:2,now:'12:00'}))
assert.match(T.message(p,'x'),/Cook 415.*\n.*15 back/)
console.log(n+' day plans match the replay, '+m+' mid-service decisions match brute force.')
