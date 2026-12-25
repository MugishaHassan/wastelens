// Re-run with node policy-test.cjs. Enumerate constrained five-portion refills independently.
const assert=require('node:assert/strict'),audit=require('./benchmark.js')
const rows=audit.clean(require('./finland.js'))
let trials=0
for(let cut=35;cut<=135;cut+=20){
 const run=audit.holdout(rows.slice(0,cut+20),cut)
 for(let held=0;held<=8;held++)for(let ready=0;ready<=8;ready++)for(const flat of [true,false]){
   const real=audit.split(run,held,5,3,flat,ready)
   let extra=0,short=0,refill=0
   for(const [i,r] of run.test.entries()){
     assert(r.used.every(day=>day.date<r.date))
     let total=run.fixed
     for(let j=0;j<held && total>=5 && (flat||total>r.q);j++)total-=5
     assert.equal(total,real.rows[i].start)
     if(total<run.fixed && total<r.n)refill++
     for(let j=0;j<ready && total<run.fixed && total<r.n;j++)total+=5
     assert.equal(total,real.rows[i].total)
     if(ready>=held)assert.equal(Math.min(r.n,total),Math.min(r.n,run.fixed))
     extra+=Math.max(total-r.n,0);short+=Math.max(r.n-total,0);trials++
   }
   assert.deepEqual([real.totals.extra,real.totals.short,real.rushes],[extra,short,refill])
 }
}
console.log(trials+' daily decisions passed, including capacity, refill days and chronological checks.')
