'use strict'
const AuditMeals=typeof module!=='undefined'?require('./engine.js'):Meals
const SchoolAudit=(()=>{
 const sum=arr=>arr.reduce((a,b)=>a+b,0)
 function clean(rows){
  if(!rows.length||rows.length>3000)throw Error('Use between 1 and 3,000 observations.')
  const dates=new Set()
  return rows.map(([date,menu,ks,pw,n])=>{
   const day=AuditMeals.validate(date,n)
   if(!day.n||dates.has(date)||!/^\d{1,3}$/.test(String(menu))||!Number(menu))throw Error('Use unique dates, positive diners and menu IDs 1 to 999.')
   dates.add(date)
   function mass(x){
    if(x===''||x==null)return null
    if(!/^\d{1,5}(\.\d{1,6})?$/.test(String(x)))throw Error('Waste must be a non-negative kg value or blank.')
    return Number(x)
   }
   return {...day,menu:+menu,ks:mass(ks),pw:mass(pw)}
  }).sort((a,b)=>a.date.localeCompare(b.date))
 }
 function csv(text){
  const lines=text.trim().split(/\r?\n/)
  if(lines.shift().trim()!=='date,menu,kitchen_kg,plate_kg,diners')throw Error('Expected date,menu,kitchen_kg,plate_kg,diners')
  const rows=lines.map(line=>line.split(',').map(v=>v.trim()))
  if(rows.some(r=>r.length!==5))throw Error('Each row must contain five fields.')
  return clean(rows)
 }
 function metric(rows,key){
  const observed=rows.filter(r=>r[key]!=null)
  const total=sum(observed.map(r=>r[key])),diners=sum(observed.map(r=>r.n))
  return {count:observed.length,total,diners,grams:diners?total*1000/diners:null}
 }
 function menus(rows,key){
  return Array.from(new Set(rows.map(r=>r.menu))).map(menu=>({menu,...metric(rows.filter(r=>r.menu===menu),key)}))
   .filter(r=>r.count>=3).sort((a,b)=>b.grams-a.grams||a.menu-b.menu)
 }
 function holdout(rows,cut=135,batch=5,w=3){
  if(cut<1||cut>=rows.length)throw Error('Use a baseline and at least one later day.')
  const train=rows.slice(0,cut)
  const fixed=AuditMeals.choose(train.map(r=>r.n),batch,w).q
  const past=train.slice()
  const test=rows.slice(cut).map(r=>{
   const dow=AuditMeals.day(r.date)
   const matches=past.filter(v=>AuditMeals.day(v.date)===dow)
   const used=(matches.length>=3?matches:past).slice(-8)
   const q=AuditMeals.choose(used.map(x=>x.n),batch,w).q
   const record={...r,fixed,q,used,base:AuditMeals.impact(fixed,r.n,w),plan:AuditMeals.impact(q,r.n,w)}
   past.push(r)
   return record
  })
  const base=AuditMeals.totals(test.map(x=>[fixed,x.n]),w),model=AuditMeals.totals(test.map(x=>[x.q,x.n]),w)
  return {test,base,model,fixed}
 }
 function split(run,batches,batch=5,w=3,flat=false,ready=batches){
  // Allocate part of the SAME fixed capacity to a later round. Never count it twice.
  const capacity=run.fixed,standby=Math.min(capacity,batches*batch)
  const rows=run.test.map(row=>{
   const start=flat?capacity-standby:Math.min(capacity,Math.max(capacity-standby,row.q))
   const need=AuditMeals.topup(start,row.n,batch,(capacity-start)/batch)
   const add=Math.min(need,ready*batch)
   const total=start+add
   return {...row,start,need,add,total,...AuditMeals.impact(total,row.n,w)}
  })
  return {rows,totals:AuditMeals.totals(rows.map(r=>[r.total,r.n]),w),rushes:rows.filter(r=>r.need>0).length}
 }
 return {clean,csv,holdout,metric,menus,sum,split}
})()
if(typeof module!=='undefined')module.exports=SchoolAudit
