// Run with Node.js 20+. Recalculate independently from the five exported columns.
const assert=require('node:assert/strict'),audit=require('./benchmark.js')
const raw=require('./finland.js'),rows=audit.clean(raw)
const baseline=rows.slice(0,135),test=rows.slice(135)
const run=audit.holdout(rows),split=audit.split(run,3)
function fullSearch(rr){
 let best=Infinity,pick=0
 for(let q=0;q<=Math.max(...rr.map(r=>r.n))+5;q+=5){
  const score=rr.reduce((s,r)=>s+(q>=r.n?q-r.n:3*(r.n-q)),0)
  if(score<=best){best=score;pick=q}
 }
 return pick
}
assert.equal(fullSearch(baseline),430)
assert.equal(run.fixed,430)
assert.equal(rows.length,155)
assert.equal(test.length,20)
const sums=Array.from({length:4},()=>[0,0])
test.forEach((row,i)=>{
 const dow=r=>new Date(r.date+'T00:00:00Z').getUTCDay()
 const prior=rows.filter(r=>r.date<row.date&&dow(r)===dow(row)).slice(-8)
 const q=fullSearch(prior)
 assert.equal(q,run.test[i].q)
 const first=Math.max(415,Math.min(430,q)),staged=Math.min(430,Math.max(first,5*Math.ceil(row.n/5)))
 assert.equal(split.rows[i].total,staged)
 ;[430,q,staged,first].forEach((n,j)=>{sums[j][0]+=Math.max(0,n-row.n);sums[j][1]+=Math.max(0,row.n-n)})
})
assert.deepEqual(sums,[[1214,29],[984,54],[1049,29],[1049,44]])
assert.equal(audit.metric(rows,'ks').count,154)
assert.equal(audit.metric(rows,'ks').total.toFixed(2),'1243.88')
assert.equal(audit.metric(rows,'pw').total.toFixed(3),'1407.754')
console.table(sums.map(([surplus,uncovered],i)=>({plan:['Fixed','Forecast','On time','Late'][i],surplus,uncovered})))
console.log('Passed independent enumeration of the baseline and 20 replay days.')
