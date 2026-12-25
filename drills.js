'use strict'
// Each observation has its own cutoff. We do not average times before applying the deadline.
const DrillBook=(()=>{
 const sample=[{minutes:12,times:[190,410,660]},{minutes:12,times:[220,460,720]},{minutes:12,times:[250,510,740]}]
 function validate(values){
  if(!Array.isArray(values)||values.length<1||values.length>100)throw Error('Keep 1 to 100 drills in a comparison.')
  return values.map(({minutes,times})=>{
   if(!Number.isInteger(minutes)||minutes<0||minutes>60||!Array.isArray(times)||!times.length||times.length>8||times.some((v,i)=>!Number.isInteger(v)||v<=0||v>86400||(i>0&&times[i-1]>=v)))throw Error('Use increasing whole seconds and a cutoff from 0 to 60 minutes.')
   return {minutes,times:[...times]}
  })
 }
 function results(values,held,run,engine){
  const cache=new Map()
  function totals(limit,ready){
   const key=limit+'-'+ready
   if(!cache.has(key)){
    const plan=engine.split(run,limit,5,3,false,ready)
    const late=plan.rows.reduce((n,r)=>n+r.need-r.add,0)
    cache.set(key,{...plan.totals,late})
   }
   return cache.get(key)
  }
  const rows=validate(values).map(({minutes,times})=>{
   const ready=times.filter(v=>v<=minutes*60).length
   const {extra,short,late}=totals(held,ready)
   return {minutes,times,ready,extra,short,late}
  })
  const weakest=Math.min(...rows.map(t=>t.ready))
  const safe=Math.min(weakest,held,run.fixed/5)
  const robust=totals(safe,safe)
  const good=rows.filter(r=>r.short===run.base.short).length
  return {rows,safe,good,robust,weakest,worst:Math.max(...rows.map(r=>r.short)),held:Math.min(held,run.fixed/5)}
 }
 function parse(source){
  const [head,...lines]=source.trim().split(/\r?\n/)
  const legacy='source,minutes,elapsed_seconds,ready_batches,current_uncovered,limited_uncovered,current_surplus,limited_surplus'
  const current=legacy+',late_requested,max_excess,limited_change_if_late_unused'
  if(![legacy,current].includes(head)||!lines.length)throw Error('Open a drill comparison exported by WasteLens.')
  const label=lines[0].split(',')[0]
  if(!['fictional','entered'].includes(label))throw Error('Unknown timing source.')
  const items=lines.map(line=>{
   const parts=line.split(',')
   if(parts.length!==(head===legacy?8:11)||parts[0]!==label||!/^\d{1,2}$/.test(parts[1])||!/^\d+( \d+){0,7}$/.test(parts[2]))throw Error('Check the exported columns and timing source.')
   return {minutes:Number(parts[1]),times:parts[2].split(' ').map(Number)}
  })
  return {label,items:validate(items)}
 }
 function rolling(count,minutes,pace,interval){
  if(![count,minutes,pace,interval].every(Number.isInteger)||count<0||count>8||minutes<0||minutes>60||pace<1||pace>30||interval<0||interval>60)throw Error('Invalid timing settings.')
  const calls=[],finishes=[]
  let finish=0
  for(let i=0;i<count;i++){
   const call=i*interval
   finish=Math.max(finish,call)+pace
   calls.push(call);finishes.push(finish)
  }
  return {calls,finishes,ready:finishes.filter(t=>t<=minutes).length}
 }
 // A batch cannot be late food until it has actually been ordered.
 function cutoff(row,calledBatches){
  const called=Math.min(row.need,calledBatches*5)
  return {called,uncalled:row.need-called,late:called-row.add}
 }
 return {sample,results,parse,rolling,cutoff}
})()
if(typeof module!=='undefined')module.exports=DrillBook
