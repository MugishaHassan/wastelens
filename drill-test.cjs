const assert=require('node:assert/strict')
const D=require('./drills.js'),S=require('./benchmark.js')
const input=S.holdout(S.clean(require('./finland.js')))
const r=D.results(D.sample,3,input,S)
assert.deepEqual(r.rows.map(x=>[x.ready,x.short]),[[3,29],[3,29],[2,34]])
assert.deepEqual([r.good,r.safe,r.worst,r.robust.extra],[2,2,34,1104])
assert.deepEqual(r.rows.map(t=>t.late),[0,0,5])
assert.equal(r.robust.extra-r.rows[2].extra-r.rows[2].late,50)
for(let held=0;held<=8;held++)for(let minutes=0;minutes<=60;minutes++){
 const a=D.results(D.sample.map(t=>({...t,minutes})),held,input,S)
 assert.equal(a.robust.short,input.base.short)
 const ready=D.sample.map(t=>t.times.filter(v=>v<=minutes*60).length)
 assert.equal(a.safe,Math.min(held,...ready))
 for(let j=0;j<3;j++){
   let gap=0
   for(const d of input.test){
    const start=Math.max(input.fixed-held*5,Math.min(input.fixed,d.q))
    gap+=Math.max(0,d.n-Math.min(input.fixed,start+ready[j]*5))
   }
   assert.equal(a.rows[j].short,gap)
 }
}
for(const times of [[0],[2,1],[1,1],[5.5],[]])assert.throws(()=>D.results([{minutes:3,times}],3,input,S))
assert.throws(()=>D.parse('bad data'))
console.log('549 time and reserve combinations passed, across three shifts.')

const old='source,minutes,elapsed_seconds,ready_batches,current_uncovered,limited_uncovered,current_surplus,limited_surplus'
const entry='fictional,12,250 510 740,2,34,29,1049,1104'
const next=old+',late_requested,max_excess,limited_change_if_late_unused'
assert.deepEqual(D.parse(old+'\n'+entry),D.parse(next+'\n'+entry+',5,1054,50'))
assert.throws(()=>D.parse(next+'\n'+entry))

const stagger=D.rolling(3,15,5,6)
assert.deepEqual(stagger,{calls:[0,6,12],finishes:[5,11,17],ready:2})
for(const flat of [true,false]){
 const out=S.split(input,3,5,3,flat,stagger.ready)
 assert.equal(out.totals.short,flat?39:34)
 assert.equal(out.rows.find(r=>r.date==='2025-04-04').short,flat?25:20)
 assert.equal(out.rows.find(r=>r.date==='2025-03-19').short,14)
}
for(let interval=0;interval<=60;interval++)for(let minutes=0;minutes<=60;minutes++){
 const run=D.rolling(8,minutes,5,interval)
 assert.equal(run.ready,Array.from({length:8},(_,i)=>5+i*Math.max(5,interval)).filter(f=>f<=minutes).length)
 const called=run.calls.filter(t=>t<=minutes).length
 for(let n=0;n<=8;n++){
  const order=D.cutoff({need:5*n,add:5*Math.min(n,run.ready)},called)
  assert.equal(order.uncalled,5*run.calls.slice(0,n).filter(t=>t>minutes).length)
  assert.equal(order.late,5*run.finishes.slice(0,n).filter((t,i)=>t>minutes&&run.calls[i]<=minutes).length)
  assert.equal(order.called+order.uncalled,n*5)
 }
}
console.log('Staggered requests and 3,721 timing windows passed.')
