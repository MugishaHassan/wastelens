const assert=require('node:assert/strict')
const audit=require('./benchmark.js'),compare=require('./trial.js'),rank=require('./rank-test.js')
const data=audit.clean(require('./finland.js'))
for(const key of ['ks','pw']){
 const blocks=rank(data,key,audit)
 for(const row of blocks){
  const prior=data.slice(0,row.prior)
  const map=new Map()
  for(const item of prior){
   if(item[key]==null)continue
   const m=map.get(item.menu)||{menu:item.menu,kg:0,n:0,count:0}
   m.kg+=item[key];m.n+=item.n;m.count++;map.set(m.menu,m)
  }
  const ids=[...map.values()].filter(m=>m.count>=3).sort((x,y)=>y.kg/y.n-x.kg/x.n||x.menu-y.menu).slice(0,5).map(m=>m.menu)
  assert.deepEqual(row.ids,ids)
  const other=data.map((x,i)=>i>=row.prior?{...x,[key]:123,x:45}:x)
  assert.deepEqual(rank(other,key,audit).find(b=>b.from===row.from).ids,ids)
 }
 const last=blocks.at(-1)
 assert.deepEqual([last.high.count,last.rest.count,last.high.grams.toFixed(1),last.rest.grams.toFixed(1)],key==='ks'?[4,16,'7.7','10.4']:[4,16,'30.6','16.5'])
 console.log(key,last.ids,last.high.grams,last.rest.grams)
}
const a={kg:4,served:100,miss:0},b={kg:3,served:120,miss:1}
const result=compare([[a,b],[{kg:0,served:300,miss:0},b]])
assert.equal(result.usual.grams,10)
assert.equal(result.test.grams,25)
assert.equal(result.blocked,true)
assert.equal(result.improved,1)
assert(!compare([[a,a]]).blocked)
console.log('Rolling menu ranks, missed requests and pooled weights passed.')

const file=['menu,stream,pair,service,date,served,missed,kg','16,pw,1,Usual,2026-11-03,100,0,4','16,pw,1,Trial,2026-11-10,120,1,3'].join('\n')
assert.deepEqual(compare.readPairs(file,'16','pw'),[[{...a,date:'2026-11-03'},{...b,date:'2026-11-10'}]])
for(const invalid of [file.replace('120','-1'),file.replace('11-10','11-03'),file.replace('Trial','Usual'),file.replace('16','17'),file.replace('pw','ks'),file.slice(0,-1)])assert.throws(()=>compare.readPairs(invalid,'16','pw'))
