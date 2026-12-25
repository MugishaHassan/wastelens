'use strict'
const Meals=(()=>{
 const days=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
 const day=date=>new Date(date+'T12:00:00Z').getUTCDay()
 function validate(date,n){
  if(!/^(20\d\d)-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Enter a valid date from 2000 through 2099.')
  if(!/^\d+$/.test(String(n))||Number(n)>10000)throw Error('Demand must be a whole number from 0 to 10,000.')
  return {date,n:Number(n)}
 }
 function csv(text){
  const lines=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/)
  if(lines.shift()?.trim().toLowerCase()!=='date,demand'||!lines.length||lines.length>3000)throw Error('Use date,demand and 1–3,000 rows.')
  const seen=new Set()
  return lines.map((line,i)=>{
   const fields=line.split(',').map(v=>v.trim())
   if(fields.length!==2||seen.has(fields[0]))throw Error('Duplicate date or wrong column count on line '+(i+2)+'.')
   seen.add(fields[0])
   return validate(...fields)
  }).sort((a,b)=>a.date.localeCompare(b.date))
 }
 function sample(){
  const series=[[182,194,181,169,142],[178,195,187,175,146],[169,207,185,172,149],[180,197,190,182,155],[172,201,181,167,134],[181,198,186,170,152],[185,208,188,176,180],[177,202,183,166,147]]
  return series.flatMap((week,i)=>week.map((n,j)=>({date:new Date(Date.UTC(2026,9,19+7*i+j)).toISOString().slice(0,10),n})))
 }
 function impact(q,n,w){
  const extra=Math.max(0,q-n),short=Math.max(0,n-q)
  return {extra,short,loss:extra+short*w}
 }
 function totals(pairs,w){
  return pairs.reduce((r,[q,n])=>{
   const t=impact(q,n,w)
   for(const k of ['extra','short','loss'])r[k]+=t[k]
   r.days+=Number(t.short>0);r.cooked+=q
   return r
  },{extra:0,short:0,loss:0,days:0,cooked:0})
 }
 function choose(counts,batch,w){
  if(!counts.length)return null
  const candidates=new Set(counts.flatMap(n=>[Math.floor(n/batch)*batch,Math.ceil(n/batch)*batch]))
  let best
  for(const q of candidates){
   const t=totals(counts.map(n=>[q,n]),w)
   if(!best||t.loss<best.loss||(t.loss===best.loss&&q>best.q))best={q,...t}
  }
  return best
 }
 function topup(q,n,batch,reserve){
  return Math.min(reserve,Math.ceil(Math.max(0,n-q)/batch))*batch
 }
 function replay(log,batch,w,usual,reserve=0){
  const history=days.map(()=>[]),daily=[]
  for(const {date,n} of log){
   const prev=history[day(date)]
   if(prev.length>=3){
    const q=choose(prev.slice(-8),batch,w).q
    const added=topup(q,n,batch,reserve)
    const usualAdded=topup(usual,n,batch,reserve)
    daily.push({date,n,q,added,usualAdded,...impact(q+added,n,w)})
   }
   prev.push(n)
  }
  return {daily,plan:totals(daily.map(r=>[r.q+r.added,r.n]),w),base:totals(daily.map(r=>[usual+r.usualAdded,r.n]),w),
    first:totals(daily.map(r=>[r.q,r.n]),w),normal:totals(daily.map(r=>[usual,r.n]),w)}
 }
 function protectedCount(q,batch,usual,reserve,limit=null){
  // Without a verified ceiling, match the usual first round or do better.
  if(limit===null)return Math.max(q,Math.ceil(usual/batch)*batch)
  const upper=Math.ceil(limit/batch)*batch
  return Math.min(upper,Math.max(q,upper-reserve*batch))
 }
 return {days,day,validate,csv,sample,impact,totals,choose,replay,topup,protectedCount}
})()
if(typeof module!=='undefined')module.exports=Meals
